"use client";

import type { Ratio } from "./types";

export type MockSpec = {
  prompt: string;
  imageUrl?: string;
  duration: number;
  ratio: Ratio;
  seed?: number | null;
};

function sizeFor(ratio: Ratio) {
  switch (ratio) {
    case "9:16":
      return { w: 720, h: 1280 };
    case "1:1":
      return { w: 1024, h: 1024 };
    case "4:3":
      return { w: 1024, h: 768 };
    default:
      return { w: 1280, h: 720 };
  }
}

const MIMES = [
  "video/mp4;codecs=avc1.42E01E",
  "video/mp4",
  "video/webm;codecs=vp9",
  "video/webm;codecs=vp8",
  "video/webm",
];

function pickMime() {
  if (typeof MediaRecorder === "undefined") return null;
  for (const m of MIMES) {
    try {
      if (MediaRecorder.isTypeSupported(m)) return m;
    } catch {
      /* ignore */
    }
  }
  return null;
}

async function loadImage(src: string): Promise<HTMLImageElement | null> {
  if (!src) return null;
  try {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.src = src;
    await img.decode();
    return img;
  } catch {
    return null;
  }
}

function drawCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  w: number,
  h: number,
  zoom: number,
  panX: number,
  panY: number,
) {
  const scale = Math.max(w / img.width, h / img.height) * zoom;
  const dw = img.width * scale;
  const dh = img.height * scale;
  ctx.drawImage(img, (w - dw) / 2 + panX, (h - dh) / 2 + panY, dw, dh);
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
) {
  const chars = Array.from(text);
  const lines: string[] = [];
  let line = "";
  for (const ch of chars) {
    if (ctx.measureText(line + ch).width > maxWidth && line) {
      lines.push(line);
      line = ch;
      if (lines.length === maxLines) break;
    } else {
      line += ch;
    }
  }
  if (lines.length < maxLines && line) lines.push(line);
  return lines;
}

/**
 * 零依赖的本地演示渲染：用 canvas + MediaRecorder 合成一段真实可播放的短片，
 * 让没有 API Key 的用户也能完整体验「画布 → 排队 → 渲染 → 回片」的链路。
 */
export async function renderMockClip(
  spec: MockSpec,
  onProgress: (p: number, stage: string) => void,
  signal?: AbortSignal,
): Promise<{ blob: Blob; ext: string }> {
  const mime = pickMime();
  if (!mime) throw new Error("当前浏览器不支持 MediaRecorder，无法本地演示渲染");
  const { w, h } = sizeFor(spec.ratio);
  const fps = 30;
  const duration = Math.max(2, Math.min(spec.duration || 4, 6));

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("无法创建画布上下文");

  const image = await loadImage(spec.imageUrl ?? "");

  const noise = document.createElement("canvas");
  noise.width = 96;
  noise.height = 96;
  const nctx = noise.getContext("2d")!;
  const nimg = nctx.createImageData(96, 96);
  for (let i = 0; i < nimg.data.length; i += 4) {
    const v = 120 + Math.random() * 135;
    nimg.data[i] = v;
    nimg.data[i + 1] = v;
    nimg.data[i + 2] = v;
    nimg.data[i + 3] = 26;
  }
  nctx.putImageData(nimg, 0, 0);

  const stream = canvas.captureStream(fps);
  const rec = new MediaRecorder(stream, {
    mimeType: mime,
    videoBitsPerSecond: 6_000_000,
  });
  const chunks: BlobPart[] = [];
  rec.ondataavailable = (e) => {
    if (e.data.size) chunks.push(e.data);
  };

  const done = new Promise<Blob>((resolve, reject) => {
    rec.onstop = () => resolve(new Blob(chunks, { type: mime.split(";")[0] }));
    rec.onerror = () => reject(new Error("录制失败"));
  });

  const seed = spec.seed ?? Math.floor(Math.random() * 9999);
  const t0 = performance.now();
  let raf = 0;

  const frame = () => {
    if (signal?.aborted) {
      try {
        rec.stop();
      } catch {
        /* noop */
      }
      return;
    }
    const t = (performance.now() - t0) / 1000;
    const p = Math.min(t / duration, 1);

    // 底色
    ctx.fillStyle = "#07070a";
    ctx.fillRect(0, 0, w, h);

    if (image) {
      const scale = 1 + p * 0.08;
      drawCover(ctx, image, w, h, scale, Math.sin(t * 0.35) * 14, -p * 18);
      ctx.fillStyle = "rgba(8,8,12,0.35)";
      ctx.fillRect(0, 0, w, h);
    } else {
      const g = ctx.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, `hsl(${(seed + t * 8) % 360} 48% 16%)`);
      g.addColorStop(1, `hsl(${(seed + 120 + t * 6) % 360} 55% 8%)`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }

    // 流动光斑
    ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < 4; i++) {
      const cx = w * (0.5 + 0.34 * Math.sin(t * 0.5 + i * 2.1 + seed));
      const cy = h * (0.5 + 0.3 * Math.cos(t * 0.42 + i * 1.7 + seed * 0.5));
      const r = Math.min(w, h) * (0.32 + 0.12 * Math.sin(t * 0.6 + i));
      const hue = (seed * 3 + i * 46 + t * 14) % 360;
      const rg = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
      rg.addColorStop(0, `hsla(${hue}, 90%, 62%, 0.24)`);
      rg.addColorStop(1, "hsla(0,0%,0%,0)");
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalCompositeOperation = "source-over";

    // 颗粒
    ctx.globalAlpha = 0.55;
    for (let y = 0; y < h; y += 96) {
      for (let x = 0; x < w; x += 96) {
        ctx.drawImage(noise, x, y, 96, 96);
      }
    }
    ctx.globalAlpha = 1;

    // 暗角
    const vg = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.2, w / 2, h / 2, Math.max(w, h) * 0.72);
    vg.addColorStop(0, "rgba(0,0,0,0)");
    vg.addColorStop(1, "rgba(0,0,0,0.62)");
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, w, h);

    // 字幕
    const pad = Math.round(w * 0.045);
    ctx.fillStyle = "rgba(244,244,248,0.92)";
    ctx.font = `${Math.round(w * 0.0165)}px -apple-system, "PingFang SC", sans-serif`;
    ctx.textBaseline = "alphabetic";
    const text = spec.prompt?.trim() || "untitled shot";
    const lines = wrapText(ctx, text, w - pad * 2, 2);
    lines.forEach((line, i) => {
      ctx.fillText(line, pad, h - pad - (lines.length - 1 - i) * Math.round(w * 0.024));
    });

    // 水印 / 时间码
    ctx.fillStyle = "rgba(255,255,255,0.32)";
    ctx.font = `${Math.round(w * 0.011)}px ui-monospace, SFMono-Regular, monospace`;
    ctx.fillText("MUSE CANVAS · LOCAL PREVIEW", pad, pad + 6);
    const tc = `00:00:${String(Math.floor(t)).padStart(2, "0")}:${String(Math.floor((t % 1) * 24)).padStart(2, "0")}`;
    const tw = ctx.measureText(tc).width;
    ctx.fillText(tc, w - pad - tw, pad + 6);

    onProgress(Math.round(p * 100), p < 0.12 ? "分配画布" : p < 0.6 ? "采样运动" : "合成帧序列");

    if (p < 1) raf = requestAnimationFrame(frame);
    else {
      onProgress(100, "写入文件");
      setTimeout(() => {
        try {
          rec.stop();
        } catch {
          /* noop */
        }
      }, 180);
    }
  };

  rec.start(250);
  raf = requestAnimationFrame(frame);

  try {
    const blob = await done;
    const ext = mime.includes("mp4") ? "mp4" : "webm";
    return { blob, ext };
  } finally {
    cancelAnimationFrame(raf);
    stream.getTracks().forEach((t) => t.stop());
  }
}