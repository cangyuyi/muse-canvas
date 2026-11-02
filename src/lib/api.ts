"use client";

import type { Ratio, Settings } from "./types";

async function req<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers:
      init?.body instanceof FormData
        ? init?.headers
        : { "Content-Type": "application/json", ...(init?.headers ?? {}) },
    cache: "no-store",
  });
  const text = await res.text();
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { error: text.slice(0, 300) };
  }
  if (!res.ok) {
    throw new Error(data?.error || `请求失败 (${res.status})`);
  }
  return data as T;
}

export type TaskPayload = {
  nodeId: string;
  provider: string;
  model: string;
  prompt: string;
  imageUrl?: string;
  imageUrls?: string[];
  duration: number;
  ratio: Ratio;
  resolution: string;
  motion: number;
  seed?: number | null;
  negative?: string;
};

export type TaskState = {
  id: string;
  status: "queued" | "running" | "done" | "error" | "canceled";
  progress: number;
  stage: string;
  videoUrl?: string;
  error?: string;
  provider?: string;
  model?: string;
  logs?: string[];
};

export const api = {
  settings: () => req<Settings>("/api/settings"),
  saveSettings: (patch: Record<string, unknown>) =>
    req<Settings>("/api/settings", { method: "PUT", body: JSON.stringify(patch) }),

  upload: (file: Blob, name: string) => {
    const fd = new FormData();
    fd.append("file", file, name);
    return req<{ url: string; name: string }>("/api/upload", {
      method: "POST",
      body: fd,
    });
  },

  createTask: (payload: TaskPayload) =>
    req<TaskState>("/api/tasks", { method: "POST", body: JSON.stringify(payload) }),
  getTask: (id: string) => req<TaskState>(`/api/tasks/${id}`),
  cancelTask: (id: string) =>
    req<TaskState>(`/api/tasks/${id}/cancel`, { method: "POST" }),

  bridgeStatus: () => req<any>("/api/bridge/status"),
  bridgeLaunch: (url: string, headless: boolean, proxy = "") =>
    req<any>("/api/bridge/launch", {
      method: "POST",
      body: JSON.stringify({ url, headless, proxy }),
    }),
  bridgeClose: () => req<any>("/api/bridge/close", { method: "POST" }),
  bridgeDetect: () => req<any>("/api/bridge/detect", { method: "POST" }),
  bridgePick: (field: string) =>
    req<any>("/api/bridge/pick", { method: "POST", body: JSON.stringify({ field }) }),
  bridgeSaveProfile: (selectors: Record<string, string>) =>
    req<any>("/api/bridge/profile", {
      method: "PUT",
      body: JSON.stringify({ selectors }),
    }),
  bridgeTest: (prompt: string) =>
    req<any>("/api/bridge/test", { method: "POST", body: JSON.stringify({ prompt }) }),
  bridgeCapture: (limit = 40) => req<any>(`/api/bridge/capture?limit=${limit}`),
};