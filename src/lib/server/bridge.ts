import fs from "node:fs/promises";
import { chromium, type BrowserContext, type Page } from "playwright-core";
import path from "node:path";
import { ASSET_DIR, PROFILE_DIR, ensureDirs } from "./paths";
import { readSettings, writeSettings, type Selectors } from "./settings";
import { extFromType, saveBuffer } from "./media";
import { systemProxy } from "./proxy";

type Capture = {
  id: string;
  method: string;
  url: string;
  status?: number;
  kind: string;
  at: number;
  body?: string;
};

type BridgeState = {
  context: BrowserContext | null;
  page: Page | null;
  launching: boolean;
  captures: Capture[];
  videos: { url: string; at: number }[];
  pickerField: string | null;
  generating: boolean;
  cancel: boolean;
};

const g = globalThis as any;
const state: BridgeState =
  g.__museBridge ??
  (g.__museBridge = {
    context: null,
    page: null,
    launching: false,
    captures: [],
    videos: [],
    pickerField: null,
    generating: false,
    cancel: false,
  });

function isLoggedIn(url: string) {
  if (!url || url === "about:blank") return false;
  if (/(\/login|\/signin|\/sign-in|passport|sso|auth\/|account\/login)/i.test(url)) return false;
  return true;
}

export async function getStatus() {
  const settings = await readSettings();
  const proxy = settings.muse.proxy || (await systemProxy());
  let running = false;
  let loggedIn = false;
  let url = "";
  const page = state.page;
  if (page && !page.isClosed()) {
    running = true;
    try {
      url = page.url();
      const probe = await page
        .evaluate(() => {
          const vis = (el: Element) => {
            const r = (el as HTMLElement).getBoundingClientRect();
            const s = getComputedStyle(el as HTMLElement);
            return (
              r.width > 4 &&
              r.height > 4 &&
              s.display !== "none" &&
              s.visibility !== "hidden"
            );
          };
          const composer = Array.from(
            document.querySelectorAll('textarea, [contenteditable="true"], [role="textbox"]'),
          ).some(vis);
          const login = Array.from(document.querySelectorAll("button, a")).some(
            (el) =>
              vis(el) &&
              /^(log in|sign in|log in or create an account|登录|登入)$/i.test(
                ((el as HTMLElement).innerText || "").trim(),
              ),
          );
          return { composer, login };
        })
        .catch(() => ({ composer: false, login: false }));
      loggedIn = probe.composer || (!probe.login && isLoggedIn(url));
    } catch {
      running = false;
    }
  }
  return {
    running,
    loggedIn,
    url,
    profileSaved: Boolean(settings.muse.selectors?.prompt),
    recording: false,
    picking: state.pickerField,
    browserMode: settings.muse.headless ? ("headless" as const) : ("headed" as const),
    generating: state.generating,
    proxy,
  };
}

function attach(page: Page) {
  state.captures = [];
  state.videos = [];
  page.on("request", (req) => {
    try {
      const kind = req.resourceType();
      if (["image", "font", "stylesheet", "script", "other", "media"].includes(kind)) {
        if (kind !== "media") return;
      }
      const body = req.postData()?.slice(0, 1500);
      state.captures.push({
        id: Math.random().toString(36).slice(2),
        method: req.method(),
        url: req.url(),
        kind,
        at: Date.now(),
        body,
      });
      if (state.captures.length > 120) state.captures.shift();
    } catch {
      /* ignore */
    }
  });
  page.on("download", async (d) => {
    try {
      await ensureDirs();
      const raw = d.suggestedFilename() || `muse-download-${Date.now()}.mp4`;
      const safe = raw.replace(/[^\w.\-]+/g, "_").slice(-80);
      const target = path.join(
        ASSET_DIR,
        `${Date.now().toString(36)}-${safe}`,
      );
      await d.saveAs(target);
      console.log("[bridge] download saved", target);
    } catch (e) {
      console.log("[bridge] download failed", String(e));
    }
  });
  page.on("response", (res) => {
    try {
      const ct = res.headers()["content-type"] || "";
      const u = res.url();
      if (ct.includes("video") || /\.(mp4|webm|mov)(\?|$)/i.test(u)) {
        state.videos.push({ url: u, at: Date.now() });
        if (state.videos.length > 40) state.videos.shift();
      }
      const cap = state.captures.find((c) => c.url === u && c.status === undefined);
      if (cap) cap.status = res.status();
    } catch {
      /* ignore */
    }
  });
}

export async function launchBrowser(siteUrl: string, headless = false, proxyOverride = "") {
  if (state.launching) throw new Error("正在启动浏览器，请稍候");
  state.launching = true;
  try {
    await closeBrowser();
    await ensureDirs();
    const settings = await readSettings();
    const proxyServer = proxyOverride || settings.muse.proxy || (await systemProxy());
    let context: BrowserContext;
    try {
      context = await chromium.launchPersistentContext(PROFILE_DIR, {
        channel: "chrome",
        headless,
        viewport: { width: 1440, height: 900 },
        locale: "zh-CN",
        acceptDownloads: true,
        downloadsPath: ASSET_DIR,
        args: ["--disable-blink-features=AutomationControlled"],
        ...(proxyServer
          ? { proxy: { server: proxyServer, bypass: "localhost,127.0.0.1,::1" } }
          : {}),
      });
    } catch (e: any) {
      throw new Error(
        `启动 Chrome 失败：${e?.message?.split("\n")[0] || e}。请确认本机已安装 Google Chrome，且没有其它进程占用 .data/muse-profile。`,
      );
    }
    state.context = context;
    const page = context.pages()[0] ?? (await context.newPage());
    state.page = page;
    attach(page);
    context.on("close", () => {
      state.context = null;
      state.page = null;
    });
    await page
      .goto(siteUrl, { waitUntil: "domcontentloaded", timeout: 60_000 })
      .catch((e) => {
        throw new Error(`打开站点失败：${String(e?.message || e).split("\n")[0]}`);
      });
    return getStatus();
  } finally {
    state.launching = false;
  }
}

export async function closeBrowser() {
  state.cancel = true;
  try {
    if (state.context) await state.context.close();
  } catch {
    /* ignore */
  }
  state.context = null;
  state.page = null;
  state.pickerField = null;
}

export async function saveProfile(selectors: Selectors) {
  const clean: Selectors = {
    prompt: selectors.prompt?.trim() || "",
    upload: selectors.upload?.trim() || "",
    submit: selectors.submit?.trim() || "",
    result: selectors.result?.trim() || "",
  };
  await writeSettings({ muse: { selectors: clean } });
  return clean;
}

export async function screenshotPage() {
  const page = state.page;
  if (!page || page.isClosed()) throw new Error("浏览器还没启动");
  await page.bringToFront();
  return page.screenshot({ type: "png" });
}

export async function inspectPage() {
  const page = state.page;
  if (!page || page.isClosed()) throw new Error("浏览器还没启动");
  await page.bringToFront();
  return page.evaluate(() => {
    const vis = (el: Element) => {
      const r = (el as HTMLElement).getBoundingClientRect();
      const s = getComputedStyle(el as HTMLElement);
      return r.width > 4 && r.height > 4 && s.display !== "none" && s.visibility !== "hidden";
    };
    const rect = (el: Element) => {
      const r = el.getBoundingClientRect();
      return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) };
    };
    const deepAll = (sel: string) => {
      const out: Element[] = [];
      const walk = (root: Document | ShadowRoot) => {
        out.push(...Array.from(root.querySelectorAll(sel)));
        root.querySelectorAll("*").forEach((el) => {
          const sr = (el as HTMLElement).shadowRoot;
          if (sr) walk(sr);
        });
      };
      walk(document);
      return out;
    };
    return {
      url: location.href,
      title: document.title,
      inputs: deepAll('textarea, [contenteditable="true"], [role="textbox"], input[type="text"]')
        .filter(vis)
        .map((el) => ({
          tag: el.tagName.toLowerCase(),
          ph: el.getAttribute("placeholder"),
          aria: el.getAttribute("aria-label"),
          cls: String((el as HTMLElement).className || "").slice(0, 90),
          rect: rect(el),
        }))
        .slice(0, 12),
      buttons: deepAll("button, [role=\"button\"]")
        .filter(vis)
        .map((el) => ({
          text: ((el as HTMLElement).innerText || "").trim().slice(0, 24),
          aria: el.getAttribute("aria-label"),
          cls: String((el as HTMLElement).className || "").slice(0, 70),
          rect: rect(el),
          disabled: (el as HTMLButtonElement).disabled,
        }))
        .filter((b) => b.text || b.aria)
        .slice(0, 40),
      files: deepAll('input[type="file"]').length,
      videos: document.querySelectorAll("video").length,
      videoEls: Array.from(document.querySelectorAll("video")).map((v) => {
        const r = v.getBoundingClientRect();
        return {
          src: (v.currentSrc || v.src || "").slice(0, 160),
          duration: Number.isFinite(v.duration) ? Math.round(v.duration * 10) / 10 : null,
          w: v.videoWidth,
          h: v.videoHeight,
          rect: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) },
        };
      }),
      nearComposer: (() => {
        const ta = document.querySelector("textarea");
        if (!ta) return [];
        const r = ta.getBoundingClientRect();
        return deepAll('button, [role="button"], a, [aria-label], [title]')
          .filter((el) => {
            const q = el.getBoundingClientRect();
            return (
              q.width > 0 &&
              q.top > r.top - 60 &&
              q.bottom < r.bottom + 90 &&
              q.left > r.left - 80 &&
              q.right < r.right + 260
            );
          })
          .map((el) => ({
            tag: el.tagName.toLowerCase(),
            aria: el.getAttribute("aria-label"),
            title: el.getAttribute("title"),
            text: ((el as HTMLElement).innerText || "").trim().slice(0, 20),
            rect: rect(el),
            cls: String((el as HTMLElement).className || "").slice(0, 60),
          }))
          .slice(0, 20);
      })(),
    };
  });
}

export async function detectElements() {
  const page = state.page;
  if (!page || page.isClosed()) throw new Error("浏览器还没启动");
  await page.bringToFront();
  const res = await page.evaluate(() => {
    const vis = (el: Element) => {
      const r = (el as HTMLElement).getBoundingClientRect();
      const s = getComputedStyle(el as HTMLElement);
      return (
        r.width > 4 &&
        r.height > 4 &&
        s.display !== "none" &&
        s.visibility !== "hidden" &&
        Number(s.opacity) > 0.05
      );
    };
    const deepAll = (selector: string) => {
      const out: Element[] = [];
      const walk = (root: Document | ShadowRoot) => {
        out.push(...Array.from(root.querySelectorAll(selector)));
        root.querySelectorAll("*").forEach((el) => {
          const sr = (el as HTMLElement).shadowRoot;
          if (sr) walk(sr);
        });
      };
      walk(document);
      return out;
    };
    const cssPath = (el: Element) => {
      const html = el as HTMLElement;
      if (html.id && document.querySelectorAll("#" + CSS.escape(html.id)).length === 1) {
        return "#" + CSS.escape(html.id);
      }
      const testid = el.getAttribute("data-testid") || el.getAttribute("data-test");
      if (testid) {
        const s = `[data-testid="${testid}"]`;
        if (document.querySelectorAll(s).length === 1) return s;
      }
      const parts: string[] = [];
      let cur: Element | null = el;
      while (cur && cur.nodeType === 1 && parts.length < 7) {
        let part = cur.tagName.toLowerCase();
        const parent: Element | null = cur.parentElement;
        if (parent) {
          const same = Array.from(parent.children).filter((c) => c.tagName === cur!.tagName);
          if (same.length > 1) part += `:nth-of-type(${same.indexOf(cur) + 1})`;
        }
        parts.unshift(part);
        const sel = parts.join(" > ");
        if (document.querySelectorAll(sel).length === 1) return sel;
        cur = parent;
      }
      return parts.join(" > ");
    };

    // 提示词输入框
    const promptCands = Array.from(
      deepAll(
        'textarea, [contenteditable="true"], input[type="text"], input:not([type])',
      ),
    )
      .filter(vis)
      .map((el) => {
        const ph =
          (el.getAttribute("placeholder") || "") +
          " " +
          (el.getAttribute("aria-label") || "") +
          " " +
          (el.closest("form")?.textContent || "").slice(0, 120);
        let score = 0;
        if (/描述|提示|prompt|想象|画面|镜头|故事|输入|内容|消息|对话|message|ask|chat|reply|type|describe/i.test(ph)) score += 12;
        if (/搜索|search|查找/i.test(ph)) score -= 25;
        const r = el.getBoundingClientRect();
        score += Math.min(6, (r.width * r.height) / 30000);
        if (el.tagName === "TEXTAREA") score += 3;
        if ((el as HTMLInputElement).type === "search") score -= 10;
        return { el, score };
      })
      .sort((a, b) => b.score - a.score);
    const prompt = promptCands[0]?.score > 0 ? promptCands[0].el : promptCands[0]?.el;

    // 生成按钮
    const btnCands = Array.from(
      deepAll(
        'button, [role="button"], input[type="submit"], a[href="#"], div[tabindex]',
      ),
    )
      .filter(vis)
      .map((el) => {
        const text = ((el as HTMLElement).innerText || el.getAttribute("aria-label") || "")
          .replace(/\s+/g, "")
          .slice(0, 24);
        let score = 0;
        if (/^(生成|立即生成|开始生成|生成视频|开始创作|创建|提交|发送|制作|send|submit|generate|create|ask|run|go|continue|reply)/i.test(text)) score += 14;
        if (/生成/.test(text)) score += 4;
        if (text.length > 0 && text.length <= 8) score += 2;
        if ((el as HTMLButtonElement).disabled) score -= 40;
        const r = el.getBoundingClientRect();
        score -= Math.min(4, (r.width * r.height) / 60000);
        return { el, score, text };
      })
      .filter((c) => c.text)
      .sort((a, b) => b.score - a.score);
    const submit = btnCands[0]?.score > 0 ? btnCands[0].el : null;

    // 图片上传
    const files = deepAll('input[type="file"]').filter((el) => {
      const acc = (el as HTMLInputElement).accept || "";
      return !acc || acc.includes("image") || acc.includes("*");
    });
    let upload = files[0] ?? null;

    return {
      selectors: {
        prompt: prompt ? cssPath(prompt) : "",
        upload: upload ? cssPath(upload) : "",
        submit: submit ? cssPath(submit) : "",
        result: document.querySelector("video") ? "video" : "",
      },
      warnings: [
        !prompt ? "没有找到提示词输入框，请手动拾取" : "",
        !submit ? "没有找到生成按钮，请手动拾取" : "",
        !files.length ? "页面里没有 file input，图片上传可能要在弹窗后再拾取" : "",
      ].filter(Boolean),
    };
  });
  return res;
}

export async function pickElement(field: string) {
  const page = state.page;
  if (!page || page.isClosed()) throw new Error("浏览器还没启动");
  await page.bringToFront();
  state.pickerField = field;
  try {
    const res = await page.evaluate(
      () =>
        new Promise<{ selector: string | null }>((resolve) => {
          const old = document.getElementById("__muse_pick_box");
          if (old) old.remove();
          const box = document.createElement("div");
          box.id = "__muse_pick_box";
          box.style.cssText =
            "position:fixed;z-index:2147483647;pointer-events:none;border:2px solid #9a8cff;border-radius:6px;background:rgba(154,140,255,.14);box-shadow:0 0 0 9999px rgba(0,0,0,.28);transition:all .06s ease;display:none";
          const tip = document.createElement("div");
          tip.style.cssText =
            "position:fixed;z-index:2147483647;pointer-events:none;padding:6px 10px;border-radius:6px;background:#17171c;color:#f5f5f7;font:12px/1.4 -apple-system,sans-serif;border:1px solid rgba(255,255,255,.16);box-shadow:0 8px 24px rgba(0,0,0,.5);display:none";
          tip.textContent = "点击要绑定的元素 · Esc 取消";
          document.body.append(box, tip);

          let target: Element | null = null;

          const cssPath = (el: Element) => {
            const html = el as HTMLElement;
            if (html.id && document.querySelectorAll("#" + CSS.escape(html.id)).length === 1) {
              return "#" + CSS.escape(html.id);
            }
            const tid = el.getAttribute("data-testid") || el.getAttribute("data-test");
            if (tid) {
              const s = `[data-testid="${tid}"]`;
              if (document.querySelectorAll(s).length === 1) return s;
            }
            const parts: string[] = [];
            let cur: Element | null = el;
            while (cur && cur.nodeType === 1 && parts.length < 7) {
              let part = cur.tagName.toLowerCase();
              const parent: Element | null = cur.parentElement;
              if (parent) {
                const same = Array.from(parent.children).filter((c) => c.tagName === cur!.tagName);
                if (same.length > 1) part += `:nth-of-type(${same.indexOf(cur) + 1})`;
              }
              parts.unshift(part);
              const sel = parts.join(" > ");
              if (document.querySelectorAll(sel).length === 1) return sel;
              cur = parent;
            }
            return parts.join(" > ");
          };

          const cleanup = () => {
            document.removeEventListener("mousemove", move, true);
            document.removeEventListener("click", click, true);
            document.removeEventListener("keydown", onKey, true);
            box.remove();
            tip.remove();
          };

          const move = (e: MouseEvent) => {
            const el = document.elementFromPoint(e.clientX, e.clientY);
            if (!el || el === box || el === tip) return;
            target = el;
            const r = el.getBoundingClientRect();
            box.style.display = "block";
            box.style.left = r.left + "px";
            box.style.top = r.top + "px";
            box.style.width = r.width + "px";
            box.style.height = r.height + "px";
            tip.style.display = "block";
            tip.style.left = Math.min(e.clientX + 14, window.innerWidth - 180) + "px";
            tip.style.top = Math.max(8, e.clientY - 34) + "px";
          };

          const click = (e: MouseEvent) => {
            e.preventDefault();
            e.stopPropagation();
            const selector = target ? cssPath(target) : null;
            cleanup();
            resolve({ selector });
          };

          const onKey = (e: KeyboardEvent) => {
            if (e.key === "Escape") {
              cleanup();
              resolve({ selector: null });
            }
          };

          document.addEventListener("mousemove", move, true);
          document.addEventListener("click", click, true);
          document.addEventListener("keydown", onKey, true);
          setTimeout(() => {
            cleanup();
            resolve({ selector: null });
          }, 85_000);
        }),
    );
    if (!res?.selector) throw new Error("没有拾取到元素（已超时或取消）");
    return res.selector;
  } finally {
    state.pickerField = null;
  }
}

async function fillPrompt(page: Page, selector: string, prompt: string) {
  const loc = page.locator(selector).first();
  await loc.waitFor({ state: "visible", timeout: 15_000 });
  await loc.click({ timeout: 8_000 }).catch(() => {});
  try {
    await loc.fill(prompt, { timeout: 8_000 });
  } catch {
    await page.keyboard.press("Meta+A");
    await page.keyboard.insertText(prompt);
  }
  await page.waitForTimeout(400);
}

async function uploadImage(page: Page, selector: string, filePath: string) {
  const loc = page.locator(selector).first();
  const isFile = await loc
    .evaluate((el) => el.tagName === "INPUT" && (el as HTMLInputElement).type === "file")
    .catch(() => false);
  if (isFile) {
    await loc.setInputFiles(filePath, { timeout: 20_000 });
    await page.waitForTimeout(800);
    return;
  }
  const [chooser] = await Promise.all([
    page.waitForEvent("filechooser", { timeout: 20_000 }),
    loc.click({ timeout: 20_000 }),
  ]);
  await chooser.setFiles(filePath);
  await page.waitForTimeout(800);
}

async function clickSubmit(page: Page, selector: string, promptSelector: string) {
  if (!selector) {
    await page.locator(promptSelector).first().click({ timeout: 10_000 }).catch(() => {});
    await page.waitForTimeout(300);
    await page.keyboard.press("Enter");
    await page.waitForTimeout(500);
    return;
  }
  const btn = page.locator(selector).first();
  await btn.waitFor({ state: "visible", timeout: 15_000 });
  await btn.scrollIntoViewIfNeeded().catch(() => {});
  try {
    await btn.click({ timeout: 12_000 });
  } catch {
    await btn.dispatchEvent("click");
  }
  await page.waitForTimeout(500);
}

async function downloadFromPage(page: Page, src: string) {
  if (src.startsWith("blob:") || src.startsWith("data:")) {
    const b64 = await page.evaluate(async (u: string) => {
      const res = await fetch(u);
      const buf = await res.arrayBuffer();
      const bytes = new Uint8Array(buf);
      let binary = "";
      const chunk = 0x8000;
      for (let i = 0; i < bytes.length; i += chunk) {
        binary += String.fromCharCode.apply(
          null,
          Array.from(bytes.subarray(i, i + chunk)) as any,
        );
      }
      return btoa(binary);
    }, src);
    const buf = Buffer.from(b64, "base64");
    const isWebm = src.includes("webm");
    return saveBuffer(buf, isWebm ? "webm" : "mp4");
  }
  const res = await page.context().request.get(src, {
    headers: { referer: page.url() },
    timeout: 180_000,
  });
  if (!res.ok()) throw new Error(`下载视频失败 (${res.status()})`);
  const buf = Buffer.from(await res.body());
  const ext = extFromType(res.headers()["content-type"], "mp4");
  return saveBuffer(buf, ext);
}

export async function browserGenerate(input: {
  prompt: string;
  imagePaths?: string[];
  onLog?: (msg: string) => void;
  onProgress?: (p: number, stage: string) => void;
}) {
  const page = state.page;
  if (!page || page.isClosed()) throw new Error("浏览器未启动，请先在「连接 Muse」里打开窗口");
  const settings = await readSettings();
  const sel = settings.muse.selectors;
  if (!sel?.prompt) throw new Error("还没有保存元素配方");
  if (state.generating) throw new Error("浏览器正在处理上一个任务");

  state.generating = true;
  state.cancel = false;
  try {
    await page.bringToFront();
    const before = await page
      .evaluate(() =>
        Array.from(document.querySelectorAll("video"))
          .map((v) => (v as HTMLVideoElement).currentSrc || (v as HTMLVideoElement).src)
          .filter(Boolean),
      )
      .catch(() => [] as string[]);

    input.onLog?.("填入提示词");
    await fillPrompt(page, sel.prompt, input.prompt);

    if (input.imagePaths?.length && sel.upload) {
      input.onLog?.(`上传 ${input.imagePaths.length} 张参考图`);
      for (const p of input.imagePaths) {
        try {
          await uploadImage(page, sel.upload, p);
        } catch (e: any) {
          input.onLog?.(`参考图上传失败：${String(e?.message || e).split("\n")[0]}`);
        }
      }
    }

    input.onLog?.("发送消息");
    await clickSubmit(page, sel.submit, sel.prompt);
    input.onProgress?.(10, "网页生成中");

    const t0 = Date.now();
    const timeout = 12 * 60 * 1000;
    let lastLog = 0;

    while (Date.now() - t0 < timeout) {
      if (state.cancel) throw new Error("任务已取消");
      await page.waitForTimeout(2000);

      const fresh = await page
        .evaluate((seen: string[]) => {
          const vids = Array.from(document.querySelectorAll("video")) as HTMLVideoElement[];
          // 用“多重集差”判断新增：站点可能复用同一个视频地址，只看 URL 会漏掉
          const pool = [...seen];
          for (const v of vids) {
            const s = v.currentSrc || v.src;
            if (!s || s.startsWith("data:")) continue;
            const idx = pool.indexOf(s);
            if (idx >= 0) {
              pool.splice(idx, 1);
              continue;
            }
            // 过滤掉头像动画 / 小预览：Muse 的成片是 10s、>=720p
            const dur = Number.isFinite(v.duration) ? v.duration : 0;
            const w = v.videoWidth || 0;
            if (dur < 8 || w < 640) continue;
            return { src: s, ready: v.readyState };
          }
          return null;
        }, before)
        .catch(() => null);

      const net = state.videos.filter((v) => v.at >= t0 - 3000).pop();

      // 旧消息里的视频可能懒加载后才挂到 DOM，太早出现的先不当成结果
      const domReady = Date.now() - t0 > 20_000;
      if (fresh?.src && domReady) {
        input.onLog?.("检测到新视频，开始回传");
        await page.waitForTimeout(900);
        for (let i = 0; i < 3; i++) {
          try {
            const saved = await downloadFromPage(page, fresh.src);
            input.onLog?.(`已保存 ${saved.url}`);
            return { url: saved.url };
          } catch (e) {
            if (i === 2) throw e;
            await page.waitForTimeout(2000);
          }
        }
      }

      if (net && Date.now() - t0 > 90_000) {
        const busy = await page
          .evaluate(() => /生成视频|Generating video/i.test(document.body.innerText.slice(-600)))
          .catch(() => false);
        if (busy) {
          await page.waitForTimeout(2000);
          continue;
        }
        input.onLog?.("捕获到视频响应，开始回传");
        const saved = await downloadFromPage(page, net.url);
        input.onLog?.(`已保存 ${saved.url}`);
        return { url: saved.url };
      }

      const elapsed = Math.round((Date.now() - t0) / 1000);
      const progress = Math.min(92, 10 + elapsed * 0.85);
      input.onProgress?.(progress, `网页生成中 · 已等待 ${elapsed}s`);
      if (Date.now() - lastLog > 20_000) {
        input.onLog?.(`等待出片 ${elapsed}s`);
        lastLog = Date.now();
      }
    }
    throw new Error("等待超时：页面里没有出现新视频");
  } finally {
    state.generating = false;
  }
}

export function cancelGeneration() {
  state.cancel = true;
}

export function getCaptures(limit = 30) {
  return state.captures.slice(-limit).reverse();
}