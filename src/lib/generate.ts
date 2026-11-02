"use client";

import { api } from "./api";
import { renderMockClip } from "./mockRender";
import { useSettingsStore } from "./settings";
import { cleanPrompt, effectiveImages, effectivePrompt, useCanvasStore } from "./store";
import type { Take, VideoData } from "./types";

type Job = { abort: AbortController; canceled: boolean };
const jobs = new Map<string, Job>();
const active = new Set<string>();

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function patch(id: string, p: Partial<VideoData>) {
  useCanvasStore.getState().setNodesData(id, () => p);
}

function syncRunning() {
  useCanvasStore.getState().setRunning(active.size);
}

export function isRunning(id: string) {
  return jobs.has(id);
}

export function cancelVideoNode(id: string) {
  const job = jobs.get(id);
  if (!job) return;
  job.canceled = true;
  job.abort.abort();
  const node = useCanvasStore.getState().nodes.find((n) => n.id === id);
  if (node?.data.kind === "video" && node.data.status === "running") {
    patch(id, { status: "idle", progress: 0, stage: "已取消" });
  }
}

export async function runVideoNode(id: string) {
  const state = useCanvasStore.getState();
  const node = state.nodes.find((n) => n.id === id);
  if (!node || node.data.kind !== "video") return;
  if (jobs.has(id)) return;

  const data = node.data;
  const prompt = effectivePrompt(node, state.nodes, state.edges);
  const images = effectiveImages(node, state.nodes, state.edges);
  const imageUrls = data.mode === "text" ? [] : images.map((i) => i.url);
  const spoken = cleanPrompt(prompt) || prompt.replace(/@\S+/g, "").trim();

  if (!prompt) {
    state.toast("error", "缺少提示词：连接一个文本节点，或在右侧参数面板填写");
    return;
  }

  let settings = useSettingsStore.getState().data;
  if (!settings) {
    await useSettingsStore.getState().load();
    settings = useSettingsStore.getState().data;
  }
  const provider = settings?.provider ?? "mock";

  if (provider === "muse" && !settings?.muse.profileSaved) {
    state.toast("error", "还没连接 Muse：先在「连接 Muse」里完成登录与元素识别");
    useCanvasStore.getState().setUI({ bridgeOpen: true });
    return;
  }
  if (provider === "openai" && !settings?.openai.apiKeySet) {
    state.toast("error", "还没填写 OpenAI 兼容服务的 API Key");
    useCanvasStore.getState().setUI({ settingsOpen: true });
    return;
  }
  if (provider === "fal" && !settings?.fal.apiKeySet) {
    state.toast("error", "还没填写 fal.ai API Key");
    useCanvasStore.getState().setUI({ settingsOpen: true });
    return;
  }

  const abort = new AbortController();
  jobs.set(id, { abort, canceled: false });
  active.add(id);
  syncRunning();

  patch(id, {
    status: "queued",
    progress: 0,
    stage: provider === "muse" ? "等待浏览器" : "已加入队列",
    error: "",
    startedAt: Date.now(),
  });

  try {
    if (provider === "mock") {
      patch(id, { status: "running", stage: "初始化渲染器" });
      const { blob, ext } = await renderMockClip(
        {
          prompt,
          imageUrl: imageUrls[0],
          duration: data.params.duration,
          ratio: data.params.ratio,
          seed: data.params.seed,
        },
        (p, stage) => {
          if (jobs.get(id)?.canceled) return;
          patch(id, { status: "running", progress: p, stage });
        },
        abort.signal,
      );
      if (jobs.get(id)?.canceled) throw new Error("canceled");
      patch(id, { progress: 100, stage: "写入素材库" });
      const up = await api.upload(blob, `muse-take-${id}.${ext}`);
      pushTake(id, {
        id: `take-${Date.now().toString(36)}`,
        url: up.url,
        prompt,
        createdAt: Date.now(),
        provider: "mock",
        model: "local-preview",
        duration: data.params.duration,
        ratio: data.params.ratio,
      });
    } else {
      patch(id, { status: "running", stage: "提交任务" });
      const task = await api.createTask({
        nodeId: id,
        provider,
        model: data.params.model,
        prompt: spoken,
        imageUrl: imageUrls[0],
        imageUrls,
        duration: provider === "muse" ? 10 : data.params.duration,
        ratio: data.params.ratio,
        resolution: data.params.resolution,
        motion: data.params.motion,
        seed: data.params.seed,
        negative: data.params.negative,
      });
      patch(id, { taskId: task.id, status: "running", stage: task.stage || "生成中" });

      for (;;) {
        if (jobs.get(id)?.canceled) {
          await api.cancelTask(task.id).catch(() => {});
          break;
        }
        await sleep(1500);
        if (jobs.get(id)?.canceled) {
          await api.cancelTask(task.id).catch(() => {});
          break;
        }
        const t = await api.getTask(task.id);
        if (t.status === "done" && t.videoUrl) {
          pushTake(id, {
            id: `take-${Date.now().toString(36)}`,
            url: t.videoUrl,
            prompt,
            createdAt: Date.now(),
            provider,
            model: t.model,
            duration: data.params.duration,
            ratio: data.params.ratio,
          });
          break;
        }
        if (t.status === "error") throw new Error(t.error || "生成失败");
        if (t.status === "canceled") {
          patch(id, { status: "idle", progress: 0, stage: "已取消" });
          break;
        }
        patch(id, {
          status: "running",
          progress: t.progress ?? 0,
          stage: t.stage || "生成中",
        });
      }
    }
  } catch (err: any) {
    if (err?.name === "AbortError" || err?.message === "canceled") {
      patch(id, { status: "idle", progress: 0, stage: "已取消" });
    } else {
      patch(id, {
        status: "error",
        error: err?.message || "生成失败",
        stage: "",
      });
      useCanvasStore.getState().toast("error", err?.message || "生成失败");
    }
  } finally {
    jobs.delete(id);
    active.delete(id);
    syncRunning();
  }
}

function pushTake(id: string, take: Take) {
  const node = useCanvasStore.getState().nodes.find((n) => n.id === id);
  if (!node || node.data.kind !== "video") return;
  const takes = [...node.data.takes, take].slice(-8);
  patch(id, {
    status: "done",
    progress: 100,
    stage: "",
    error: "",
    takes,
    activeTakeId: take.id,
  });
}

export function runAllReady() {
  const { nodes, edges } = useCanvasStore.getState();
  const ready = nodes.filter(
    (n) =>
      n.data.kind === "video" &&
      !jobs.has(n.id) &&
      (n.data.status === "idle" || n.data.status === "error" || n.data.status === "done") &&
      effectivePrompt(n, nodes, edges).length > 0,
  );
  if (!ready.length) {
    useCanvasStore.getState().toast("info", "没有可运行的视频节点");
    return;
  }
  ready.forEach((n) => void runVideoNode(n.id));
}