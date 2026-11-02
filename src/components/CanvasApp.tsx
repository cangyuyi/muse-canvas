"use client";

import { ReactFlowProvider, useReactFlow } from "@xyflow/react";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  createDemoProject,
  createImageNode,
  createTextNode,
  createVideoNode,
  useCanvasStore,
  type Project,
} from "@/lib/store";
import { useSettingsStore } from "@/lib/settings";
import { useThemeStore } from "@/lib/theme";
import { runAllReady, runVideoNode } from "@/lib/generate";
import TopBar from "./TopBar";
import ToolRail from "./ToolRail";
import LibraryPanel from "./LibraryPanel";
import CanvasStage from "./CanvasStage";
import Inspector from "./Inspector";
import EmptyState from "./EmptyState";
import Toasts from "./Toasts";
import CommandPalette from "./CommandPalette";
import SettingsModal from "./SettingsModal";
import BridgeModal from "./BridgeModal";
import AssetLibrary from "./AssetLibrary";
import Lightbox from "./Lightbox";
import ZoomBar from "./ZoomBar";

const STORAGE_KEY = "muse-canvas:project:v1";

function isEditable(el: EventTarget | null) {
  const node = el as HTMLElement | null;
  if (!node) return false;
  const tag = node.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || node.isContentEditable;
}

function Workspace() {
  const hydrated = useCanvasStore((s) => s.hydrated);
  const nodes = useCanvasStore((s) => s.nodes);
  const edges = useCanvasStore((s) => s.edges);
  const name = useCanvasStore((s) => s.name);
  const selected = nodes.filter((n) => n.selected);
  const inspectorOpen = useCanvasStore((s) => s.inspectorOpen);
  const onlyVideo = selected.length === 1 && selected[0].data.kind === "video";
  const [saveState, setSaveState] = useState("已保存");
  const importRef = useRef<HTMLInputElement>(null);
  const { screenToFlowPosition, fitView, getViewport, setViewport, getNode } = useReactFlow();

  useEffect(() => {
    let project: Project | null = null;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) project = JSON.parse(raw) as Project;
    } catch {
      project = null;
    }
    useCanvasStore.getState().hydrate(project ?? createDemoProject());
    void useSettingsStore.getState().load();
    useThemeStore.getState().init();
  }, []);

  // 选中节点时，如果它会被右侧参数面板挡住，就把画布轻轻挪开
  useEffect(() => {
    if (!selected.length) return;
    const stage = document.querySelector(".stage") as HTMLElement | null;
    if (!stage) return;
    const rect = stage.getBoundingClientRect();
    const avail = rect.width;
    const vp = getViewport();
    let dx = 0;
    for (const n of selected) {
      const node = getNode(n.id);
      if (!node) continue;
      const w = node.measured?.width ?? 320;
      const left = vp.x + node.position.x * vp.zoom;
      const right = vp.x + (node.position.x + w) * vp.zoom;
      if (right > avail - 24) dx = Math.min(dx, avail - 24 - right);
      if (left < 12) dx = Math.max(dx, 12 - left);
    }
    if (dx !== 0) {
      setViewport({ ...vp, x: vp.x + dx }, { duration: 220 });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected.map((n) => n.id).join(",")]);

  useEffect(() => {
    if (!hydrated) return;
    setSaveState("保存中…");
    const t = setTimeout(() => {
      const s = useCanvasStore.getState();
      const project: Project = {
        version: 1,
        name: s.name,
        nodes: s.nodes,
        edges: s.edges,
        savedAt: Date.now(),
      };
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(project));
        setSaveState("已保存");
      } catch {
        setSaveState("本地存储已满");
      }
    }, 600);
    return () => clearTimeout(t);
  }, [nodes, edges, name, hydrated]);

  const addAtCenter = useCallback(
    (kind: "text" | "image" | "video") => {
      const c = screenToFlowPosition({
        x: window.innerWidth / 2,
        y: window.innerHeight / 2,
      });
      const pos = { x: c.x - 150, y: c.y - 110 };
      const s = useCanvasStore.getState();
      if (kind === "text") s.addNode(createTextNode(pos));
      else if (kind === "image") s.addNode(createImageNode(pos));
      else s.addNode(createVideoNode(pos));
    },
    [screenToFlowPosition],
  );

  const createTemplate = useCallback(
    (kind: "t2v" | "i2v") => {
      const c = screenToFlowPosition({
        x: window.innerWidth / 2,
        y: window.innerHeight / 2,
      });
      const s = useCanvasStore.getState();
      s.commit();
      const video = createVideoNode({ x: c.x - 180, y: c.y - 110 });
      const nodesNew =
        kind === "t2v"
          ? [createTextNode({ x: c.x - 540, y: c.y - 90 }, ""), video]
          : [
              createTextNode({ x: c.x - 540, y: c.y + 20 }, "缓慢推镜，光影流动，电影质感"),
              createImageNode({ x: c.x - 540, y: c.y - 240 }, ""),
              video,
            ];
      const edgesNew =
        kind === "t2v"
          ? [
              {
                id: `e-${Math.random().toString(36).slice(2, 9)}`,
                source: nodesNew[0].id,
                sourceHandle: "out",
                target: video.id,
                targetHandle: "in",
                type: "default",
              },
            ]
          : [
              {
                id: `e-${Math.random().toString(36).slice(2, 9)}`,
                source: nodesNew[0].id,
                sourceHandle: "out",
                target: video.id,
                targetHandle: "in",
                type: "default",
              },
              {
                id: `e-${Math.random().toString(36).slice(2, 9)}`,
                source: nodesNew[1].id,
                sourceHandle: "out",
                target: video.id,
                targetHandle: "in",
                type: "default",
              },
            ];
      useCanvasStore.setState({
        nodes: [...useCanvasStore.getState().nodes, ...nodesNew],
        edges: [...useCanvasStore.getState().edges, ...edgesNew],
      });
      setTimeout(() => fitView({ padding: 0.24, duration: 320, maxZoom: 1 }), 30);
    },
    [screenToFlowPosition, fitView],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      const s = useCanvasStore.getState();

      if (mod && e.key.toLowerCase() === "k") {
        e.preventDefault();
        s.setUI({ commandOpen: !s.commandOpen });
        return;
      }
      if (e.key === "Escape") {
        s.setUI({ commandOpen: false, settingsOpen: false, bridgeOpen: false, lightbox: null });
        if (isEditable(e.target)) (e.target as HTMLElement).blur();
        useCanvasStore.setState({
          nodes: useCanvasStore.getState().nodes.map((n) => ({ ...n, selected: false })),
        });
        return;
      }
      if (isEditable(e.target)) return;

      if (mod && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) s.redo();
        else s.undo();
        return;
      }
      if (mod && e.key.toLowerCase() === "d") {
        e.preventDefault();
        s.duplicateSelected();
        return;
      }
      if (mod && e.key.toLowerCase() === "a") {
        e.preventDefault();
        s.selectAll();
        return;
      }
      if (mod && e.key === "Enter") {
        e.preventDefault();
        const vids = s.nodes.filter((n) => n.selected && n.data.kind === "video");
        if (vids.length) vids.forEach((n) => void runVideoNode(n.id));
        else runAllReady();
        return;
      }
      if (e.key === "Backspace" || e.key === "Delete") {
        e.preventDefault();
        s.removeSelected();
        return;
      }
      if (!mod && !e.altKey) {
        const k = e.key.toLowerCase();
        if (k === "t") addAtCenter("text");
        if (k === "i") addAtCenter("image");
        if (k === "g") addAtCenter("video");
        if (k === "v") s.setUI({ tool: "select" });
        if (k === "h") s.setUI({ tool: "hand" });
      }
      if (e.key === "1" && e.shiftKey) {
        fitView({ padding: 0.26, duration: 300 });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [addAtCenter, fitView]);

  useEffect(() => {
    const onPaste = async (e: ClipboardEvent) => {
      if (isEditable(e.target)) return;
      const item = Array.from(e.clipboardData?.items ?? []).find((i) =>
        i.type.startsWith("image/"),
      );
      if (!item) return;
      const file = item.getAsFile();
      if (!file) return;
      const { api } = await import("@/lib/api");
      try {
        const res = await api.upload(file, file.name || "pasted.png");
        const c = screenToFlowPosition({
          x: window.innerWidth / 2,
          y: window.innerHeight / 2,
        });
        useCanvasStore
          .getState()
          .addNode(createImageNode({ x: c.x - 140, y: c.y - 120 }, res.url, res.name));
        useCanvasStore.getState().toast("success", "已从剪贴板添加图片");
      } catch (err: any) {
        useCanvasStore.getState().toast("error", err.message || "粘贴失败");
      }
    };
    window.addEventListener("paste", onPaste as any);
    return () => window.removeEventListener("paste", onPaste as any);
  }, [screenToFlowPosition]);

  const exportProject = useCallback(() => {
    const s = useCanvasStore.getState();
    const project: Project = {
      version: 1,
      name: s.name,
      nodes: s.nodes,
      edges: s.edges,
      savedAt: Date.now(),
    };
    const blob = new Blob([JSON.stringify(project, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${s.name || "muse-canvas"}.json`;
    a.click();
    URL.revokeObjectURL(url);
    s.toast("success", "项目已导出");
  }, []);

  const importProject = useCallback(
    (file: File) => {
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const p = JSON.parse(String(reader.result)) as Project;
          if (!Array.isArray(p.nodes)) throw new Error("格式不正确");
          useCanvasStore.getState().hydrate(p);
          setTimeout(() => fitView({ padding: 0.24, duration: 320, maxZoom: 1 }), 60);
          useCanvasStore.getState().toast("success", "项目已导入");
        } catch (e: any) {
          useCanvasStore.getState().toast("error", e.message || "导入失败");
        }
      };
      reader.readAsText(file);
    },
    [fitView],
  );

  useEffect(() => {
    (window as any).__muse = { exportProject, importProject, addAtCenter, fitView };
  }, [exportProject, importProject, addAtCenter, fitView]);

  return (
    <div className="app">
      <TopBar saveState={saveState} onExport={exportProject} onImport={() => importRef.current?.click()} />
      <div className="main">
        <LibraryPanel onAdd={addAtCenter} onTemplate={createTemplate} />
        <div className="stage">
          <CanvasStage />
          <ToolRail onAdd={addAtCenter} />
          <ZoomBar />
          {hydrated && nodes.length === 0 ? <EmptyState onAdd={addAtCenter} onTemplate={createTemplate} /> : null}
        </div>
        {selected.length > 0 && (!onlyVideo || inspectorOpen) ? <Inspector /> : null}
      </div>

      <Toasts />
      <CommandPalette onExport={exportProject} onImport={() => importRef.current?.click()} />
      <SettingsModal />
      <BridgeModal />
      <AssetLibrary />
      <Lightbox />

      <input
        ref={importRef}
        type="file"
        accept="application/json"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) importProject(f);
          e.target.value = "";
        }}
      />
    </div>
  );
}

export default function CanvasApp() {
  return (
    <ReactFlowProvider>
      <Workspace />
    </ReactFlowProvider>
  );
}