import { getStatus, launchBrowser } from "@/lib/server/bridge";
import { writeSettings } from "@/lib/server/settings";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const url = String(body?.url || "").trim();
    if (!/^https?:\/\//i.test(url)) {
      return Response.json(
        { error: "请填写完整的站点地址（以 http:// 或 https:// 开头）" },
        { status: 400 },
      );
    }
    const headless = Boolean(body?.headless);
    const proxy = String(body?.proxy || "").trim();
    await writeSettings({ muse: { siteUrl: url, headless, proxy } });
    await launchBrowser(url, headless, proxy);
    return Response.json(await getStatus());
  } catch (e: any) {
    return Response.json({ error: e?.message || "启动失败" }, { status: 500 });
  }
}