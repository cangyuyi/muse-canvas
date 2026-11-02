import { inspectPage } from "@/lib/server/bridge";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return Response.json(await inspectPage());
  } catch (e: any) {
    return Response.json({ error: e?.message || "检查失败" }, { status: 500 });
  }
}
