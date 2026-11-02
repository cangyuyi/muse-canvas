import path from "node:path";
import fs from "node:fs/promises";

export const DATA_DIR =
  process.env.MUSE_DATA_DIR || path.join(process.cwd(), ".data");
export const ASSET_DIR = path.join(DATA_DIR, "assets");
export const UPLOAD_DIR = path.join(DATA_DIR, "uploads");
export const PROFILE_DIR = path.join(DATA_DIR, "muse-profile");
export const SETTINGS_FILE = path.join(DATA_DIR, "settings.json");

let ensured: Promise<void> | null = null;

export function ensureDirs() {
  if (!ensured) {
    ensured = (async () => {
      await fs.mkdir(ASSET_DIR, { recursive: true });
      await fs.mkdir(UPLOAD_DIR, { recursive: true });
      await fs.mkdir(DATA_DIR, { recursive: true });
    })();
  }
  return ensured;
}

export function safeJoin(dir: string, name: string) {
  const clean = name.replace(/^\/+/, "").replace(/\.\./g, "");
  const full = path.resolve(dir, clean);
  if (!full.startsWith(path.resolve(dir))) throw new Error("非法路径");
  return full;
}

export const MIME: Record<string, string> = {
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".mov": "video/quicktime",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".json": "application/json",
};