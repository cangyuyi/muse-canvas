import { saveBuffer } from "@/lib/server/media";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX = 80 * 1024 * 1024;

export async function POST(req: Request) {
  try {
    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof File)) {
      return Response.json({ error: "没有收到文件" }, { status: 400 });
    }
    if (file.size > MAX) {
      return Response.json({ error: "文件超过 80MB" }, { status: 413 });
    }
    const buf = Buffer.from(await file.arrayBuffer());
    const type = file.type || "";
    let ext = "bin";
    if (type.includes("png")) ext = "png";
    else if (type.includes("jpeg") || type.includes("jpg")) ext = "jpg";
    else if (type.includes("webp")) ext = "webp";
    else if (type.includes("gif")) ext = "gif";
    else if (type.includes("mp4")) ext = "mp4";
    else if (type.includes("webm")) ext = "webm";
    else {
      const nameExt = file.name.split(".").pop()?.toLowerCase();
      if (nameExt && nameExt.length <= 5) ext = nameExt;
    }
    const saved = await saveBuffer(buf, ext);
    return Response.json({ url: saved.url, name: file.name || saved.name });
  } catch (e: any) {
    return Response.json({ error: e?.message || "上传失败" }, { status: 500 });
  }
}