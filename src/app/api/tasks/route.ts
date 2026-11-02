import { createTask } from "@/lib/server/tasks";
import { publicSettings } from "@/lib/server/settings";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const prompt = String(body?.prompt || "").trim();
    if (!prompt) {
      return Response.json({ error: "提示词不能为空" }, { status: 400 });
    }
    const settings = await publicSettings();
    const provider = body?.provider || settings.provider;
    if (!["mock", "muse", "openai", "fal"].includes(provider)) {
      return Response.json({ error: "未知的生成服务" }, { status: 400 });
    }
    if (provider === "muse" && !settings.muse.profileSaved) {
      return Response.json(
        { error: "Muse 还没配置：先完成登录与元素识别" },
        { status: 400 },
      );
    }
    if (provider === "openai" && !settings.openai.apiKeySet) {
      return Response.json({ error: "缺少 OpenAI 兼容服务 Key" }, { status: 400 });
    }
    if (provider === "fal" && !settings.fal.apiKeySet) {
      return Response.json({ error: "缺少 fal.ai Key" }, { status: 400 });
    }

    const task = await createTask({
      nodeId: String(body?.nodeId || ""),
      provider,
      model: String(body?.model || "auto"),
      prompt,
      imageUrl: body?.imageUrl ? String(body.imageUrl) : undefined,
      imageUrls: Array.isArray(body?.imageUrls)
        ? body.imageUrls.filter((u: unknown) => typeof u === "string").slice(0, 15)
        : undefined,
      duration: Number(body?.duration) || 8,
      ratio: String(body?.ratio || "16:9"),
      resolution: String(body?.resolution || "720p"),
      motion: Number(body?.motion) || 50,
      seed: body?.seed ?? null,
      negative: body?.negative ? String(body.negative) : "",
    });
    return Response.json(task);
  } catch (e: any) {
    return Response.json({ error: e?.message || "创建任务失败" }, { status: 500 });
  }
}