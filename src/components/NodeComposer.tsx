"use client";

import {
  ChevronUp,
  Clock3,
  ImagePlus,
  SlidersHorizontal,
  Wand2,
  X,
} from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { api } from "@/lib/api";
import { DURATIONS, MODEL_PRESETS, RATIOS } from "@/lib/defaults";
import { useSettingsStore } from "@/lib/settings";
import { cancelVideoNode, runVideoNode } from "@/lib/generate";
import {
  createImageNode,
  effectiveImages,
  effectivePrompt,
  useCanvasStore,
} from "@/lib/store";
import type { AppNode, TextData, VideoData } from "@/lib/types";
import MentionEditor, { type Mention } from "./MentionEditor";

export default function NodeComposer({ node }: { node: AppNode }) {
  const d = node.data as VideoData;
  const nodes = useCanvasStore((s) => s.nodes);
  const edges = useCanvasStore((s) => s.edges);
  const updateData = useCanvasStore((s) => s.updateData);
  const connectSource = useCanvasStore((s) => s.connectSource);
  const focusNodeId = useCanvasStore((s) => s.focusNodeId);
  const toast = useCanvasStore((s) => s.toast);
  const fileRef = useRef<HTMLInputElement>(null);
  const [paramsOpen, setParamsOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);

  const promptEdge = edges.find(
    (e) =>
      e.target === node.id &&
      (e.targetHandle === "in" || e.targetHandle === "prompt") &&
      nodes.find((n) => n.id === e.source)?.data.kind === "text",
  );
  const textSource = promptEdge
    ? nodes.find((n) => n.id === promptEdge.source && n.data.kind === "text")
    : null;
  const prompt = effectivePrompt(node, nodes, edges);
  const images = useMemo(() => effectiveImages(node, nodes, edges), [node, nodes, edges]);
  // @ 列表只给出「这个节点已经引用的素材」，不再把画布上所有图片都塞进来
  const mentions = useMemo<Mention[]>(
    () => images.map((img) => ({ id: img.nodeId, label: img.label, url: img.url })),
    [images],
  );

  const running = d.status === "running" || d.status === "queued";
  const provider = useSettingsStore((s) => s.data?.provider ?? "mock");
  const muse = provider === "muse";
  const mode = d.mode ?? "reference";

  const removeEdge = (edgeId: string) => {
    useCanvasStore.getState().commit();
    useCanvasStore.setState({
      edges: useCanvasStore.getState().edges.filter((e) => e.id !== edgeId),
    });
  };

  const addReference = async (file: File) => {
    try {
      const up = await api.upload(file, file.name);
      const count = nodes.filter((n) => n.data.kind === "image").length;
      const img = createImageNode(
        { x: node.position.x - 330, y: node.position.y + 30 },
        up.url,
        up.name,
        `图片${count + 1}`,
      );
      useCanvasStore.getState().addNode(img);
      connectSource(node.id, img.id, "image");
      toast("success", "已添加参考素材，可在提示词里 @ 它");
    } catch (e: any) {
      toast("error", e.message || "上传失败");
    }
  };

  const setParams = (patch: Partial<VideoData["params"]>) =>
    updateData(node.id, { params: { ...d.params, ...patch } }, `params-${node.id}`);

  return (
    <div
      className="node-composer nodrag nowheel"
      onMouseDown={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
    >
      <div className="nc-head">
        <div className="nc-tabs">
          <button
            className={`nc-tab${mode === "text" ? " is-active" : ""}`}
            onClick={() => updateData(node.id, { mode: "text" }, `mode-${node.id}`)}
          >
            文生视频
          </button>
          <button
            className={`nc-tab${mode === "reference" ? " is-active" : ""}`}
            onClick={() => updateData(node.id, { mode: "reference" }, `mode-${node.id}`)}
          >
            全能参考
          </button>
        </div>
        {textSource ? <span className="chip">来自文本节点</span> : null}
        <button
          className="nc-ghost"
          style={{ marginLeft: "auto" }}
          onClick={() => setHistoryOpen((v) => !v)}
          title="节点生成历史"
        >
          <Clock3 size={11} /> {d.takes.length}
        </button>
      </div>

      <div className={`nc-refs${mode === "text" ? " is-off" : ""}`}>
        {mode === "text" && images.length ? (
          <span className="nc-note">文生视频模式：已忽略 {images.length} 张参考图</span>
        ) : null}
        {mode === "reference" && images.map((img) => (
          <span className="ref-thumb" key={img.nodeId + img.url} title={img.label}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={img.url} alt="" />
            <span className="ref-thumb__name">{img.label}</span>
            <button
              className="ref-thumb__x"
              onClick={() => {
                const edge = edges.find(
                  (e) =>
                    e.target === node.id &&
                    (e.targetHandle === "in" || e.targetHandle === "image") &&
                    e.source === img.nodeId &&
                    nodes.find((n) => n.id === img.nodeId)?.data.kind === "image",
                );
                if (edge) removeEdge(edge.id);
                // 同时把提示词里的 @图片N 清掉，避免留下无效引用
                const strip = (text: string) =>
                  text
                    .replace(new RegExp(`@${img.label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?=\\s|$)`, "g"), "")
                    .replace(/\s{2,}/g, " ")
                    .trim();
                if (textSource) {
                  updateData(
                    textSource.id,
                    { text: strip((textSource.data as TextData).text) },
                    `text-${textSource.id}`,
                  );
                } else {
                  updateData(node.id, { prompt: strip(d.prompt) }, `prompt-${node.id}`);
                }
              }}
            >
              <X size={9} />
            </button>
          </span>
        ))}
        {mode === "reference" ? (
          <button className="ref-add" title="添加参考图" onClick={() => fileRef.current?.click()}>
            <ImagePlus size={12} />
          </button>
        ) : null}
      </div>

      <MentionEditor
        key={textSource ? textSource.id : node.id}
        value={textSource ? (textSource.data as TextData).text : d.prompt}
        mentions={mentions}
        autoFocus={focusNodeId === node.id}
        placeholder="输入文字或 @ 参考内容，例如：@图片1 作为首帧，镜头缓慢推进…"
        onChange={(text) =>
          textSource
            ? updateData(textSource.id, { text }, `text-${textSource.id}`)
            : updateData(node.id, { prompt: text }, `prompt-${node.id}`)
        }
        onInsertMention={(m) => connectSource(node.id, m.id, "image")}
        onSubmit={() => void runVideoNode(node.id)}
      />

      <div className="nc-foot">
        <button className="nc-pill" onClick={() => setParamsOpen((v) => !v)}>
          {d.params.resolution} · {d.params.ratio} · {muse ? "10s" : `${d.params.duration}s`}
          <ChevronUp size={10} style={{ transform: paramsOpen ? "rotate(180deg)" : "none" }} />
        </button>
        <button className="nc-pill" onClick={() => setParamsOpen((v) => !v)}>
          {MODEL_PRESETS.find((m) => m.value === d.params.model)?.label ?? d.params.model}
        </button>
        <button
          className="nc-ghost"
          style={{ marginLeft: "auto" }}
          title="更多参数"
          onClick={() => useCanvasStore.getState().setUI({ inspectorOpen: true })}
        >
          <SlidersHorizontal size={11} />
        </button>
        {running ? (
          <button className="nc-send" onClick={() => cancelVideoNode(node.id)} title="停止">
            <span className="spinner" />
          </button>
        ) : (
          <button
            className="nc-send"
            disabled={!prompt.trim()}
            onClick={() => void runVideoNode(node.id)}
            title="生成（⌘↵）"
          >
            <Wand2 size={12} />
          </button>
        )}
      </div>

      {paramsOpen ? (
        <div className="nc-pop">
          <div className="field">
            <div className="field__label">模型</div>
            <select
              className="select"
              value={d.params.model}
              onChange={(e) => setParams({ model: e.target.value })}
            >
              {MODEL_PRESETS.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <div className="field__label">比例</div>
            <div className="seg">
              {RATIOS.map((r) => (
                <button
                  key={r}
                  className={`seg__item${d.params.ratio === r ? " is-active" : ""}`}
                  onClick={() => setParams({ ratio: r })}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>
          <div className="field">
            <div className="field__label">
              时长
              {muse ? <span className="field__value">Muse 固定 10 秒</span> : null}
            </div>
            <div className="seg">
              {(muse ? [10] : DURATIONS).map((s) => (
                <button
                  key={s}
                  className={`seg__item${d.params.duration === s ? " is-active" : ""}`}
                  onClick={() => setParams({ duration: s })}
                >
                  {s}s
                </button>
              ))}
            </div>
          </div>
          <div className="field">
            <div className="field__label">分辨率</div>
            <div className="seg">
              {(["720p", "1080p"] as const).map((r) => (
                <button
                  key={r}
                  className={`seg__item${d.params.resolution === r ? " is-active" : ""}`}
                  onClick={() => setParams({ resolution: r })}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : null}

      {historyOpen ? (
        <div className="nc-pop nc-pop--history">
          <div className="section__title">生成历史 · {d.takes.length}</div>
          {d.takes.length ? (
            <div className="thumb-row">
              {d.takes.map((t, i) => (
                <button
                  key={t.id}
                  className={`thumb${d.activeTakeId === t.id ? " is-active" : ""}`}
                  onClick={() =>
                    useCanvasStore.getState().setNodesData(node.id, () => ({ activeTakeId: t.id }))
                  }
                  title={t.prompt}
                >
                  <video src={t.url} muted preload="metadata" />
                  <span className="thumb__num">{i + 1}</span>
                </button>
              ))}
            </div>
          ) : (
            <div className="muted" style={{ fontSize: 11 }}>
              还没有生成记录
            </div>
          )}
        </div>
      ) : null}

      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void addReference(f);
          e.target.value = "";
        }}
      />
    </div>
  );
}