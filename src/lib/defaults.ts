import type { Ratio, VideoParams } from "./types";

export const DEFAULT_PARAMS: VideoParams = {
  model: "auto",
  duration: 8,
  ratio: "16:9",
  resolution: "720p",
  motion: 50,
  seed: null,
  negative: "",
};

export const MODEL_PRESETS = [
  { value: "auto", label: "自动 / 跟随设置" },
  { value: "sora-2", label: "Sora 2" },
  { value: "sora-2-pro", label: "Sora 2 Pro" },
  { value: "veo-3.1", label: "Veo 3.1" },
  { value: "kling-2.5", label: "可灵 2.5" },
  { value: "seedance-1.0-pro", label: "Seedance 1.0 Pro" },
  { value: "wan-2.5", label: "通义万相 2.5" },
];

export const RATIOS: Ratio[] = ["16:9", "9:16", "1:1", "4:3"];

export const RATIO_VALUE: Record<Ratio, number> = {
  "16:9": 16 / 9,
  "9:16": 9 / 16,
  "1:1": 1,
  "4:3": 4 / 3,
};

export const DURATIONS = [4, 6, 8, 10];

export const PROVIDER_LABEL: Record<string, string> = {
  mock: "演示渲染",
  muse: "Muse 网页会话",
  openai: "OpenAI 兼容",
  fal: "fal.ai",
};