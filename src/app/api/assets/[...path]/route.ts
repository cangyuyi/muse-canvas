import fs from "node:fs/promises";
import path from "node:path";
import { ASSET_DIR, MIME, safeJoin } from "@/lib/server/paths";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  req: Request,
  ctx: { params: Promise<{ path: string[] }> },
) {
  try {
    const { path: parts } = await ctx.params;
    const full = safeJoin(ASSET_DIR, parts.join("/"));
    const stat = await fs.stat(full);
    const ext = path.extname(full).toLowerCase();
    const type = MIME[ext] || "application/octet-stream";
    const range = req.headers.get("range");

    if (range) {
      const m = /bytes=(\d*)-(\d*)/.exec(range);
      const start = m?.[1] ? Number(m[1]) : 0;
      const end = m?.[2] ? Math.min(Number(m[2]), stat.size - 1) : stat.size - 1;
      const len = Math.max(0, end - start + 1);
      const handle = await fs.open(full, "r");
      try {
        const buf = Buffer.alloc(len);
        await handle.read(buf, 0, len, start);
        return new Response(buf, {
          status: 206,
          headers: {
            "Content-Type": type,
            "Content-Length": String(len),
            "Content-Range": `bytes ${start}-${end}/${stat.size}`,
            "Accept-Ranges": "bytes",
            "Cache-Control": "public, max-age=31536000, immutable",
          },
        });
      } finally {
        await handle.close();
      }
    }

    const buf = await fs.readFile(full);
    return new Response(buf, {
      headers: {
        "Content-Type": type,
        "Content-Length": String(stat.size),
        "Accept-Ranges": "bytes",
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}