import fs from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { ASSET_DIR, ensureDirs } from "./paths";

const MAX_BYTES = 500 * 1024 * 1024;

export function extFromType(contentType: string | null, fallback = "mp4") {
  const ct = (contentType || "").toLowerCase();
  if (ct.includes("mp4")) return "mp4";
  if (ct.includes("webm")) return "webm";
  if (ct.includes("quicktime")) return "mov";
  if (ct.includes("png")) return "png";
  if (ct.includes("jpeg")) return "jpg";
  if (ct.includes("webp")) return "webp";
  return fallback;
}

export async function saveBuffer(buf: Uint8Array | Buffer, ext: string) {
  await ensureDirs();
  const name = `${Date.now().toString(36)}-${randomUUID().slice(0, 8)}.${ext}`;
  await fs.writeFile(path.join(ASSET_DIR, name), buf);
  return { url: `/api/assets/${name}`, name };
}

export async function downloadToAsset(
  url: string,
  headers: Record<string, string> = {},
  fallbackExt = "mp4",
) {
  const res = await fetch(url, {
    headers,
    signal: AbortSignal.timeout(180_000),
  });
  if (!res.ok) {
    throw new Error(`下载生成结果失败 (${res.status})`);
  }
  const len = Number(res.headers.get("content-length") || 0);
  if (len > MAX_BYTES) throw new Error("生成结果超过 500MB，已跳过本地缓存");
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.byteLength > MAX_BYTES) throw new Error("生成结果超过 500MB，已跳过本地缓存");
  const ext = extFromType(res.headers.get("content-type"), fallbackExt);
  return saveBuffer(buf, ext);
}