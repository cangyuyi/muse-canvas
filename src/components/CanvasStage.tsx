"use client";

import {
  Background,
  BackgroundVariant,
  ConnectionLineType,
  MiniMap,
  ReactFlow,
  useReactFlow,
  useViewport,
  ViewportPortal,
  type NodeTypes,
} from "@xyflow/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { createImageNode, createTextNode, createVideoNode, placeFree, useCanvasStore } from "@/lib/store";
import { useThemeStore } from "@/lib/theme";
import { api } from "@/lib/api";
import VideoNode from "./nodes/VideoNode";
import TextNode from "./nodes/TextNode";
import ImageNode from "./nodes/ImageNode";
import ContextMenu, { type MenuItem } from "./ContextMenu";
import {
  Clapperboard,
  Copy,
  ImagePlus,
  Maximize2,
  MousePointer2,
  Trash2,
  Type as TypeIcon,
  Wand2,
} from "lucide-react";

const nodeTypes: NodeTypes = {
  text: TextNode,
  image: ImageNode,
  video: VideoNode,
};

export default function CanvasStage() {
  const nodes = useCanvasStore((s) => s.nodes);
  const edges = useCanvasStore((s) => s.edges);
  const onNodesChange = useCanvasStore((s) => s.onNodesChange);
  const onEdgesChange = useCanvasStore((s) => s.onEdgesChange);
  const onConnect = useCanvasStore((s) => s.onConnect);
  const commit = useCanvasStore((s) => s.commit);
  const guides = useCanvasStore((s) => s.guides);
  const hydrated = useCanvasStore((s) => s.hydrated);
  const toast = useCanvasStore((s) => s.toast);
  const editing = nodes.some((n) => n.selected && n.data.kind === "video");
  const theme = useThemeStore((s) => s.resolved);
  const dark = theme === "dark";

  const { screenToFlowPosition, fitView, zoomIn, zoomOut, getViewport, setViewport, getNode } =
    useReactFlow();
  const { zoom } = useViewport();
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const [connectMenu, setConnectMenu] = useState<{
    x: number;
    y: number;
    fromId: string;
    fromKind: string;
  } | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);

  /** 新建节点后，把它挪进可视区（避开底部创作台） */
  const ensureVisible = useCallback(
    (id: string, bottomInset = 210) => {
      const el = wrapperRef.current;
      const node = getNode(id);
      if (!el || !node) {
        setTimeout(() => ensureVisible(id, bottomInset), 160);
        return;
      }
      const rect = el.getBoundingClientRect();
      const vp = getViewport();
      const w = node.measured?.width ?? 320;
      const h = node.measured?.height ?? 340;
      const top = vp.y + node.position.y * vp.zoom;
      const left = vp.x + node.position.x * vp.zoom;
      let dx = 0;
      let dy = 0;
      const bottom = top + h * vp.zoom;
      const right = left + w * vp.zoom;
      if (bottom > rect.height - bottomInset) dy = rect.height - bottomInset - bottom;
      if (top + dy < 12) dy = 12 - top;
      if (right > rect.width - 12) dx = rect.width - 12 - right;
      if (left + dx < 12) dx = 12 - left;
      if (dx || dy) {
        setViewport({ ...vp, x: vp.x + dx, y: vp.y + dy }, { duration: 260 });
      }
    },
    [getViewport, setViewport, getNode],
  );

  useEffect(() => {
    if (!hydrated) return;
    const t = setTimeout(() => fitView({ padding: 0.22, duration: 0, maxZoom: 1 }), 80);
    return () => clearTimeout(t);
  }, [hydrated, fitView]);

  const createNode = useCallback(
    (
      kind: "text" | "image" | "video",
      clientX: number,
      clientY: number,
      from?: { id: string; kind: string },
    ) => {
      const p = screenToFlowPosition({ x: clientX, y: clientY });
      const s = useCanvasStore.getState();
      s.commit();
      const kindCount = s.nodes.filter((n) => n.data.kind === "image").length;
      // 落点即节点位置：新节点的左侧端口正好落在拉线停止的位置
      const node =
        kind === "text"
          ? createTextNode({ x: p.x - 16, y: p.y - 40 })
          : kind === "image"
            ? createImageNode(
                { x: p.x - 16, y: p.y - 60 },
                "",
                undefined,
                `图片${kindCount + 1}`,
              )
            : createVideoNode({ x: p.x, y: p.y - 150 });
      const edges = [...s.edges];
      if (from && kind === "video") {
        edges.push({
          id: `e-${Math.random().toString(36).slice(2, 9)}`,
          source: from.id,
          sourceHandle: "out",
          target: node.id,
          targetHandle: "in",
          type: "default",
        });
      }
      useCanvasStore.setState({
        nodes: [...s.nodes.map((n) => ({ ...n, selected: n.id === node.id })), node].map((n) =>
          n.id === node.id ? { ...n, selected: true } : n,
        ),
        edges,
      });
      if (kind === "video") {
        useCanvasStore.getState().setUI({ focusNodeId: node.id });
        setTimeout(() => useCanvasStore.getState().setUI({ focusNodeId: null }), 1500);
        setTimeout(() => ensureVisible(node.id), 80);
        setTimeout(() => ensureVisible(node.id), 520);
      }
      return node;
    },
    [screenToFlowPosition, ensureVisible],
  );

  const addAt = useCallback(
    (kind: "text" | "image" | "video", clientX: number, clientY: number) => {
      createNode(kind, clientX, clientY);
    },
    [createNode],
  );

  const menuItems: MenuItem[] = [
    { icon: TypeIcon, label: "添加文本节点", hint: "T", onClick: () => addAt("text", menu!.x, menu!.y) },
    { icon: ImagePlus, label: "添加参考图", hint: "I", onClick: () => addAt("image", menu!.x, menu!.y) },
    { icon: Clapperboard, label: "添加视频节点", hint: "V", onClick: () => addAt("video", menu!.x, menu!.y) },
    { divider: true, label: "" },
    {
      icon: MousePointer2,
      label: "全选",
      hint: "⌘A",
      onClick: () => useCanvasStore.getState().selectAll(),
    },
    {
      icon: Maximize2,
      label: "适应画布",
      hint: "⇧1",
      onClick: () => fitView({ padding: 0.22, duration: 320, maxZoom: 1 }),
    },
    {
      icon: Wand2,
      label: "运行全部视频节点",
      hint: "⌘↵",
      onClick: () => import("@/lib/generate").then((m) => m.runAllReady()),
    },
    { divider: true, label: "" },
    {
      icon: Trash2,
      label: "清空画布",
      danger: true,
      onClick: () => {
        if (confirm("清空画布上的所有节点？该操作可以撤销。")) useCanvasStore.getState().clear();
      },
    },
  ];

  const onDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    if (file.type === "application/json" || file.name.endsWith(".json")) {
      (window as any).__muse?.importProject?.(file);
      return;
    }
    if (!file.type.startsWith("image/")) {
      toast("error", "只支持图片或 .json 项目文件");
      return;
    }
    try {
      const res = await api.upload(file, file.name);
      const p = screenToFlowPosition({ x: e.clientX, y: e.clientY });
      const s = useCanvasStore.getState();
      const alias = `图片${s.nodes.filter((n) => n.data.kind === "image").length + 1}`;
      const img = createImageNode(
        placeFree({ x: p.x - 80, y: p.y - 60 }, s.nodes),
        res.url,
        res.name,
        alias,
      );
      const video = createVideoNode(
        placeFree({ x: img.position.x - 20, y: img.position.y + 300 }, [...s.nodes, img]),
      );
      s.commit();
      useCanvasStore.setState({
        nodes: [
          ...s.nodes.map((n) => ({ ...n, selected: false })),
          img,
          { ...video, selected: true },
        ],
        edges: [
          ...s.edges,
          {
            id: `e-${Math.random().toString(36).slice(2, 9)}`,
            source: img.id,
            sourceHandle: "out",
            target: video.id,
            targetHandle: "in",
            type: "default",
          },
        ],
      });
      useCanvasStore.getState().setUI({ focusNodeId: video.id });
      setTimeout(() => useCanvasStore.getState().setUI({ focusNodeId: null }), 1500);
      setTimeout(() => ensureVisible(video.id), 80);
      setTimeout(() => ensureVisible(video.id), 520);
      toast("success", `已创建 ${alias} 和提示词节点，按 @ 引用`);
    } catch (err: any) {
      toast("error", err.message || "上传失败");
    }
  };

  return (
    <div
      ref={wrapperRef}
      className="canvas"
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={onDrop}
    >
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        onConnectEnd={(e, state) => {
          if (!state.fromNode || state.toNode) return;
          const evt = e as MouseEvent;
          if (evt.clientX === undefined) return;
          const t = evt.target as HTMLElement | null;
          if (t?.closest?.(".react-flow__node")) return;
          setConnectMenu({
            x: evt.clientX,
            y: evt.clientY,
            fromId: state.fromNode.id,
            fromKind: state.fromNode.data.kind as string,
          });
        }}
        onNodeDragStart={() => commit()}
        onPaneClick={() => setMenu(null)}
        onPaneContextMenu={(e) => {
          e.preventDefault();
          setMenu({ x: (e as MouseEvent).clientX, y: (e as MouseEvent).clientY });
        }}
        onMoveStart={() => setMenu(null)}
        minZoom={0.15}
        maxZoom={2.5}
        defaultEdgeOptions={{ type: "default" }}
        connectionLineType={ConnectionLineType.Bezier}
        connectionLineStyle={{ stroke: "rgba(154,140,255,.9)", strokeWidth: 1.6 }}
        selectionOnDrag
        panOnDrag={[1]}
        panOnScroll={false}
        zoomOnScroll
        zoomOnPinch
        panActivationKeyCode="Space"
        selectionMode={"partial" as any}
        proOptions={{ hideAttribution: true }}
        fitView
        fitViewOptions={{ padding: 0.22, maxZoom: 1 }}
        deleteKeyCode={null}
        multiSelectionKeyCode={["Meta", "Control", "Shift"]}
        style={{ background: "transparent" }}
      >
        <Background
          variant={BackgroundVariant.Dots}
          gap={22}
          size={1.15}
          color={dark ? "rgba(255,255,255,0.085)" : "rgba(0,0,0,0.14)"}
        />
        <MiniMap
          pannable
          zoomable
          position="bottom-right"
          style={{
            width: 168,
            height: 108,
            background: "transparent",
            margin: 0,
            right: 16,
            bottom: 16,
            opacity: editing ? 0 : 1,
            pointerEvents: editing ? "none" : "auto",
            transition: "opacity .2s ease",
          }}
          maskColor={dark ? "rgba(6,6,8,0.62)" : "rgba(0,0,0,0.10)"}
          nodeColor={(n) =>
            n.type === "video"
              ? dark
                ? "rgba(10,132,255,.75)"
                : "rgba(0,113,227,.72)"
              : dark
                ? "rgba(255,255,255,.32)"
                : "rgba(0,0,0,.32)"
          }
          nodeStrokeWidth={0}
          nodeBorderRadius={3}
        />
        <ViewportPortal>
          {guides.x.map((x, i) => (
            <div
              key={`gx-${i}-${x}`}
              className="guide guide--v"
              style={{ left: x, top: -4000, height: 9000 }}
            />
          ))}
          {guides.y.map((y, i) => (
            <div
              key={`gy-${i}-${y}`}
              className="guide guide--h"
              style={{ top: y, left: -6000, width: 13000 }}
            />
          ))}
        </ViewportPortal>
      </ReactFlow>

      {dragOver ? <div className="drop-veil">松开以添加图片</div> : null}

      {menu ? (
        <ContextMenu
          x={menu.x}
          y={menu.y}
          items={menuItems}
          onClose={() => setMenu(null)}
        />
      ) : null}

      {connectMenu ? (
        <ContextMenu
          x={connectMenu.x}
          y={connectMenu.y}
          title="连接到新节点"
          items={[
            {
              icon: TypeIcon,
              label: "文本",
              onClick: () =>
                createNode("text", connectMenu.x, connectMenu.y, {
                  id: connectMenu.fromId,
                  kind: connectMenu.fromKind,
                }),
            },
            {
              icon: ImagePlus,
              label: "参考图",
              onClick: () =>
                createNode("image", connectMenu.x, connectMenu.y, {
                  id: connectMenu.fromId,
                  kind: connectMenu.fromKind,
                }),
            },
            {
              icon: Clapperboard,
              label: "视频生成",
              onClick: () =>
                createNode("video", connectMenu.x, connectMenu.y, {
                  id: connectMenu.fromId,
                  kind: connectMenu.fromKind,
                }),
            },
          ]}
          onClose={() => setConnectMenu(null)}
        />
      ) : null}

      <div className="zoom-hint">
        {Math.round(zoom * 100)}% · 滚轮缩放 · 空格拖拽
      </div>
    </div>
  );
}