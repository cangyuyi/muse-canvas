"use client";

import { Clapperboard, ImagePlus, Plug, Sparkles, Type } from "lucide-react";
import { useCanvasStore } from "@/lib/store";

export default function EmptyState({
  onAdd,
  onTemplate,
}: {
  onAdd: (k: "text" | "image" | "video") => void;
  onTemplate: (k: "t2v" | "i2v") => void;
}) {
  const setUI = useCanvasStore((s) => s.setUI);
  return (
    <div className="empty-state">
      <div className="empty-state__inner">
        <div
          style={{
            width: 46,
            height: 46,
            borderRadius: 14,
            border: "1px solid rgba(255,255,255,.1)",
            background:
              "radial-gradient(120% 120% at 30% 0%, var(--acc-bg), var(--fill-1))",
            display: "grid",
            placeItems: "center",
            color: "var(--acc)",
          }}
        >
          <Clapperboard size={19} />
        </div>
        <h2>把想法摆上画布</h2>
        <p>
          文本、参考图、视频节点自由连接。接上 Muse 网页会话后，
          点一下生成，结果直接回到画布上。
        </p>
        <div className="empty-cards">
          <button className="empty-card" onClick={() => onTemplate("t2v")}>
            <div className="empty-card__icon">
              <Type size={13} />
            </div>
            <b>文生视频</b>
            <span>写一段镜头描述，直接出片</span>
          </button>
          <button className="empty-card" onClick={() => onTemplate("i2v")}>
            <div className="empty-card__icon">
              <ImagePlus size={13} />
            </div>
            <b>图生视频</b>
            <span>首帧图 + 运动，图转视频</span>
          </button>
          <button className="empty-card" onClick={() => setUI({ bridgeOpen: true })}>
            <div className="empty-card__icon">
              <Plug size={13} />
            </div>
            <b>连接 Muse</b>
            <span>登录一次，之后全自动</span>
          </button>
        </div>
        <div style={{ display: "flex", gap: 10, marginTop: 18 }}>
          <span className="hint">
            <Sparkles size={11} /> 也可以直接把图片拖进来
          </span>
        </div>
      </div>
    </div>
  );
}