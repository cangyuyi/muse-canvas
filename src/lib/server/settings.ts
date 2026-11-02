import fs from "node:fs/promises";
import { SETTINGS_FILE, ensureDirs } from "./paths";
import type { Settings } from "../types";

export type Selectors = {
  prompt: string;
  upload: string;
  submit: string;
  result: string;
};

export type StoredSettings = {
  provider: "mock" | "muse" | "openai" | "fal";
  openai: { baseUrl: string; apiKey: string; model: string };
  fal: { apiKey: string; model: string };
  muse: {
    siteUrl: string;
    selectors: Selectors | null;
    headless: boolean;
    proxy: string;
    keepAlive: boolean;
  };
};

const DEFAULTS: StoredSettings = {
  provider: (process.env.MUSE_PROVIDER as StoredSettings["provider"]) || "mock",
  openai: {
    baseUrl: process.env.MUSE_OPENAI_BASE_URL || "https://api.openai.com/v1",
    apiKey: process.env.MUSE_OPENAI_API_KEY || "",
    model: "sora-2",
  },
  fal: {
    apiKey: process.env.MUSE_FAL_KEY || "",
    model: "fal-ai/kling-video/v2.5-turbo/pro/text-to-video",
  },
  muse: {
    siteUrl: "https://muse.ai/",
    selectors: null,
    headless: false,
    proxy: "",
    keepAlive: false,
  },
};

const g = globalThis as any;
g.__museSettings = g.__museSettings ?? { data: null as StoredSettings | null };

function merge(base: StoredSettings, patch: any): StoredSettings {
  return {
    provider: patch.provider ?? base.provider,
    openai: { ...base.openai, ...(patch.openai ?? {}) },
    fal: { ...base.fal, ...(patch.fal ?? {}) },
    muse: { ...base.muse, ...(patch.muse ?? {}) },
  };
}

export async function readSettings(): Promise<StoredSettings> {
  if (g.__museSettings.data) return g.__museSettings.data;
  await ensureDirs();
  let data = { ...DEFAULTS };
  try {
    const raw = await fs.readFile(SETTINGS_FILE, "utf8");
    data = merge(DEFAULTS, JSON.parse(raw));
  } catch {
    data = { ...DEFAULTS };
  }
  g.__museSettings.data = data;
  return data;
}

export async function writeSettings(patch: any): Promise<StoredSettings> {
  const current = await readSettings();
  const next = merge(current, patch);
  if (!["mock", "muse", "openai", "fal"].includes(next.provider)) {
    next.provider = "mock";
  }
  await ensureDirs();
  await fs.writeFile(SETTINGS_FILE, JSON.stringify(next, null, 2), "utf8");
  g.__museSettings.data = next;
  return next;
}

export async function publicSettings(): Promise<Settings> {
  const s = await readSettings();
  return {
    provider: s.provider,
    openai: {
      baseUrl: s.openai.baseUrl,
      apiKeySet: Boolean(s.openai.apiKey),
      model: s.openai.model,
    },
    fal: { apiKeySet: Boolean(s.fal.apiKey), model: s.fal.model },
    muse: {
      siteUrl: s.muse.siteUrl,
      profileSaved: Boolean(s.muse.selectors?.prompt),
      selectors: s.muse.selectors
        ? {
            prompt: s.muse.selectors.prompt,
            upload: s.muse.selectors.upload,
            submit: s.muse.selectors.submit,
            result: s.muse.selectors.result,
          }
        : null,
      headless: s.muse.headless,
      proxy: s.muse.proxy,
      keepAlive: s.muse.keepAlive,
    },
  };
}