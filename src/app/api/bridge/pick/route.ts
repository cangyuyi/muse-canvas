import { pickElement } from "@/lib/server/bridge";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const field = String(body?.field || "prompt");
    if (!["prompt", "upload", "submit", "result"].includes(field)) {
      return Response.json({ error: "未知字段" }, { status: 400 });
    }
    const selector = await Promise.race([
      pickElement(field),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 100_000)),
    ]);
    if (!selector) {
      return Response.json({ error: "拾取超时，请在浏览器里再试一次" }, { status: 408 });
    }
    return Response.json({ selector });
  } catch (e: any) {
    return Response.json({ error: e?.message || "拾取失败" }, { status: 500 });
  }
}