"use client";

import { useReactFlow, useViewport } from "@xyflow/react";
import { Maximize2, Minus, Plus } from "lucide-react";

export default function ZoomBar() {
  const { zoomIn, zoomOut, fitView, zoomTo } = useReactFlow();
  const { zoom } = useViewport();

  return (
    <div className="zoom-pill">
      <button className="icon-btn" title="缩小" onClick={() => zoomOut({ duration: 180 })}>
        <Minus size={13} />
      </button>
      <button
        className="zoom-pill__value"
        title="恢复 100%"
        onClick={() => zoomTo(1, { duration: 220 })}
        style={{ background: "none", height: 26, borderRadius: 6 }}
      >
        {Math.round(zoom * 100)}%
      </button>
      <button className="icon-btn" title="放大" onClick={() => zoomIn({ duration: 180 })}>
        <Plus size={13} />
      </button>
      <div className="zoom-pill__sep" />
      <button
        className="icon-btn"
        title="适应画布 ⇧1"
        onClick={() => fitView({ padding: 0.22, duration: 300, maxZoom: 1 })}
      >
        <Maximize2 size={12} />
      </button>
    </div>
  );
}