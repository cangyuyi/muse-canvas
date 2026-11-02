"use client";

import { Handle, Position, type NodeProps } from "@xyflow/react";
import { ArrowUpRight, Copy, Sparkles, Trash2, Type } from "lucide-react";
import { createVideoNode, useCanvasStore } from "@/lib/store";
import type { AppNode, TextData } from "@/lib/types";

export default function TextNode({ id, data, selected }: NodeProps<AppNode>) {
  const d = data as TextData;
  const setNodesData = useCanvasStore((s) => s.setNodesData);
  const nodes = useCanvasStore((s) => s.nodes);
  const edges = useCanvasStore((s) => s.edges);
  const addNode = useCanvasStore((s) => s.addNode);
  const commit = useCanvasStore((s) => s.commit);
  const deleteNode = useCanvasStore((s) => s.deleteNode);
  const duplicateNode = useCanvasStore((s) => s.duplicateNode);
  const toast = useCanvasStore((s) => s.toast);

  const spawnVideo = () => {
    if (!d.text.trim()) {
      toast("error", "先写一段镜头描述");
      return;
    }
    const me = nodes.find((n) => n.id === id);
    const pos = me
      ? { x: me.position.x + 360, y: me.position.y + 6 }
      : { x: 0, y: 0 };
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
    toast("success", "已创建视频节点，参数确认后点「生成」");
  };

  return (
    <div className={`node node--text${selected ? " is-selected" : ""}`}>
      <div className="node__head">
        <span className="node__icon">
          <Type size={11} />
        </span>
        <span className="node__title">文本</span>
        <span className="node__menu" title="复制" onClick={() => duplicateNode(id)}>
          <Copy size={12} />
        </span>
        <span className="node__menu" title="删除" onClick={() => deleteNode(id)}>
          <Trash2 size={12} />
        </span>
      </div>

      <textarea
        className="node__text"
        value={d.text}
        placeholder="描述镜头：主体、动作、环境、光线、镜头运动…"
        onFocus={() => commit(`text-${id}`)}
        onChange={(e) => setNodesData(id, () => ({ text: e.target.value }))}
        rows={4}
      />

      <div className="node__foot">
        <span className="chip">{Array.from(d.text).length} 字</span>
        <button className="node__run" onClick={spawnVideo}>
          <Sparkles size={10} />
          生成视频
          <ArrowUpRight size={10} />
        </button>
      </div>

      <Handle type="target" position={Position.Left} id="in" className="port port--in" />
      <Handle type="source" position={Position.Right} id="out" className="port port--out" />
      <span className="handle-tip">拖出去</span>
    </div>
  );
}