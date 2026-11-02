"use client";

import {
  Check,
  Copy,
  ExternalLink,
  MousePointerClick,
  Play,
  Plug,
  RefreshCw,
  Save,
  Terminal,
  X,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { useSettingsStore } from "@/lib/settings";
import { useCanvasStore } from "@/lib/store";
import { copyText } from "@/lib/utils";
import type { BridgeStatus } from "@/lib/types";

type Log = { at: string; msg: string; kind?: "ok" | "err" };
type Selectors = { prompt: string; upload: string; submit: string; result: string };
type Capture = { id: string; method: string; url: string; status?: number; kind: string; at: number; body?: string };

const EMPTY: Selectors = { prompt: "", upload: "", submit: "", result: "" };

const FIELDS: { key: keyof Selectors; label: string; hint: string }[] = [
  { key: "prompt", label: "提示词输入", hint: "textarea / contenteditable" },
  { key: "upload", label: "图片上传", hint: "file input 或上传按钮" },
  { key: "submit", label: "生成按钮", hint: "点击后开始生成" },
  { key: "result", label: "结果区域", hint: "可选，用来定位新视频" },
];

const now = () =>
  new Date().toLocaleTimeString("zh-CN", { hour12: false });

export default function BridgeModal() {
  const open = useCanvasStore((s) => s.bridgeOpen);
  const setUI = useCanvasStore((s) => s.setUI);
  const toast = useCanvasStore((s) => s.toast);
  const settings = useSettingsStore((s) => s.data);

  const [status, setStatus] = useState<BridgeStatus | null>(null);
  const [site, setSite] = useState("");
  const [proxy, setProxy] = useState("");
  const [headless, setHeadless] = useState(false);
  const [keepAlive, setKeepAlive] = useState(false);
  const [selectors, setSelectors] = useState<Selectors>(EMPTY);
  const [busy, setBusy] = useState<string | null>(null);
  const [logs, setLogs] = useState<Log[]>([]);
  const [testUrl, setTestUrl] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [stage, setStage] = useState("");
  const [captures, setCaptures] = useState<Capture[]>([]);
  const [showCapture, setShowCapture] = useState(false);
  const logRef = useRef<HTMLDivElement>(null);
  const shownLogs = useRef(0);

  const log = useCallback((msg: string, kind?: "ok" | "err") => {
    const m = msg.match(/^(\d{2}:\d{2}:\d{2})\s+([\s\S]*)$/);
    setLogs((l) => [
      ...l.slice(-60),
      { at: m ? m[1] : now(), msg: m ? m[2] : msg, kind },
    ]);
  }, []);

  const refresh = useCallback(async () => {
    try {
      const s = (await api.bridgeStatus()) as BridgeStatus;
      setStatus(s);
    } catch {
      /* server not ready */
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    setTestUrl(null);
    setProgress(0);
    setStage("");
    setLogs([]);
    void refresh();
    const t = setInterval(() => void refresh(), 3000);
    return () => clearInterval(t);
  }, [open, refresh]);

  useEffect(() => {
    if (!open) return;
    setSite(settings?.muse.siteUrl ?? "https://muse.ai/");
    setProxy(settings?.muse.proxy ?? "");
    setHeadless(Boolean(settings?.muse.headless));
    setKeepAlive(Boolean(settings?.muse.keepAlive));
    if (settings?.muse.selectors) {
      setSelectors({ ...EMPTY, ...settings.muse.selectors });
    }
  }, [open, settings]);

  useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight;
  }, [logs]);

  if (!open) return null;

  const running = Boolean(status?.running);
  const loggedIn = Boolean(status?.loggedIn);

  const launch = async () => {
    if (!site.trim()) {
      toast("error", "先填 Muse 站点地址");
      return;
    }
    setBusy("launch");
    log("正在启动独立 Chrome 窗口…");
    try {
      await api.bridgeLaunch(site.trim(), headless, proxy.trim());
      await api.saveSettings({ muse: { keepAlive } });
      await refresh();
      log("窗口已打开。请在窗口里完成登录（扫码 / 密码都可以），然后回来点「自动识别」。", "ok");
    } catch (e: any) {
      log(e.message || "启动失败", "err");
      toast("error", e.message || "启动失败");
    } finally {
      setBusy(null);
    }
  };

  const closeBrowser = async () => {
    setBusy("close");
    try {
      await api.bridgeClose();
      await refresh();
      log("浏览器已关闭");
    } finally {
      setBusy(null);
    }
  };

  const detect = async () => {
    setBusy("detect");
    log("正在扫描页面元素…");
    try {
      const res = await api.bridgeDetect();
      const s = { ...EMPTY, ...(res.selectors ?? {}) } as Selectors;
      setSelectors(s);
      const found = Object.entries(s).filter(([, v]) => v).length;
      log(`识别完成：${found}/4 个元素${found < 2 ? "，建议手动拾取剩余项" : ""}`, found >= 2 ? "ok" : undefined);
      if (res.warnings?.length) res.warnings.forEach((w: string) => log(w));
    } catch (e: any) {
      log(e.message || "识别失败", "err");
    } finally {
      setBusy(null);
    }
  };

  const pick = async (field: keyof Selectors) => {
    setBusy(`pick-${field}`);
    log("请在浏览器窗口中点击目标元素（90 秒内）…");
    try {
      const res = await api.bridgePick(field);
      setSelectors((s) => ({ ...s, [field]: res.selector }));
      log(`已拾取 ${field}: ${res.selector}`, "ok");
    } catch (e: any) {
      log(e.message || "拾取失败", "err");
    } finally {
      setBusy(null);
    }
  };

  const saveProfile = async () => {
    if (!selectors.prompt || !selectors.submit) {
      toast("error", "至少需要「提示词输入」和「生成按钮」");
      return false;
    }
    await api.bridgeSaveProfile(selectors);
    await useSettingsStore.getState().load();
    log("配方已保存", "ok");
    return true;
  };

  const test = async () => {
    if (!(await saveProfile())) return;
    setBusy("test");
    setTestUrl(null);
    setProgress(2);
    setStage("提交测试任务");
    shownLogs.current = 0;
    log("开始测试生成（约 30–120 秒）…");
    try {
      const task = await api.createTask({
        nodeId: "bridge-test",
        provider: "muse",
        model: "auto",
        prompt: "电影感镜头：窗边的一只猫伸懒腰，午后阳光穿过薄纱窗帘，尘埃漂浮",
        duration: 4,
        ratio: "16:9",
        resolution: "720p",
        motion: 40,
        seed: null,
        negative: "",
      });
      log(`任务 ${task.id} 已提交`);
      for (let i = 0; i < 240; i++) {
        await new Promise((r) => setTimeout(r, 1500));
        const t = await api.getTask(task.id);
        setProgress(t.progress ?? 0);
        setStage(t.stage || "生成中");
        if (t.logs?.length && t.logs.length > shownLogs.current) {
          t.logs.slice(shownLogs.current).forEach((line) => log(line));
          shownLogs.current = t.logs.length;
        }
        if (t.status === "done" && t.videoUrl) {
          setTestUrl(t.videoUrl);
          setProgress(100);
          setStage("完成");
          log("测试成功，视频已回传到画布", "ok");
          toast("success", "Muse 连接测试通过");
          break;
        }
        if (t.status === "error") throw new Error(t.error || "生成失败");
      }
    } catch (e: any) {
      log(e.message || "测试失败", "err");
      toast("error", e.message || "测试失败");
    } finally {
      setBusy(null);
    }
  };

  const loadCapture = async () => {
    try {
      const res = await api.bridgeCapture(30);
      setCaptures(res.items ?? []);
      setShowCapture(true);
      log(`已抓取 ${res.items?.length ?? 0} 条请求`);
    } catch (e: any) {
      log(e.message || "抓包失败", "err");
    }
  };

  const steps = [
    { label: "打开并登录", done: running && loggedIn },
    { label: "识别元素", done: Boolean(selectors.prompt && selectors.submit) },
    { label: "测试通过", done: Boolean(testUrl) },
  ];
  const activeStep = steps.findIndex((s) => !s.done);

  return (
    <div className="overlay" onMouseDown={() => setUI({ bridgeOpen: false })}>
      <div className="modal modal--wide" onMouseDown={(e) => e.stopPropagation()}>
        <div className="modal__head">
          <div className="inspector__icon" style={{ width: 28, height: 28 }}>
            <Plug size={13} />
          </div>
          <div>
            <div className="modal__title">连接 Muse 网页会话</div>
            <div className="modal__sub">
              没有官方 API 也能自动化：独立浏览器登录一次，画布负责填提示词、传图、点生成、取回视频
            </div>
          </div>
          <button className="icon-btn modal__x" onClick={() => setUI({ bridgeOpen: false })}>
            <X size={14} />
          </button>
        </div>

        <div className="steps" style={{ paddingTop: 12 }}>
          {steps.map((s, i) => (
            <div key={s.label} className={`step${s.done ? " is-done" : i === activeStep ? " is-active" : ""}`}>
              <div className="step__bar" />
              <div className="step__label">
                {s.done ? <Check size={10} /> : <span>{i + 1}</span>}
                {s.label}
              </div>
            </div>
          ))}
        </div>

        <div className="modal__body">
          <div className="bridge-status">
            <span className={`dot ${running ? "dot--ok" : "dot--warn"}`} />
            <span>
              浏览器 <b>{running ? "已启动" : "未启动"}</b>
            </span>
            <span style={{ color: "var(--line-3)" }}>·</span>
            <span>
              登录 <b>{loggedIn ? "已检测" : "待登录"}</b>
            </span>
            <span style={{ color: "var(--line-3)" }}>·</span>
            <span>
              配方 <b>{settings?.muse.profileSaved ? "已保存" : "未保存"}</b>
            </span>
            {status?.proxy ? (
              <span className="mono" style={{ fontSize: 9.5, color: "var(--t4)" }}>
                {status.proxy}
              </span>
            ) : null}
            <button
              className="icon-btn"
              style={{ marginLeft: "auto" }}
              title="刷新状态"
              onClick={() => void refresh()}
            >
              <RefreshCw size={12} />
            </button>
          </div>

          {!running ? (
            <div className="field">
              <div className="field__label">Muse 站点地址</div>
              <div style={{ display: "flex", gap: 8 }}>
                <input
                  className="input"
                  placeholder="https://…"
                  value={site}
                  onChange={(e) => setSite(e.target.value)}
                />
                <button className="btn btn--primary" onClick={launch} disabled={busy === "launch"}>
                  {busy === "launch" ? "启动中…" : "打开浏览器"}
                </button>
              </div>
              <div className="field">
                <div className="field__label">
                  代理
                  <span className="field__value">留空自动读取系统代理</span>
                </div>
                <input
                  className="input"
                  placeholder="http://127.0.0.1:7892"
                  value={proxy}
                  onChange={(e) => setProxy(e.target.value)}
                />
              </div>
              <label className="check-row">
                <input
                  type="checkbox"
                  checked={headless}
                  onChange={(e) => setHeadless(e.target.checked)}
                />
                <span>后台运行（无头模式，不弹出窗口）</span>
              </label>
              <label className="check-row">
                <input
                  type="checkbox"
                  checked={keepAlive}
                  onChange={(e) => setKeepAlive(e.target.checked)}
                />
                <span>生成后保留浏览器（不勾选则用完即关）</span>
              </label>
              <div className="muted" style={{ fontSize: 10.5, lineHeight: 1.65 }}>
                会用一个独立的用户目录启动 Chrome，和日常浏览器互不影响；
                登录态保存在本机，下次直接复用。muse.ai 在国内需要代理。
              </div>
            </div>
          ) : (
            <div style={{ display: "flex", gap: 8 }}>
              <button className="btn" onClick={detect} disabled={busy === "detect"}>
                <MousePointerClick size={12} />
                {busy === "detect" ? "识别中…" : "自动识别页面元素"}
              </button>
              <button className="btn" onClick={loadCapture}>
                <Terminal size={12} /> 抓包查看接口
              </button>
              <button className="btn btn--ghost" onClick={closeBrowser} style={{ marginLeft: "auto" }}>
                关闭浏览器
              </button>
            </div>
          )}

          <div className="section">
            <div className="section__title">
              元素配方
              <span className="muted" style={{ fontSize: 10, letterSpacing: 0 }}>
                自动识别不准时，点「拾取」后在浏览器里点一下
              </span>
            </div>
            {FIELDS.map((f) => (
              <div className="selector-row" key={f.key}>
                <span className="selector-row__name">{f.label}</span>
                <span className={`selector-row__value${selectors[f.key] ? " is-ok" : ""}`} title={selectors[f.key] || f.hint}>
                  {selectors[f.key] || f.hint}
                </span>
                <button
                  className="btn btn--sm"
                  disabled={!running || busy === `pick-${f.key}`}
                  onClick={() => void pick(f.key)}
                >
                  {busy === `pick-${f.key}` ? "等待点击…" : "拾取"}
                </button>
              </div>
            ))}
          </div>

          {testUrl ? (
            <div className="section">
              <div className="section__title">测试结果</div>
              <video
                src={testUrl}
                controls
                style={{ width: "100%", borderRadius: 10, background: "#000", maxHeight: 240 }}
              />
            </div>
          ) : null}

          {busy === "test" || stage ? (
            <div className="section">
              <div className="progress-box">
                <div className="progress-box__row">
                  <span className="dot dot--run" />
                  <span>{stage || "处理中"}</span>
                  <span className="mono" style={{ marginLeft: "auto" }}>{Math.round(progress)}%</span>
                </div>
                <div className="bar">
                  <div className="bar__fill" style={{ width: `${Math.max(3, progress)}%` }} />
                </div>
              </div>
            </div>
          ) : null}

          <div className="section">
            <div className="section__title">运行日志</div>
            <div className="log" ref={logRef}>
              {logs.length === 0 ? (
                <div className="muted">等待操作…</div>
              ) : (
                logs.map((l, i) => (
                  <div key={i} className={`log__line${l.kind ? ` is-${l.kind}` : ""}`}>
                    <span className="log__time">{l.at}</span>
                    <span>{l.msg}</span>
                  </div>
                ))
              )}
            </div>
          </div>

          {showCapture ? (
            <div className="section">
              <div className="section__title">
                最近请求
                <button className="btn btn--sm" onClick={loadCapture}>
                  刷新
                </button>
              </div>
              <div className="capture-list">
                {captures.map((c) => (
                  <div key={c.id} className="capture-row">
                    <span className="capture-method">{c.method}</span>
                    <span className="capture-url" title={c.url}>
                      {c.url}
                    </span>
                    <button
                      className="icon-btn"
                      title="复制为 cURL"
                      onClick={async () => {
                        const ok = await copyText(
                          `curl -X ${c.method} '${c.url}'`,
                        );
                        toast(ok ? "success" : "error", ok ? "cURL 已复制" : "复制失败");
                      }}
                    >
                      <Copy size={12} />
                    </button>
                  </div>
                ))}
              </div>
              <div className="muted" style={{ fontSize: 10.5, lineHeight: 1.7 }}>
                这些是浏览器窗口里真实发出的请求。想以后脱离浏览器直接走接口，
                可以在这里复制 URL / 用 DevTools 导出 cURL，再把配方改成 API 模式。
              </div>
            </div>
          ) : null}
        </div>

        <div className="modal__foot">
          <span className="muted" style={{ fontSize: 10.5, marginRight: "auto", display: "flex", gap: 5, alignItems: "center" }}>
            <ExternalLink size={11} /> 自动化只在本机运行
          </span>
          <button className="btn" onClick={() => setUI({ bridgeOpen: false })}>
            关闭
          </button>
          <button className="btn" onClick={() => void saveProfile()} disabled={!selectors.prompt}>
            <Save size={12} /> 保存配方
          </button>
          <button
            className="btn btn--primary"
            onClick={test}
            disabled={!running || busy === "test" || !selectors.prompt || !selectors.submit}
          >
            <Play size={12} /> {busy === "test" ? "测试中…" : "保存并测试"}
          </button>
        </div>
      </div>
    </div>
  );
}