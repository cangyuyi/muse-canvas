import { closeBrowser, getStatus } from "@/lib/server/bridge";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST() {
  await closeBrowser();
  return Response.json(await getStatus());
}