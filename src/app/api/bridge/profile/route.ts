import { saveProfile } from "@/lib/server/bridge";
import { publicSettings } from "@/lib/server/settings";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PUT(req: Request) {
  try {
    const body = await req.json();
    const sel = body?.selectors;
    if (!sel || !sel.prompt) {
      return Response.json({ error: "至少需要提示词输入框" }, { status: 400 });
    }
    await saveProfile({
      prompt: String(sel.prompt),
      upload: String(sel.upload || ""),
      submit: String(sel.submit),
      result: String(sel.result || ""),
    });
    return Response.json({ ok: true, settings: await publicSettings() });
  } catch (e: any) {
    return Response.json({ error: e?.message || "保存失败" }, { status: 500 });
  }
}