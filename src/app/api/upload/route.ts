import { NextRequest, NextResponse } from "next/server";
import { requireEditor } from "@/lib/auth";
import { saveUpload } from "@/lib/uploads";

const TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif" };
const MAX_BYTES = 15 * 1024 * 1024;

/** Upload a photo (form field "file"). Returns { url: "/uploads/…" }. */
export async function POST(req: NextRequest) {
  const denied = await requireEditor();
  if (denied) return denied;
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "No file" }, { status: 400 });
  const ext = TYPES[file.type];
  if (!ext) return NextResponse.json({ error: "Use a JPEG, PNG, WebP or GIF image" }, { status: 400 });
  if (file.size > MAX_BYTES) return NextResponse.json({ error: "That image is over 15 MB" }, { status: 400 });
  const url = await saveUpload(Buffer.from(await file.arrayBuffer()), ext);
  return NextResponse.json({ url }, { status: 201 });
}
