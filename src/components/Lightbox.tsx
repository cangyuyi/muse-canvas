"use client";

import { Download, X } from "lucide-react";
import { useCanvasStore } from "@/lib/store";
import { downloadUrl } from "@/lib/utils";

export default function Lightbox() {
  const url = useCanvasStore((s) => s.lightbox);
  const setUI = useCanvasStore((s) => s.setUI);
  if (!url) return null;

  return (
    <div className="lightbox" onMouseDown={() => setUI({ lightbox: null })}>
      <div className="lightbox__bar">
        <button className="btn btn--sm" onClick={() => downloadUrl(url, "muse-take.mp4")}>
          <Download size={12} /> 下载
        </button>
        <button className="btn btn--sm" onClick={() => setUI({ lightbox: null })}>
          <X size={12} /> 关闭
        </button>
      </div>
      <video src={url} autoPlay loop controls onMouseDown={(e) => e.stopPropagation()} />
    </div>
  );
}