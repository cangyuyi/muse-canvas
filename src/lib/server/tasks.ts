import path from "node:path";
import fs from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { ASSET_DIR } from "./paths";
import { readSettings } from "./settings";
import { downloadToAsset } from "./media";
import { pollFal, submitFal } from "./providers/fal";
import { pollOpenAI, submitOpenAI } from "./providers/openai";
import {
  browserGenerate,
  cancelGeneration,
  closeBrowser,
  getStatus,
  launchBrowser,
} from "./bridge";

export type TaskInput = {
  nodeId: string;
  provider: "mock" | "muse" | "openai" | "fal";
  model: string;
  prompt: string;
  imageUrl?: string;
  imageUrls?: string[];
  duration: number;
  ratio: string;
  resolution: string;
  motion: number;
  seed?: number | null;
  negative?: string;
};

export type TaskRecord = TaskInput & {
  id: string;
  status: "queued" | "running" | "done" | "error" | "canceled";
  progress: number;
  stage: string;
  videoUrl?: string;
  error?: string;
  logs: string[];
  createdAt: number;
  updatedAt: number;
  canceled?: boolean;
};

const g = globalThis as any;
const tasks: Map<string, TaskRecord> =
  g.__museTasks ?? (g.__museTasks = new Map<string, TaskRecord>());
const museQueue: { chain: Promise<unknown> } =
  g.__museQueue ?? (g.__museQueue = { chain: Promise.resolve() });

// 浏览器只有一个窗口，Muse 任务必须串行执行
function withMuseLock<T>(fn: () => Promise<T>): Promise<T> {
  const run = museQueue.chain.then(fn, fn);
  museQueue.chain = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

function log(t: TaskRecord, msg: string) {
  t.logs.push(`${new Date().toLocaleTimeString("zh-CN", { hour12: false })} ${msg}`);
  if (t.logs.length > 60) t.logs.shift();
  t.updatedAt = Date.now();
}

export function snapshot(t: TaskRecord) {
  return {
    id: t.id,
    status: t.status,
    progress: Math.round(t.progress),
    stage: t.stage,
    videoUrl: t.videoUrl,
    error: t.error,
    provider: t.provider,
    model: t.model,
    logs: t.logs,
    nodeId: t.nodeId,
  };
}

async function imagePathFromUrl(url?: string) {
  if (!url) return undefined;
  if (!url.startsWith("/api/assets/")) return undefined;
  const name = path.basename(url);
  const full = path.join(ASSET_DIR, name);
  try {
    await fs.access(full);
    return full;
  } catch {
    return undefined;
  }
}

function mimeOf(p: string) {
  const ext = path.extname(p).toLowerCase();
  if (ext === ".jpg" || ext === ".jpeg") return "image/jpeg";
  if (ext === ".webp") return "image/webp";
  return "image/png";
}

export async function createTask(input: TaskInput) {
  for (const [id, t] of tasks) {
    if (Date.now() - t.createdAt > 3 * 60 * 60 * 1000) tasks.delete(id);
  }
  const task: TaskRecord = {
    ...input,
    id: `task_${randomUUID().slice(0, 8)}`,
    status: "queued",
    progress: 0,
    stage: "已接受任务",
    logs: [],
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
  tasks.set(task.id, task);
  log(task, `任务已创建 · ${input.provider}`);
  void run(task).catch((e) => {
    task.status = "error";
    task.error = e?.message || "未知错误";
    log(task, `失败：${task.error}`);
  });
  return snapshot(task);
}

export function getTask(id: string) {
  const t = tasks.get(id);
  return t ? snapshot(t) : null;
}

export function cancelTask(id: string) {
  const t = tasks.get(id);
  if (!t) return null;
  t.canceled = true;
  if (t.provider === "muse") cancelGeneration();
  if (t.status === "queued") {
    t.status = "canceled";
    t.stage = "已取消";
  }
  log(t, "收到取消请求");
  return snapshot(t);
}

async function run(task: TaskRecord) {
  task.status = "running";
  task.progress = 4;
  const settings = await readSettings();

  if (task.provider === "mock") {
    throw new Error("演示渲染在浏览器本地完成，不会走服务端任务");
  }

  if (task.provider === "openai") {
    if (!settings.openai.apiKey) throw new Error("缺少 OpenAI 兼容服务的 API Key");
    const imagePath = await imagePathFromUrl(task.imageUrl);
    log(task, "提交到 /videos");
    const job = await submitOpenAI(
      {
        prompt: task.prompt,
        model: task.model,
        duration: task.duration,
        ratio: task.ratio,
        resolution: task.resolution,
        negative: task.negative,
        imagePath,
        imageMime: imagePath ? mimeOf(imagePath) : undefined,
      },
      settings.openai,
    );
    log(task, `远端任务 ${job.id}`);

    for (let i = 0; i < 300; i++) {
      if (task.canceled) return cancel(task);
      await sleep(4000);
      const r = await pollOpenAI(job);
      task.progress = Math.max(task.progress, r.progress);
      task.stage = r.stage;
      if (r.status === "done" && r.remoteUrl) {
        task.stage = "下载结果";
        const saved = await downloadToAsset(r.remoteUrl, r.headers ?? {}, "mp4");
        finish(task, saved.url);
        return;
      }
    }
    throw new Error("任务超时");
  }

  if (task.provider === "fal") {
    if (!settings.fal.apiKey) throw new Error("缺少 fal.ai API Key");
    const imagePath = await imagePathFromUrl(task.imageUrl);
    log(task, "提交到 fal 队列");
    const job = await submitFal(
      {
        prompt: task.prompt,
        model: task.model,
        duration: task.duration,
        ratio: task.ratio,
        resolution: task.resolution,
        negative: task.negative,
        imagePath,
        imageMime: imagePath ? mimeOf(imagePath) : undefined,
      },
      settings.fal,
    );
    for (let i = 0; i < 300; i++) {
      if (task.canceled) return cancel(task);
      await sleep(4000);
      const r = await pollFal(job, settings.fal.apiKey);
      task.progress = Math.max(task.progress, r.progress);
      task.stage = r.stage;
      if (r.status === "done" && r.remoteUrl) {
        task.stage = "下载结果";
        const saved = await downloadToAsset(r.remoteUrl, {}, "mp4");
        finish(task, saved.url);
        return;
      }
    }
    throw new Error("fal 任务超时");
  }

  if (task.provider === "muse") {
    const urls = task.imageUrls?.length ? task.imageUrls : task.imageUrl ? [task.imageUrl] : [];
    const imagePaths: string[] = [];
    for (const u of urls) {
      const pth = await imagePathFromUrl(u);
      if (pth) imagePaths.push(pth);
    }
    if (urls.length && !imagePaths.length) log(task, "图片不是本地素材，已忽略参考图");
    await withMuseLock(async () => {
      const st = await getStatus();
      if (!st.running) {
        log(task, "浏览器未启动，正在自动打开…");
        await launchBrowser(
          settings.muse.siteUrl || "https://muse.ai/",
          settings.muse.headless,
        );
        log(task, "浏览器已就绪");
      }
    });

    let saved: { url: string } | null = null;
    try {
      saved = await withMuseLock(() =>
        browserGenerate({
          prompt: task.prompt,
          imagePaths,
          onLog: (m) => log(task, m),
          onProgress: (p, stage) => {
            task.progress = Math.max(task.progress, p);
            task.stage = stage;
          },
        }),
      );
    } finally {
      if (!settings.muse.keepAlive) {
        await closeBrowser().catch(() => {});
        log(task, "已关闭浏览器（用完即关）");
      }
    }
    if (saved) finish(task, saved.url);
    return;
  }

  throw new Error("未知的生成服务");
}

function finish(task: TaskRecord, url: string) {
  task.videoUrl = url;
  task.progress = 100;
  task.stage = "完成";
  task.status = "done";
  task.updatedAt = Date.now();
  log(task, "生成完成");
}

function cancel(task: TaskRecord) {
  task.status = "canceled";
  task.stage = "已取消";
  task.updatedAt = Date.now();
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));