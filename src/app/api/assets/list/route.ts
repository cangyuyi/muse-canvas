import fs from "node:fs/promises";
import path from "node:path";
import { ASSET_DIR } from "@/lib/server/paths";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const VIDEO = new Set([".mp4", ".webm", ".mov"]);
const IMAGE = new Set([".png", ".jpg", ".jpeg", ".webp", ".gif"]);

export async function GET() {
  try {
    const names = await fs.readdir(ASSET_DIR).catch(() => [] as string[]);
    const items = [];
    for (const name of names) {
      const ext = path.extname(name).toLowerCase();
      if (!VIDEO.has(ext) && !IMAGE.has(ext)) continue;
      const full = path.join(ASSET_DIR, name);
      const st = await fs.stat(full).catch(() => null);
      if (!st?.isFile()) continue;
      items.push({
        name,
        url: `/api/assets/${encodeURIComponent(name)}`,
        size: st.size,
        mtime: st.mtimeMs,
        kind: VIDEO.has(ext) ? "video" : "image",
      });
    }
    items.sort((a, b) => b.mtime - a.mtime);
    return Response.json({ dir: ASSET_DIR, items: items.slice(0, 200) });
  } catch (e: any) {
    return Response.json({ error: e?.message || "读取失败" }, { status: 500 });
  }
}
