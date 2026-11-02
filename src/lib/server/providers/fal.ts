import fs from "node:fs/promises";
import type { PollResult, ProviderInput } from "./types";

const QUEUE = "https://queue.fal.run";

function findVideoUrl(obj: any, depth = 0): string | null {
  if (!obj || depth > 6) return null;
  if (typeof obj === "string") {
    if (/^https?:\/\/.+\.(mp4|webm|mov)(\?|$)/i.test(obj)) return obj;
    return null;
  }
  if (Array.isArray(obj)) {
    for (const v of obj) {
      const found = findVideoUrl(v, depth + 1);
      if (found) return found;
    }
    return null;
  }
  if (typeof obj === "object") {
    for (const key of ["video", "video_url", "url", "output"]) {
      const found = findVideoUrl(obj[key], depth + 1);
      if (found) return found;
    }
    for (const v of Object.values(obj)) {
      const found = findVideoUrl(v, depth + 1);
      if (found) return found;
    }
  }
  return null;
}

export async function submitFal(
  input: ProviderInput,
  cfg: { apiKey: string; model: string },
) {
  const model = input.model && input.model.includes("/") ? input.model : cfg.model;
  const body: Record<string, unknown> = {
    prompt: input.prompt,
    duration: String(input.duration),
    aspect_ratio: input.ratio,
  };
  if (input.negative) body.negative_prompt = input.negative;

  if (input.imagePath) {
    const buf = await fs.readFile(input.imagePath);
    if (buf.byteLength > 6 * 1024 * 1024) {
      throw new Error("fal.ai 图生视频需要公网图片，本地图片请控制在 6MB 以内");
    }
    body.image_url = `data:${input.imageMime || "image/png"};base64,${buf.toString("base64")}`;
  }

  const res = await fetch(`${QUEUE}/${model}`, {
    method: "POST",
    headers: {
      Authorization: `Key ${cfg.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(120_000),
  });
  const data: any = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error(data?.detail || data?.error || `fal 提交失败 (${res.status})`);
  }
  if (!data?.status_url) throw new Error("fal 没有返回 status_url");
  return {
    statusUrl: data.status_url as string,
    responseUrl: data.response_url as string,
  };
}

export async function pollFal(
  job: { statusUrl: string; responseUrl: string },
  apiKey: string,
): Promise<PollResult> {
  const res = await fetch(job.statusUrl, {
    headers: { Authorization: `Key ${apiKey}` },
    signal: AbortSignal.timeout(30_000),
  });
  const data: any = await res.json().catch(() => null);
  if (!res.ok) throw new Error(`fal 状态查询失败 (${res.status})`);
  const status = String(data?.status || "").toUpperCase();

  if (status === "COMPLETED") {
    const r = await fetch(job.responseUrl, {
      headers: { Authorization: `Key ${apiKey}` },
      signal: AbortSignal.timeout(60_000),
    });
    const out: any = await r.json().catch(() => null);
    const url = findVideoUrl(out);
    if (!url) throw new Error("fal 完成但没有找到视频地址");
    return { status: "done", progress: 100, stage: "下载结果", remoteUrl: url };
  }
  if (status === "FAILED" || status === "ERROR") {
    throw new Error(data?.error || "fal 生成失败");
  }
  return {
    status: "running",
    progress: status === "IN_QUEUE" ? 12 : 55,
    stage: status === "IN_QUEUE" ? "排队中" : "渲染中",
  };
}