"use client";

import {
  Clapperboard,
  Copy,
  Dices,
  ImagePlus,
  Link2Off,
  Square,
  Trash2,
  Upload,
  Wand2,
} from "lucide-react";
import { useRef } from "react";
import { api } from "@/lib/api";
import { DURATIONS, MODEL_PRESETS, RATIOS } from "@/lib/defaults";
import { cancelVideoNode, runVideoNode } from "@/lib/generate";
import { createVideoNode, effectiveImage, effectivePrompt, useCanvasStore } from "@/lib/store";
import type { AppNode, ImageData, TextData, VideoData } from "@/lib/types";

export default function Inspector() {
  const nodes = useCanvasStore((s) => s.nodes);
  const selected = nodes.filter((n) => n.selected);
  if (!selected.length) return null;
  if (selected.length > 1) return <MultiInspector count={selected.length} />;
  const node = selected[0];
  if (node.data.kind === "video") return <VideoInspector node={node} />;
  if (node.data.kind === "image") return <ImageInspector node={node} />;
  return <TextInspector node={node} />;
}

function Shell({
  icon,
  title,
  sub,
  children,
  footer,
}: {
  icon: React.ReactNode;
  title: string;
  sub: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  const deselect = () =>
    useCanvasStore.setState({
      nodes: useCanvasStore.getState().nodes.map((n) => ({ ...n, selected: false })),
    });
  return (
    <aside className="inspector">
      <div className="inspector__head">
        <div className="inspector__icon">{icon}</div>
        <div style={{ minWidth: 0 }}>
          <div className="inspector__title">{title}</div>
          <div className="inspector__sub">{sub}</div>
        </div>
        <button className="icon-btn" style={{ marginLeft: "auto" }} onClick={deselect}>
          <Link2Off size={13} />
        </button>
      </div>
      <div className="inspector__body">{children}</div>
      {footer ? <div className="inspector__foot">{footer}</div> : null}
    </aside>
  );
}

function VideoInspector({ node }: { node: AppNode }) {
  const d = node.data as VideoData;
  const nodes = useCanvasStore((s) => s.nodes);
  const edges = useCanvasStore((s) => s.edges);
  const updateData = useCanvasStore((s) => s.updateData);
  const toast = useCanvasStore((s) => s.toast);
  const setNodesData = useCanvasStore((s) => s.setNodesData);
  const fileRef = useRef<HTMLInputElement>(null);

  const promptEdge = edges.find((e) => e.target === node.id && e.targetHandle === "prompt");
  const imageEdge = edges.find((e) => e.target === node.id && e.targetHandle === "image");
  const promptSource = promptEdge ? nodes.find((n) => n.id === promptEdge.source) : null;
  const imageSource = imageEdge ? nodes.find((n) => n.id === imageEdge.source) : null;
  const prompt = effectivePrompt(node, nodes, edges);
  const image = effectiveImage(node, nodes, edges);
  const running = d.status === "running" || d.status === "queued";

  const setParams = (patch: Partial<VideoData["params"]>) =>
    updateData(node.id, { params: { ...d.params, ...patch } }, `params-${node.id}`);

  const removeEdge = (edgeId: string) => {
    useCanvasStore.getState().commit();
    useCanvasStore.setState({
      edges: useCanvasStore.getState().edges.filter((e) => e.id !== edgeId),
    });
  };

  const upload = async (file: File) => {
    try {
      const res = await api.upload(file, file.name);
      updateData(node.id, { imageUrl: res.url }, `frame-${node.id}`);
      toast("success", "首帧已更新");
    } catch (e: any) {
      toast("error", e.message || "上传失败");
    }
  };

  return (
    <Shell
      icon={<Clapperboard size={12} />}
      title="视频生成"
      sub={`${d.status === "running" ? "生成中" : d.status === "error" ? "失败" : d.takes.length ? "已有结果" : "待运行"} · ${node.id.slice(0, 12)}`}
      footer={
        <>
          <button
            className={`btn btn--block ${running ? "" : "btn--primary"}`}
            onClick={() => (running ? cancelVideoNode(node.id) : void runVideoNode(node.id))}
          >
            {running ? (
              <>
                <Square size={11} /> 停止任务
              </>
            ) : (
              <>
                <Wand2 size={13} /> 生成视频 · {d.params.duration}s
              </>
            )}
          </button>
          <div className="foot-hint">
            <span>⌘↵ 运行</span>
            <span>{d.params.ratio} · {d.params.resolution}</span>
          </div>
        </>
      }
    >
      {running ? (
        <div className="progress-box">
          <div className="progress-box__row">
            <span className="dot dot--run" />
            <span>{d.stage || "生成中"}</span>
            <span className="mono" style={{ marginLeft: "auto" }}>{Math.round(d.progress)}%</span>
          </div>
          <div className="bar">
            <div className="bar__fill" style={{ width: `${Math.max(3, d.progress)}%` }} />
          </div>
        </div>
      ) : null}

      {d.status === "error" ? (
        <div className="err-box">{d.error}</div>
      ) : null}

      <div className="section">
        <div className="section__title">
          提示词
          {promptEdge ? <span className="chip">来自文本节点</span> : null}
        </div>
        {promptSource ? (
          <div className="linked-box">
            <div className="linked-box__text">
              {(promptSource.data as TextData).text || "（空文本节点）"}
            </div>
            <button className="btn btn--sm" onClick={() => removeEdge(promptEdge!.id)}>
              <Link2Off size={11} /> 断开
            </button>
          </div>
        ) : (
          <textarea
            className="textarea"
            value={d.prompt}
            placeholder="描述画面：主体、动作、镜头、光线、氛围…"
            onChange={(e) => updateData(node.id, { prompt: e.target.value }, `prompt-${node.id}`)}
            rows={4}
          />
        )}
      </div>

      <div className="section">
        <div className="section__title">
          首帧
          {image ? <span className="chip">图生视频</span> : <span className="chip">可选</span>}
        </div>
        {image ? (
          <div className="first-frame">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={image} alt="first frame" />
            <div className="first-frame__ops">
              <button className="btn btn--sm" onClick={() => fileRef.current?.click()}>
                替换
              </button>
              <button
                className="btn btn--sm"
                onClick={() => {
                  if (imageEdge) removeEdge(imageEdge.id);
                  else updateData(node.id, { imageUrl: "" }, `frame-${node.id}`);
                }}
              >
                移除
              </button>
            </div>
          </div>
        ) : (
          <button className="drop-box" onClick={() => fileRef.current?.click()}>
            <ImagePlus size={15} />
            <span>上传首帧图片，或从左侧连一个参考图节点</span>
          </button>
        )}
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void upload(f);
            e.target.value = "";
          }}
        />
      </div>

      <div className="section">
        <div className="section__title">生成参数</div>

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
          <div className="field__label">画面比例</div>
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
          <div className="field__label">时长</div>
          <div className="seg">
            {DURATIONS.map((s) => (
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

        <div className="field">
          <div className="field__label">
            运动幅度
            <span className="field__value">{d.params.motion}</span>
          </div>
          <input
            className="slider"
            type="range"
            min={0}
            max={100}
            value={d.params.motion}
            onChange={(e) => setParams({ motion: Number(e.target.value) })}
          />
        </div>

        <div className="field">
          <div className="field__label">随机种子</div>
          <div style={{ display: "flex", gap: 6 }}>
            <input
              className="input"
              placeholder="留空为随机"
              value={d.params.seed ?? ""}
              onChange={(e) => {
                const v = e.target.value.trim();
                setParams({ seed: v ? Number(v) : null });
              }}
            />
            <button
              className="btn"
              title="随机种子"
              onClick={() => setParams({ seed: Math.floor(Math.random() * 999999) })}
            >
              <Dices size={13} />
            </button>
          </div>
        </div>

        <div className="field">
          <div className="field__label">负面提示</div>
          <textarea
            className="textarea"
            style={{ minHeight: 54 }}
            value={d.params.negative}
            placeholder="不要出现的元素，例如：水印、文字、变形"
            onChange={(e) => setParams({ negative: e.target.value })}
            rows={2}
          />
        </div>
      </div>

      {d.takes.length ? (
        <div className="section">
          <div className="section__title">生成历史 · {d.takes.length}</div>
          <div className="thumb-row">
            {d.takes.map((t) => (
              <button
                key={t.id}
                className={`thumb${d.activeTakeId === t.id ? " is-active" : ""}`}
                onClick={() => setNodesData(node.id, () => ({ activeTakeId: t.id }))}
                title={t.prompt}
              >
                <video src={t.url} muted preload="metadata" />
                <span className="thumb__num">{t.duration}s</span>
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </Shell>
  );
}

function TextInspector({ node }: { node: AppNode }) {
  const d = node.data as TextData;
  const nodes = useCanvasStore((s) => s.nodes);
  const edges = useCanvasStore((s) => s.edges);
  const updateData = useCanvasStore((s) => s.updateData);
  const addNode = useCanvasStore((s) => s.addNode);
  const deleteNode = useCanvasStore((s) => s.deleteNode);

  const spawn = () => {
    if (!d.text.trim()) return;
    const video = createVideoNode({ x: node.position.x + 360, y: node.position.y });
    addNode(video);
    useCanvasStore.setState({
      edges: [
        ...useCanvasStore.getState().edges,
        {
          id: `e-${Math.random().toString(36).slice(2, 9)}`,
          source: node.id,
          sourceHandle: "text",
          target: video.id,
          targetHandle: "prompt",
          type: "default",
        },
      ],
    });
  };

  return (
    <Shell
      icon={<Copy size={12} />}
      title="文本"
      sub={`提示词 · ${Array.from(d.text).length} 字`}
      footer={
        <button className="btn btn--primary btn--block" onClick={spawn}>
          <Wand2 size={13} /> 生成视频节点
        </button>
      }
    >
      <textarea
        className="textarea"
        style={{ minHeight: 180 }}
        value={d.text}
        placeholder="描述镜头：主体、动作、环境、光线、镜头运动…"
        onChange={(e) => updateData(node.id, { text: e.target.value }, `text-${node.id}`)}
      />
      <button className="btn btn--danger" onClick={() => deleteNode(node.id)}>
        <Trash2 size={12} /> 删除节点
      </button>
    </Shell>
  );
}

function ImageInspector({ node }: { node: AppNode }) {
  const d = node.data as ImageData;
  const updateData = useCanvasStore((s) => s.updateData);
  const addNode = useCanvasStore((s) => s.addNode);
  const deleteNode = useCanvasStore((s) => s.deleteNode);
  const toast = useCanvasStore((s) => s.toast);
  const fileRef = useRef<HTMLInputElement>(null);

  const upload = async (file: File) => {
    try {
      const res = await api.upload(file, file.name);
      updateData(node.id, { url: res.url, name: res.name }, `img-${node.id}`);
      toast("success", "图片已更新");
    } catch (e: any) {
      toast("error", e.message || "上传失败");
    }
  };

  const spawn = () => {
    const video = createVideoNode({ x: node.position.x + 340, y: node.position.y });
    addNode(video);
    useCanvasStore.setState({
      edges: [
        ...useCanvasStore.getState().edges,
        {
          id: `e-${Math.random().toString(36).slice(2, 9)}`,
          source: node.id,
          sourceHandle: "image",
          target: video.id,
          targetHandle: "image",
          type: "default",
        },
      ],
    });
  };

  return (
    <Shell
      icon={<ImagePlus size={12} />}
      title="参考图"
      sub={d.name || "未命名图片"}
      footer={
        <button className="btn btn--primary btn--block" disabled={!d.url} onClick={spawn}>
          <Wand2 size={13} /> 用作首帧生成视频
        </button>
      }
    >
      {d.url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="inspector-img" src={d.url} alt={d.name} />
      ) : (
        <button className="drop-box" style={{ height: 160 }} onClick={() => fileRef.current?.click()}>
          <Upload size={15} />
          <span>上传图片</span>
        </button>
      )}
      <div style={{ display: "flex", gap: 8 }}>
        <button className="btn" style={{ flex: 1 }} onClick={() => fileRef.current?.click()}>
          <Upload size={12} /> 替换图片
        </button>
        <button className="btn btn--danger" onClick={() => deleteNode(node.id)}>
          <Trash2 size={12} />
        </button>
      </div>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void upload(f);
          e.target.value = "";
        }}
      />
    </Shell>
  );
}

function MultiInspector({ count }: { count: number }) {
  const duplicateSelected = useCanvasStore((s) => s.duplicateSelected);
  const removeSelected = useCanvasStore((s) => s.removeSelected);
  return (
    <aside className="inspector">
      <div className="inspector__head">
        <div className="inspector__icon">
          <Clapperboard size={12} />
        </div>
        <div>
          <div className="inspector__title">已选择 {count} 个节点</div>
          <div className="inspector__sub">批量操作</div>
        </div>
      </div>
      <div className="inspector__body">
        <div className="section">
          <div className="section__title">操作</div>
          <button className="btn btn--block" onClick={duplicateSelected}>
            <Copy size={12} /> 复制所选
          </button>
          <button className="btn btn--block btn--danger" onClick={removeSelected}>
            <Trash2 size={12} /> 删除所选
          </button>
        </div>
      </div>
    </aside>
  );
}