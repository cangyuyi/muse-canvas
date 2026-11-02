import { detectElements } from "@/lib/server/bridge";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 90;

export async function POST() {
  try {
    const res = await detectElements();
    return Response.json(res);
  } catch (e: any) {
    return Response.json({ error: e?.message || "识别失败" }, { status: 500 });
  }
}