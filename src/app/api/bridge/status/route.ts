import { getStatus } from "@/lib/server/bridge";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return Response.json(await getStatus());
  } catch (e: any) {
    return Response.json({ error: e?.message || "状态读取失败" }, { status: 500 });
  }
}