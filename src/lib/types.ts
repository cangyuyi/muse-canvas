import type { Edge, Node } from "@xyflow/react";

export type NodeKind = "text" | "image" | "video";

export type GenStatus = "idle" | "queued" | "running" | "done" | "error";

export type Ratio = "16:9" | "9:16" | "1:1" | "4:3";

export type VideoParams = {
  model: string;
  duration: number;
  ratio: Ratio;
  resolution: "720p" | "1080p";
  motion: number;
  seed: number | null;
  negative: string;
};

export type Take = {
  id: string;
  url: string;
  poster?: string;
  prompt: string;
  createdAt: number;
  provider: string;
  model?: string;
  duration?: number;
  ratio?: string;
};

export type TextData = {
  kind: "text";
  title: string;
  text: string;
};

export type ImageData = {
  kind: "image";
  title: string;
  url: string;
  name?: string;
  alias?: string;
};

export type VideoData = {
  kind: "video";
  title: string;
  prompt: string;
  /** 提示词框里保持焦点的标记，由画布创建节点时置位 */
  focus?: number;
  imageUrl: string;
  params: VideoParams;
  mode?: "text" | "reference";
  status: GenStatus;
  progress: number;
  stage: string;
  error: string;
  takes: Take[];
  activeTakeId: string | null;
  startedAt: number;
  taskId?: string | null;
};

export type CanvasData = TextData | ImageData | VideoData;

export type AppNode = Node<CanvasData>;
export type AppEdge = Edge;

export type Toast = {
  id: string;
  kind: "info" | "success" | "error";
  text: string;
};

export type BridgeStatus = {
  running: boolean;
  loggedIn: boolean;
  url: string;
  profileSaved: boolean;
  recording: boolean;
  picking: string | null;
  browserMode: "headed" | "headless";
  proxy?: string;
  error?: string;
};

export type Settings = {
  provider: "mock" | "muse" | "openai" | "fal";
  openai: { baseUrl: string; apiKeySet: boolean; model: string };
  fal: { apiKeySet: boolean; model: string };
  muse: {
    siteUrl: string;
    profileSaved: boolean;
    selectors: {
      prompt: string;
      upload: string;
      submit: string;
      result: string;
    } | null;
    headless: boolean;
    proxy: string;
    keepAlive?: boolean;
  };
  ffmpegAvailable?: boolean;
};