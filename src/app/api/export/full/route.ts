import { NextResponse } from "next/server";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { once } from "node:events";
import { PassThrough, Readable } from "node:stream";
import { Zip, ZipDeflate, ZipPassThrough } from "fflate";
import { DATA_DIR, DB_FILE } from "@/lib/paths";
import { buildJsonFiles, listPhotos, snapshotDatabase } from "@/lib/backup/core.mjs";
import { requireEditor } from "@/lib/auth";

export const dynamic = "force-dynamic";

/**
 * Download everything: database snapshot, one JSON file per item, other data
 * and all photos — as a single zip. Streamed, so large photo libraries don't
 * need to fit in memory.
 */
export async function GET() {
  // The full backup includes private notes, prices and the whole database
  const denied = await requireEditor();
  if (denied) return denied;

  const dbFile = DB_FILE;
  if (!fs.existsSync(dbFile)) {
    return NextResponse.json({ error: "Database not found" }, { status: 404 });
  }

  // Gather everything up front so errors are reported before the download starts
  const snapshot = path.join(os.tmpdir(), `shelfwise-export-${process.pid}-${Date.now()}.db`);
  let jsonFiles: Awaited<ReturnType<typeof buildJsonFiles>>["files"];
  try {
    await snapshotDatabase(dbFile, snapshot);
    jsonFiles = (await buildJsonFiles(dbFile)).files;
  } catch (err) {
    fs.rmSync(snapshot, { force: true });
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
  const photos = listPhotos(DATA_DIR);

  const out = new PassThrough();
  const zip = new Zip((err, chunk, final) => {
    if (err) return out.destroy(err);
    out.write(chunk);
    if (final) out.end();
  });

  // Respect backpressure from a slow client, and stop if the download is cancelled
  const drain = async () => {
    if (out.writableNeedDrain && !out.destroyed) {
      await Promise.race([once(out, "drain"), once(out, "close")]);
    }
    if (out.destroyed) throw new Error("Download cancelled");
  };

  const addFile = async (name: string, source: string, compress: boolean) => {
    const entry = compress ? new ZipDeflate(name, { level: 6 }) : new ZipPassThrough(name);
    zip.add(entry);
    for await (const chunk of fs.createReadStream(source)) {
      entry.push(chunk as Uint8Array);
      await drain();
    }
    entry.push(new Uint8Array(0), true);
  };

  (async () => {
    try {
      await addFile("shelfwise.db", snapshot, true);
      for (const f of jsonFiles) {
        const entry = new ZipDeflate(f.path, { level: 6 });
        zip.add(entry);
        entry.push(f.content, true);
        await drain();
      }
      // Photos are already compressed; store them as-is
      for (const p of photos) await addFile(p.path, p.source, false);
      zip.end();
    } catch (err) {
      out.destroy(err as Error);
    } finally {
      fs.rmSync(snapshot, { force: true });
    }
  })();

  const stamp = new Date().toISOString().slice(0, 10);
  return new NextResponse(Readable.toWeb(out) as ReadableStream, {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="shelfwise-backup-${stamp}.zip"`,
      "Cache-Control": "no-store",
    },
  });
}
