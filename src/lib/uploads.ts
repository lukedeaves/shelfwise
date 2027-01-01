import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { UPLOADS_DIR } from "@/lib/paths";
import { fetchImage } from "@/lib/lookup/http";

/** Save image bytes into the data folder; returns the /uploads/… path to store. */
export async function saveUpload(data: Buffer, ext: string): Promise<string> {
  const filename = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}.${ext}`;
  await mkdir(UPLOADS_DIR, { recursive: true });
  await writeFile(path.join(UPLOADS_DIR, filename), data);
  return `/uploads/${filename}`;
}

/** Download the first of these images that exists (allowed hosts only) and save it. */
export async function downloadCover(urls: string[], hosts: string[]): Promise<string | null> {
  for (const url of urls) {
    const img = await fetchImage(url, hosts);
    if (img) return saveUpload(img.data, img.ext);
  }
  return null;
}
