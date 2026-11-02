import fs from "node:fs/promises";
import path from "node:path";
import type { PollResult, ProviderInput } from "./types";
import { sizeFor } from "./types";

export type OpenAIConfig = { baseUrl: string; apiKey: string; model: string };

export async function submitOpenAI(input: ProviderInput, cfg: OpenAIConfig) {
  const base = cfg.baseUrl.replace(/\/+$/, "");
  const model = input.model && input.model !== "auto" ? input.model : cfg.model;
  const headers: Record<string, string> = { Authorization: `Bearer ${cfg.apiKey}` };
  let res: Response;

  if (input.imagePath) {
    const fd = new FormData();
    fd.append("model", model);
    fd.append("prompt", input.prompt);
    fd.append("size", sizeFor(input.ratio, input.resolution));
    fd.append("seconds", String(input.duration));
    const buf = await fs.readFile(input.imagePath);
    fd.append(
      "input_reference",
      new Blob([buf], { type: input.imageMime || "image/png" }),
      path.basename(input.imagePath),
    );
    res = await fetch(`${base}/videos`, {
      method: "POST",
      headers,
      body: fd,
      signal: AbortSignal.timeout(120_000),
    });
  } else {
    res = await fetch(`${base}/videos`, {
      method: "POST",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        prompt: input.prompt,
        size: sizeFor(input.ratio, input.resolution),
        seconds: String(input.duration),
      }),
      signal: AbortSignal.timeout(120_000),
    });
  }

  const data: any = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error(
      data?.error?.message || data?.message || `提交任务失败 (${res.status})`,
    );
  }
  if (!data?.id) throw new Error("接口没有返回任务 id，可能不是 /v1/videos 兼容实现");
  return { id: String(data.id), base, headers, model };
}

export async function pollOpenAI(job: {
  id: string;
  base: string;
  headers: Record<string, string>;
}): Promise<PollResult> {
  const res = await fetch(`${job.base}/videos/${job.id}`, {
    headers: job.headers,
    signal: AbortSignal.timeout(30_000),
  });
  const data: any = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error(data?.error?.message || `查询任务失败 (${res.status})`);
  }
  const status = String(data?.status || "").toLowerCase();
  const progress =
    typeof data?.progress === "number"
      ? data.progress
      : status === "completed"
        ? 100
        : 45;

  if (status === "completed" || status === "succeeded" || status === "success") {
    return {
      status: "done",
      progress: 100,
      stage: "下载结果",
      remoteUrl: `${job.base}/videos/${job.id}/content`,
      headers: job.headers,
    };
  }
  if (status === "failed" || status === "error" || status === "cancelled") {
    throw new Error(data?.error?.message || "生成失败");
  }
  return {
    status: "running",
    progress,
    stage: status === "queued" ? "排队中" : "渲染中",
  };
}