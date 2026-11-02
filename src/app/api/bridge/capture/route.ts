import { getCaptures } from "@/lib/server/bridge";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const limit = Math.min(100, Number(searchParams.get("limit") || 30));
  return Response.json({ items: getCaptures(limit) });
}