"use client";

import {
  Clapperboard,
  Hand,
  ImagePlus,
  LayoutGrid,
  MousePointer2,
  FolderOpen,
  Plug,
  Type,
} from "lucide-react";
import { useCanvasStore } from "@/lib/store";

export default function ToolRail({ onAdd }: { onAdd: (k: "text" | "image" | "video") => void }) {
  const tool = useCanvasStore((s) => s.tool);
  const setUI = useCanvasStore((s) => s.setUI);
  const libraryOpen = useCanvasStore((s) => s.libraryOpen);

  return (
    <div className="rail">
      <button
        className={`rail__btn${tool === "select" ? " is-active" : ""}`}
        onClick={() => setUI({ tool: "select" })}
      >
        <MousePointer2 size={15} />
        <span className="tip">选择 <span className="kbd">V</span></span>
      </button>
      <button
        className={`rail__btn${tool === "hand" ? " is-active" : ""}`}
        onClick={() => setUI({ tool: "hand" })}
      >
        <Hand size={15} />
        <span className="tip">抓手 <span className="kbd">H</span></span>
      </button>

      <div className="rail__sep" />

      <button className="rail__btn" onClick={() => onAdd("text")}>
        <Type size={15} />
        <span className="tip">文本节点 <span className="kbd">T</span></span>
      </button>
      <button className="rail__btn" onClick={() => onAdd("image")}>
        <ImagePlus size={15} />
        <span className="tip">参考图 <span className="kbd">I</span></span>
      </button>
      <button className="rail__btn" onClick={() => onAdd("video")}>
        <Clapperboard size={15} />
        <span className="tip">视频节点 <span className="kbd">G</span></span>
      </button>

      <div className="rail__sep" />

      <button
        className={`rail__btn${libraryOpen ? " is-active" : ""}`}
        onClick={() => setUI({ libraryOpen: !libraryOpen })}
      >
        <LayoutGrid size={15} />
        <span className="tip">节点库</span>
      </button>
      <button className="rail__btn" onClick={() => setUI({ assetsOpen: true })}>
        <FolderOpen size={15} />
        <span className="tip">素材库</span>
      </button>
      <button className="rail__btn" onClick={() => setUI({ bridgeOpen: true })}>
        <Plug size={15} />
        <span className="tip">连接 Muse</span>
      </button>
    </div>
  );
}