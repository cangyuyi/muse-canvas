import { cancelTask } from "@/lib/server/tasks";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  _req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const { id } = await ctx.params;
  const task = cancelTask(id);
  if (!task) return Response.json({ error: "任务不存在" }, { status: 404 });
  return Response.json(task);
}