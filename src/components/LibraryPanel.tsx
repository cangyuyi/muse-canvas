"use client";

import { ArrowUpRight, Clapperboard, ImagePlus, Type, X, Plug, Sparkles, Layers } from "lucide-react";
import { useCanvasStore } from "@/lib/store";

export default function LibraryPanel({
  onAdd,
  onTemplate,
}: {
  onAdd: (k: "text" | "image" | "video") => void;
  onTemplate?: (k: "t2v" | "i2v") => void;
}) {
  const open = useCanvasStore((s) => s.libraryOpen);
  const setUI = useCanvasStore((s) => s.setUI);
  if (!open) return null;

  return (
    <aside className="library">
      <div className="library__head">
        <span className="library__title">节点库</span>
        <button className="icon-btn" onClick={() => setUI({ libraryOpen: false })}>
          <X size={13} />
        </button>
      </div>

      <div className="library__body">
        <div className="lib-group">输入</div>
        <button className="lib-item" onClick={() => onAdd("text")}>
          <span className="lib-item__thumb"><Type size={14} /></span>
          <span className="lib-item__body">
            <span className="lib-item__name">文本 <span className="kbd">T</span></span>
            <span className="lib-item__desc">镜头描述、对白、风格提示词</span>
          </span>
        </button>
        <button className="lib-item" onClick={() => onAdd("image")}>
          <span className="lib-item__thumb"><ImagePlus size={14} /></span>
          <span className="lib-item__body">
            <span className="lib-item__name">参考图 <span className="kbd">I</span></span>
            <span className="lib-item__desc">首帧、角色参考、风格锚点</span>
          </span>
        </button>

        <div className="lib-group">生成</div>
        <button className="lib-item" onClick={() => onAdd("video")}>
          <span className="lib-item__thumb"><Clapperboard size={14} /></span>
          <span className="lib-item__body">
            <span className="lib-item__name">视频生成 <span className="kbd">G</span></span>
            <span className="lib-item__desc">文生视频 / 图生视频，可接两个输入</span>
          </span>
        </button>

        <div className="lib-group">一键模板</div>
        <button className="lib-item" onClick={() => onTemplate?.("t2v")}>
          <span className="lib-item__thumb"><Sparkles size={14} /></span>
          <span className="lib-item__body">
            <span className="lib-item__name">文生视频 <ArrowUpRight size={11} /></span>
            <span className="lib-item__desc">文本 → 视频，最常用的起手式</span>
          </span>
        </button>
        <button className="lib-item" onClick={() => onTemplate?.("i2v")}>
          <span className="lib-item__thumb"><Layers size={14} /></span>
          <span className="lib-item__body">
            <span className="lib-item__name">图生视频 <ArrowUpRight size={11} /></span>
            <span className="lib-item__desc">首帧图 + 运动描述 → 视频</span>
          </span>
        </button>

        <div className="lib-group">连接</div>
        <button className="lib-item" onClick={() => setUI({ bridgeOpen: true })}>
          <span className="lib-item__thumb" style={{ color: "var(--acc)" }}><Plug size={14} /></span>
          <span className="lib-item__body">
            <span className="lib-item__name">Muse 网页会话</span>
            <span className="lib-item__desc">用浏览器登录态驱动生成，无需官方 API</span>
          </span>
        </button>
      </div>

      <div className="library__foot">
        <div className="lib-foot-row"><span className="kbd">⌘K</span>命令面板</div>
        <div className="lib-foot-row"><span className="kbd">空格</span>拖拽</div>
        <div className="lib-foot-row"><span className="kbd">⌘↵</span>运行</div>
        <div className="lib-foot-row"><span className="kbd">⌘D</span>复制</div>
        <div className="lib-foot-meta">本地运行 · v0.1</div>
      </div>
    </aside>
  );
}