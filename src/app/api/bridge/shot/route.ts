import { screenshotPage } from "@/lib/server/bridge";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const buf = await screenshotPage();
    return new Response(new Uint8Array(buf), {
      headers: { "Content-Type": "image/png", "Cache-Control": "no-store" },
    });
  } catch (e: any) {
    return Response.json({ error: e?.message || "截图失败" }, { status: 500 });
  }
}
