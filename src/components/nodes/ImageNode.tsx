"use client";

import { Handle, Position, type NodeProps } from "@xyflow/react";
import { Copy, ImagePlus, Loader2, Sparkles, Trash2, Upload } from "lucide-react";
import { useRef, useState } from "react";
import { api } from "@/lib/api";
import { createVideoNode, useCanvasStore } from "@/lib/store";
import type { AppNode, ImageData } from "@/lib/types";

export default function ImageNode({ id, data, selected }: NodeProps<AppNode>) {
  const d = data as ImageData;
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [over, setOver] = useState(false);

  const nodes = useCanvasStore((s) => s.nodes);
  const edges = useCanvasStore((s) => s.edges);
  const updateData = useCanvasStore((s) => s.updateData);
  const addNode = useCanvasStore((s) => s.addNode);
  const deleteNode = useCanvasStore((s) => s.deleteNode);
  const duplicateNode = useCanvasStore((s) => s.duplicateNode);
  const toast = useCanvasStore((s) => s.toast);

  const upload = async (file: File) => {
    if (!file.type.startsWith("image/")) {
      toast("error", "只支持图片文件");
      return;
    }
    setUploading(true);
    try {
      const res = await api.upload(file, file.name);
      updateData(id, { url: res.url, name: res.name }, `img-${id}`);
      toast("success", "图片已加入画布");
    } catch (e: any) {
      toast("error", e.message || "上传失败");
    } finally {
      setUploading(false);
    }
  };

  const spawnVideo = () => {
    if (!d.url) {
      toast("error", "先上传一张参考图");
      return;
    }
    const me = nodes.find((n) => n.id === id);
    const pos = me ? { x: me.position.x + 340, y: me.position.y + 6 } : { x: 0, y: 0 };
    const video = createVideoNode(pos);
    addNode(video);
    useCanvasStore.setState({
      nodes: useCanvasStore.getState().nodes.map((n) => ({
        ...n,
        selected: n.id === video.id,
      })),
      edges: [
        ...useCanvasStore.getState().edges,
        {
          id: `e-${Math.random().toString(36).slice(2, 9)}`,
          source: id,
          sourceHandle: "out",
          target: video.id,
          targetHandle: "in",
          type: "default",
        },
      ],
    });
    useCanvasStore.getState().setUI({ focusNodeId: video.id });
    setTimeout(() => useCanvasStore.getState().setUI({ focusNodeId: null }), 1500);
    toast("success", "已创建视频节点，这张图会作为首帧");
  };

  return (
    <div className={`node node--image${selected ? " is-selected" : ""}`}>
      <div className="node__head">
        <span className="node__icon">
          <ImagePlus size={11} />
        </span>
        <span className="node__title">参考图</span>
        <span className="node__menu" title="复制" onClick={() => duplicateNode(id)}>
          <Copy size={12} />
        </span>
        <span className="node__menu" title="删除" onClick={() => deleteNode(id)}>
          <Trash2 size={12} />
        </span>
      </div>

      <div
        className="node__media"
        style={{ marginBottom: 0 }}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          const f = e.dataTransfer.files?.[0];
          if (f) void upload(f);
        }}
      >
        {d.url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img className="node__img" src={d.url} alt={d.name ?? "reference"} />
        ) : (
          <button
            className={`node__drop${over ? " is-over" : ""}`}
            style={{ width: "100%" }}
            onClick={() => inputRef.current?.click()}
          >
            {uploading ? (
              <Loader2 size={16} className="spinner" style={{ border: "none" }} />
            ) : (
              <Upload size={15} />
            )}
            <span>拖入图片 / 点击上传</span>
          </button>
        )}
      </div>

      <div className="node__foot">
        <span className="node__file" title={d.name}>
          {d.name || "未命名"}
        </span>
        <button
          className="node__run"
          onClick={() => (d.url ? spawnVideo() : inputRef.current?.click())}
        >
          {d.url ? <Sparkles size={10} /> : <Upload size={10} />}
          {d.url ? "用作首帧" : "上传图片"}
        </button>
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void upload(f);
          e.target.value = "";
        }}
      />

      <Handle type="target" position={Position.Left} id="in" className="port port--in" />
      <Handle type="source" position={Position.Right} id="out" className="port port--out" />
      <span className="handle-tip">拖出去</span>
    </div>
  );
}