"use client";

import {
  addEdge,
  applyEdgeChanges,
  applyNodeChanges,
  type Connection,
  type EdgeChange,
  type NodeChange,
  type NodePositionChange,
} from "@xyflow/react";
import { create } from "zustand";
import { DEFAULT_PARAMS } from "./defaults";
import type {
  AppEdge,
  AppNode,
  CanvasData,
  ImageData,
  TextData,
  Toast,
  VideoData,
} from "./types";

const uid = () => Math.random().toString(36).slice(2, 10);

type Snapshot = { nodes: AppNode[]; edges: AppEdge[] };

export type Project = {
  version: 1;
  name: string;
  nodes: AppNode[];
  edges: AppEdge[];
  savedAt: number;
};

export function createTextNode(position: { x: number; y: number }, text = ""): AppNode {
  const data: TextData = { kind: "text", title: "文本", text };
  return { id: `text-${uid()}`, type: "text", position, data, selected: false };
}

export function createImageNode(
  position: { x: number; y: number },
  url = "",
  name?: string,
  alias?: string,
): AppNode {
  const data: ImageData = { kind: "image", title: "参考图", url, name, alias };
  return { id: `image-${uid()}`, type: "image", position, data, selected: false };
}

export function createVideoNode(
  position: { x: number; y: number },
  patch: Partial<VideoData> = {},
): AppNode {
  const data: VideoData = {
    kind: "video",
    title: "视频生成",
    prompt: "",
    imageUrl: "",
    params: { ...DEFAULT_PARAMS },
    mode: "reference",
    status: "idle",
    progress: 0,
    stage: "",
    error: "",
    takes: [],
    activeTakeId: null,
    startedAt: 0,
    ...patch,
  };
  return { id: `video-${uid()}`, type: "video", position, data, selected: false };
}

export function createDemoProject(): Project {
  const text = createTextNode(
    { x: -420, y: 40 },
    "雨夜霓虹街道，镜头缓慢推进，湿润路面反射粉紫色的光，一只黑猫从画面左侧走出，电影感浅景深",
  );
  const image = createImageNode(
    { x: -420, y: 300 },
    "/demo/frame-1.jpg",
    "frame-1.jpg",
  );
  const video = createVideoNode(
    { x: 20, y: 120 },
    {
      prompt: "",
      params: { ...DEFAULT_PARAMS, duration: 8, ratio: "16:9" },
    },
  );
  const edges: AppEdge[] = [
    {
      id: `e-${uid()}`,
      source: text.id,
      sourceHandle: "out",
      target: video.id,
      targetHandle: "in",
      type: "default",
    },
    {
      id: `e-${uid()}`,
      source: image.id,
      sourceHandle: "out",
      target: video.id,
      targetHandle: "in",
      type: "default",
    },
  ];
  return { version: 1, name: "未命名画布", nodes: [text, image, video], edges, savedAt: Date.now() };
}

type CanvasState = {
  hydrated: boolean;
  name: string;
  nodes: AppNode[];
  edges: AppEdge[];
  past: Snapshot[];
  future: Snapshot[];
  lastCommit: { tag: string; at: number } | null;

  tool: "select" | "hand";
  libraryOpen: boolean;
  settingsOpen: boolean;
  bridgeOpen: boolean;
  assetsOpen: boolean;
  commandOpen: boolean;
  shortcutsOpen: boolean;
  lightbox: string | null;
  toasts: Toast[];
  guides: { x: number[]; y: number[] };
  runningCount: number;
  focusNodeId: string | null;
  inspectorOpen: boolean;

  hydrate: (project: Project) => void;
  setName: (name: string) => void;
  onNodesChange: (changes: NodeChange<AppNode>[]) => void;
  onEdgesChange: (changes: EdgeChange<AppEdge>[]) => void;
  onConnect: (connection: Connection) => void;
  addNode: (node: AppNode) => void;
  connectSource: (targetId: string, sourceId: string, handle: "prompt" | "image") => void;
  deleteNode: (id: string) => void;
  duplicateNode: (id: string) => void;
  updateData: (id: string, patch: Partial<CanvasData>, tag?: string) => void;
  setNodesData: (id: string, updater: (data: any) => Partial<CanvasData>) => void;
  removeSelected: () => void;
  duplicateSelected: () => void;
  clear: () => void;
  commit: (tag?: string) => void;
  undo: () => void;
  redo: () => void;
  setUI: (patch: Partial<CanvasState>) => void;
  toast: (kind: Toast["kind"], text: string) => void;
  dismissToast: (id: string) => void;
  setGuides: (guides: { x: number[]; y: number[] }) => void;
  setRunning: (n: number) => void;
  selectAll: () => void;
};

export const useCanvasStore = create<CanvasState>((set, get) => ({
  hydrated: false,
  name: "未命名画布",
  nodes: [],
  edges: [],
  past: [],
  future: [],
  lastCommit: null,

  tool: "select",
  libraryOpen: true,
  settingsOpen: false,
  bridgeOpen: false,
  assetsOpen: false,
  commandOpen: false,
  shortcutsOpen: false,
  lightbox: null,
  toasts: [],
  guides: { x: [], y: [] },
  runningCount: 0,
  focusNodeId: null,
  inspectorOpen: false,

  hydrate: (project) =>
    set({
      hydrated: true,
      name: project.name,
      nodes: project.nodes.map((n) => ({ ...n, selected: false })),
      edges: project.edges.map((e) => ({
        ...e,
        selected: false,
        sourceHandle: "out",
        targetHandle: "in",
      })),
      past: [],
      future: [],
      focusNodeId: null,
      inspectorOpen: false,
    }),

  setName: (name) => set({ name }),

  onNodesChange: (changes) => {
    const state = get();
    const dragged = changes.find(
      (c): c is NodePositionChange => c.type === "position" && Boolean(c.dragging),
    );
    const selectedCount = state.nodes.filter((n) => n.selected).length;

    if (!dragged || selectedCount > 1) {
      if (state.guides.x.length || state.guides.y.length) {
        set({ guides: { x: [], y: [] } });
      }
      set({ nodes: applyNodeChanges(changes, state.nodes) });
      return;
    }

    const node = state.nodes.find((n) => n.id === dragged.id);
    const pos = dragged.position;
    if (!node || !pos) {
      set({ nodes: applyNodeChanges(changes, state.nodes) });
      return;
    }

    const w = node.measured?.width ?? 300;
    const h = node.measured?.height ?? 200;
    const threshold = 6;
    let bestX = 0;
    let bestXd = threshold;
    let guideX: number | null = null;
    let bestY = 0;
    let bestYd = threshold;
    let guideY: number | null = null;

    for (const o of state.nodes) {
      if (o.id === node.id || o.selected) continue;
      const ow = o.measured?.width ?? 300;
      const oh = o.measured?.height ?? 200;
      const myXs = [pos.x, pos.x + w / 2, pos.x + w];
      const theirXs = [o.position.x, o.position.x + ow / 2, o.position.x + ow];
      for (const a of myXs) {
        for (const b of theirXs) {
          const d = b - a;
          if (Math.abs(d) < bestXd) {
            bestXd = Math.abs(d);
            bestX = d;
            guideX = b;
          }
        }
      }
      const myYs = [pos.y, pos.y + h / 2, pos.y + h];
      const theirYs = [o.position.y, o.position.y + oh / 2, o.position.y + oh];
      for (const a of myYs) {
        for (const b of theirYs) {
          const d = b - a;
          if (Math.abs(d) < bestYd) {
            bestYd = Math.abs(d);
            bestY = d;
            guideY = b;
          }
        }
      }
    }

    const snapped = {
      x: pos.x + (guideX !== null ? bestX : 0),
      y: pos.y + (guideY !== null ? bestY : 0),
    };
    const nextChanges = changes.map((c) =>
      c.type === "position" && c.id === dragged.id
        ? { ...c, position: snapped }
        : c,
    );

    const gx = guideX !== null && dragged.dragging ? [guideX] : [];
    const gy = guideY !== null && dragged.dragging ? [guideY] : [];
    if (
      state.guides.x[0] !== gx[0] ||
      state.guides.y[0] !== gy[0]
    ) {
      set({ guides: { x: gx, y: gy } });
    }
    set({ nodes: applyNodeChanges(nextChanges, state.nodes) });
  },

  onEdgesChange: (changes) =>
    set((state) => ({ edges: applyEdgeChanges(changes, state.edges) })),

  onConnect: (connection) => {
    const { nodes, edges, commit, toast } = get();
    if (!connection.source || !connection.target) return;
    let source = nodes.find((n) => n.id === connection.source);
    let target = nodes.find((n) => n.id === connection.target);
    if (!source || !target) return;

    // 单点连接：允许从任意一端拉，方向不对就自动调换
    if (source.data.kind === "video" && target.data.kind !== "video") {
      [source, target] = [target, source];
    }
    if (target.data.kind !== "video") {
      toast("error", "只能连接到「视频生成」节点");
      return;
    }
    if (source.data.kind === "video") {
      toast("error", "视频输出暂不能接入其它节点（后续用于延长 / 续写）");
      return;
    }

    const handle = source.data.kind === "image" ? "image" : "prompt";
    commit();
    set({
      edges: addEdge(
        {
          ...connection,
          id: `e-${uid()}`,
          source: source.id,
          target: target.id,
          sourceHandle: "out",
          targetHandle: "in",
          type: "default",
        },
        edges.filter((e) => {
          if (e.target !== target!.id) return true;
          const src = nodes.find((n) => n.id === e.source);
          return src?.data.kind !== source!.data.kind;
        }),
      ),
    });
  },

  addNode: (node) => {
    get().commit();
    set((state) => ({ nodes: [...state.nodes, node] }));
  },

  connectSource: (targetId, sourceId, handle) => {
    const { edges, commit, nodes } = get();
    if (
      edges.some(
        (e) => e.target === targetId && e.source === sourceId && e.targetHandle === handle,
      )
    ) {
      return;
    }
    commit();
    const src = nodes.find((n) => n.id === sourceId);
    set({
      edges: [
        ...edges,
        {
          id: `e-${uid()}`,
          source: sourceId,
          sourceHandle: "out",
          target: targetId,
          targetHandle: "in",
          type: "default",
        },
      ],
    });
  },

  deleteNode: (id) => {
    get().commit();
    set((state) => ({
      nodes: state.nodes.filter((n) => n.id !== id),
      edges: state.edges.filter((e) => e.source !== id && e.target !== id),
    }));
  },

  duplicateNode: (id) => {
    const { nodes, edges, commit } = get();
    const src = nodes.find((n) => n.id === id);
    if (!src) return;
    commit();
    const newId = `${src.data.kind}-${uid()}`;
    set({
      nodes: [
        ...nodes,
        {
          ...src,
          id: newId,
          selected: false,
          position: { x: src.position.x + 36, y: src.position.y + 36 },
          data: JSON.parse(JSON.stringify(src.data)),
        } as AppNode,
      ],
      edges,
    });
  },

  updateData: (id, patch, tag) => {
    if (tag) get().commit(tag);
    set((state) => ({
      nodes: state.nodes.map((n) =>
        n.id === id ? { ...n, data: { ...n.data, ...patch } as CanvasData } : n,
      ),
    }));
  },

  setNodesData: (id, updater) =>
    set((state) => ({
      nodes: state.nodes.map((n) =>
        n.id === id
          ? { ...n, data: { ...n.data, ...updater(n.data) } as CanvasData }
          : n,
      ),
    })),

  removeSelected: () => {
    const { nodes, edges, commit } = get();
    const selected = nodes.filter((n) => n.selected);
    if (!selected.length) return;
    commit();
    const ids = new Set(selected.map((n) => n.id));
    set({
      nodes: nodes.filter((n) => !ids.has(n.id)),
      edges: edges.filter((e) => !ids.has(e.source) && !ids.has(e.target)),
    });
  },

  duplicateSelected: () => {
    const { nodes, edges, commit } = get();
    const selected = nodes.filter((n) => n.selected);
    if (!selected.length) return;
    commit();
    const map = new Map<string, string>();
    const clones = selected.map((n, i) => {
      const id = `${n.data.kind}-${uid()}`;
      map.set(n.id, id);
      return {
        ...n,
        id,
        selected: true,
        position: { x: n.position.x + 40, y: n.position.y + 40 + i * 4 },
        data: JSON.parse(JSON.stringify(n.data)),
      } as AppNode;
    });
    const innerEdges = edges.filter(
      (e) => map.has(e.source) && map.has(e.target),
    );
    set({
      nodes: [...nodes.map((n) => ({ ...n, selected: false })), ...clones],
      edges: [
        ...edges,
        ...innerEdges.map((e) => ({
          ...e,
          id: `e-${uid()}`,
          source: map.get(e.source)!,
          target: map.get(e.target)!,
          selected: false,
        })),
      ],
    });
  },

  clear: () => {
    get().commit();
    set({ nodes: [], edges: [] });
  },

  selectAll: () =>
    set((state) => ({ nodes: state.nodes.map((n) => ({ ...n, selected: true })) })),

  commit: (tag) => {
    const { nodes, edges, past, lastCommit } = get();
    const now = Date.now();
    if (tag && lastCommit && lastCommit.tag === tag && now - lastCommit.at < 900) {
      return;
    }
    set({
      past: [...past.slice(-39), { nodes, edges }],
      future: [],
      lastCommit: { tag: tag ?? "", at: now },
    });
  },

  undo: () => {
    const { past, future, nodes, edges } = get();
    if (!past.length) return;
    const prev = past[past.length - 1];
    set({
      nodes: prev.nodes,
      edges: prev.edges,
      past: past.slice(0, -1),
      future: [...future, { nodes, edges }],
      lastCommit: null,
    });
  },

  redo: () => {
    const { past, future, nodes, edges } = get();
    if (!future.length) return;
    const next = future[future.length - 1];
    set({
      nodes: next.nodes,
      edges: next.edges,
      future: future.slice(0, -1),
      past: [...past, { nodes, edges }],
      lastCommit: null,
    });
  },

  setUI: (patch) => set(patch as Partial<CanvasState>),

  toast: (kind, text) => {
    const id = uid();
    set((state) => ({ toasts: [...state.toasts.slice(-3), { id, kind, text }] }));
    setTimeout(() => get().dismissToast(id), 4200);
  },

  dismissToast: (id) =>
    set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) })),

  setGuides: (guides) => set({ guides }),

  setRunning: (n) => set({ runningCount: n }),
}));

export function effectivePrompt(node: AppNode, nodes: AppNode[], edges: AppEdge[]) {
  if (node.data.kind !== "video") return "";
  const edge = edges.find((e) => {
    if (e.target !== node.id) return false;
    if (e.targetHandle !== "in" && e.targetHandle !== "prompt") return false;
    const src = nodes.find((n) => n.id === e.source);
    return src?.data.kind === "text";
  });
  if (edge) {
    const src = nodes.find((n) => n.id === edge.source);
    if (src && src.data.kind === "text" && src.data.text.trim()) return src.data.text.trim();
  }
  return node.data.prompt.trim();
}

export function placeFree(
  pos: { x: number; y: number },
  nodes: AppNode[],
  size = { w: 320, h: 260 },
) {
  const hit = (x: number, y: number) =>
    nodes.some((n) => {
      const w = n.measured?.width ?? 300;
      const h = n.measured?.height ?? 220;
      return (
        x < n.position.x + w + 20 &&
        x + size.w + 20 > n.position.x &&
        y < n.position.y + h + 20 &&
        y + size.h + 20 > n.position.y
      );
    });
  let x = pos.x;
  let y = pos.y;
  for (let i = 0; i < 14 && hit(x, y); i++) {
    y += size.h + 28;
    if (i === 5) {
      x += size.w + 40;
      y = pos.y;
    }
  }
  return { x, y };
}

export type ImageRef = { nodeId: string; label: string; url: string };

export function imageLabel(node: AppNode, nodes: AppNode[]) {
  if (node.data.kind !== "image") return "";
  if (node.data.alias) return node.data.alias;
  const idx = nodes.filter((n) => n.data.kind === "image").findIndex((n) => n.id === node.id);
  return `图片${Math.max(0, idx) + 1}`;
}

export function effectiveImages(node: AppNode, nodes: AppNode[], edges: AppEdge[]): ImageRef[] {
  if (node.data.kind !== "video") return [];
  const refs: ImageRef[] = [];
  for (const e of edges) {
    if (e.target !== node.id || (e.targetHandle !== "in" && e.targetHandle !== "image")) continue;
    const source = nodes.find((n) => n.id === e.source);
    if (source?.data.kind !== "image") continue;
    const src = nodes.find((n) => n.id === e.source);
    if (src?.data.kind === "image" && src.data.url) {
      refs.push({ nodeId: src.id, label: imageLabel(src, nodes), url: src.data.url });
    }
  }
  if (!refs.length && node.data.imageUrl) {
    refs.push({ nodeId: "inline", label: "首帧", url: node.data.imageUrl });
  }
  return refs;
}

export function effectiveImage(node: AppNode, nodes: AppNode[], edges: AppEdge[]) {
  return effectiveImages(node, nodes, edges)[0]?.url ?? "";
}

/** 把 @图片1 这类引用从提示词里去掉，得到真正发给模型的话 */
export function cleanPrompt(prompt: string) {
  return prompt
    .replace(/@[^\s@]+/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim();
}