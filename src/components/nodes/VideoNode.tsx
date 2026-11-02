"use client";

import { Handle, Position, type NodeProps } from "@xyflow/react";
import {
  Clapperboard,
  Copy,
  Download,
  Expand,
  Play,
  RefreshCw,
  Trash2,
  Wand2,
  X,
} from "lucide-react";
import { useSettingsStore } from "@/lib/settings";
import { cancelVideoNode, runVideoNode } from "@/lib/generate";
import { cleanPrompt, effectivePrompt, useCanvasStore } from "@/lib/store";
import type { AppNode, VideoData } from "@/lib/types";
import { downloadUrl } from "@/lib/utils";
import NodeComposer from "../NodeComposer";

const MEDIA_HEIGHT: Record<string, number> = {
  "16:9": 178,
  "9:16": 248,
  "1:1": 226,
  "4:3": 198,
};

export default function VideoNode({ id, data, selected }: NodeProps<AppNode>) {
  const d = data as VideoData;
  const node = useCanvasStore((s) => s.nodes.find((n) => n.id === id));
  const edges = useCanvasStore((s) => s.edges);
  const deleteNode = useCanvasStore((s) => s.deleteNode);
  const duplicateNode = useCanvasStore((s) => s.duplicateNode);
  const setUI = useCanvasStore((s) => s.setUI);
  const provider = useSettingsStore((s) => s.data?.provider ?? "mock");
  const muse = provider === "muse";

  const prompt = useCanvasStore((s) => {
    const n = s.nodes.find((x) => x.id === id);
    return n ? effectivePrompt(n, s.nodes, s.edges) : "";
  });
  const imageCount = edges.filter((e) => e.target === id && e.targetHandle === "image").length;

  const active = d.takes.find((t) => t.id === d.activeTakeId) ?? d.takes[d.takes.length - 1];
  const running = d.status === "running" || d.status === "queued";
  const height = MEDIA_HEIGHT[d.params.ratio] ?? 178;
  const ready = cleanPrompt(prompt).length > 0;

  return (
    <div
      className={[
        "node",
        "node--video",
        selected ? "is-selected" : "",
        running ? "is-running" : "",
        d.status === "error" ? "is-error" : "",
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <div className="node__head">
        <span className="node__icon node__icon--accent">
          <Clapperboard size={11} />
        </span>
        <span className="node__title">视频生成</span>
        <span className="node__model" title={d.params.model}>
          {d.params.model === "auto" ? "auto" : d.params.model}
        </span>
        <span className="node__menu" title="复制" onClick={() => duplicateNode(id)}>
          <Copy size={12} />
        </span>
        <span className="node__menu" title="删除" onClick={() => deleteNode(id)}>
          <Trash2 size={12} />
        </span>
      </div>

      <div
        className={`node__media${!active && !running ? " node__media--empty" : ""}`}
        style={{ height }}
        onDoubleClick={() => active && setUI({ lightbox: active.url })}
      >
        {active && !running ? (
          <>
            <video
              key={active.url}
              src={active.url}
              muted
              loop
              playsInline
              autoPlay
              preload="metadata"
            />
            <div className="media-actions">
              <button
                className="media-action"
                title="全屏预览"
                onClick={(e) => {
                  e.stopPropagation();
                  setUI({ lightbox: active.url });
                }}
              >
                <Expand size={12} />
              </button>
              <button
                className="media-action"
                title="下载"
                onClick={(e) => {
                  e.stopPropagation();
                  downloadUrl(active.url, `muse-${active.id}.mp4`);
                }}
              >
                <Download size={12} />
              </button>
              <button
                className="media-action"
                title="重新生成"
                onClick={(e) => {
                  e.stopPropagation();
                  void runVideoNode(id);
                }}
              >
                <RefreshCw size={12} />
              </button>
            </div>
            <span className="media-take">第 {d.takes.length} 次</span>
          </>
        ) : running ? (
          <>
            <div className="shimmer" />
            <div className="gen-overlay">
              <div className="gen-overlay__stage">
                <span className="spinner" />
                <span>{d.stage || "生成中"}</span>
                <span className="gen-overlay__pct">{Math.round(d.progress)}%</span>
              </div>
              <div className="bar">
                <div className="bar__fill" style={{ width: `${Math.max(3, d.progress)}%` }} />
              </div>
            </div>
            <button
              className="media-cancel"
              title="取消"
              onClick={(e) => {
                e.stopPropagation();
                cancelVideoNode(id);
              }}
            >
              <X size={11} />
            </button>
          </>
        ) : d.status === "error" ? (
          <div className="node__placeholder" style={{ height: "100%" }}>
            <span style={{ color: "var(--err)", fontSize: 10.5, padding: "0 8px" }}>
              {d.error || "生成失败"}
            </span>
            <button className="btn btn--sm" onClick={() => void runVideoNode(id)}>
              <RefreshCw size={11} /> 重试
            </button>
          </div>
        ) : (
          <div className="node__placeholder">
            <span
              style={{
                width: 34,
                height: 34,
                borderRadius: 99,
                display: "grid",
                placeItems: "center",
                background: "var(--fill-2)",
                border: "1px solid var(--line)",
              }}
            >
              <Play size={13} />
            </span>
            <span>
              {ready ? (
                <>
                  准备就绪 · <b>⌘↵</b> 开始生成
                </>
              ) : (
                <>写提示词，或把图片拖进来</>
              )}
            </span>
          </div>
        )}
      </div>

      {selected && node ? (
        <NodeComposer node={node} />
      ) : (
        <>
          <div className="node__prompt">
            {prompt ? (
              prompt
            ) : (
              <span style={{ color: "var(--t4)" }}>点击节点写提示词，输入 @ 引用素材…</span>
            )}
          </div>

          <div className="node__foot">
        <div className="chips">
          <span className="chip">
            {d.mode === "text" ? "文生视频" : imageCount ? `参考 ${imageCount}` : "文生视频"}
          </span>
          <span className="chip">{muse ? 10 : d.params.duration}s</span>
          <span className="chip">{d.params.ratio}</span>
          <span className="chip">{d.params.resolution}</span>
        </div>
        {running ? (
          <button className="node__run node__run--stop" onClick={() => cancelVideoNode(id)}>
            <X size={10} /> 停止
          </button>
        ) : (
          <button className="node__run" disabled={!ready} onClick={() => void runVideoNode(id)}>
            <Wand2 size={10} /> 生成
          </button>
        )}
          </div>
        </>
      )}

      <Handle type="target" position={Position.Left} id="in" className="port port--in" />
      <Handle type="source" position={Position.Right} id="out" className="port port--out" />
      <span className="handle-tip">连接素材</span>
    </div>
  );
}