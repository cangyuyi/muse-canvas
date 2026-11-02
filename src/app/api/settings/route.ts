import { publicSettings, writeSettings } from "@/lib/server/settings";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return Response.json(await publicSettings());
}

export async function PUT(req: Request) {
  try {
    const body = await req.json();
    if (!body || typeof body !== "object") {
      return Response.json({ error: "请求体不合法" }, { status: 400 });
    }
    await writeSettings(body);
    return Response.json(await publicSettings());
  } catch (e: any) {
    return Response.json({ error: e?.message || "保存失败" }, { status: 500 });
  }
}