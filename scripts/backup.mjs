#!/usr/bin/env node
// Back up Shelfwise to a folder of your choice, e.g. daily via cron.
//
//   npm run backup -- /path/to/backup/folder
//   (or set SHELFWISE_BACKUP_DIR and run `npm run backup`)
//
// The same contents as Settings → Import and backup → "Download full backup",
// unzipped, and only rewriting files whose content changed, so the folder works
// well in OneDrive/Dropbox or a git repository. Nothing ever reads from the
// backup folder, so syncing it can never conflict with the live database.

import fs from "node:fs";
import path from "node:path";
import { DATA_DIR, DB_FILE, expandHome } from "./lib.mjs";
import { buildJsonFiles, listPhotos, snapshotDatabase } from "../src/lib/backup/core.mjs";

const backupArg = process.argv[2] || process.env.SHELFWISE_BACKUP_DIR;
if (!backupArg) {
  console.error("Usage: npm run backup -- <backup-folder>   (or set SHELFWISE_BACKUP_DIR)");
  process.exit(1);
}
const BACKUP_DIR = path.resolve(expandHome(backupArg));
if (BACKUP_DIR === DATA_DIR || BACKUP_DIR.startsWith(DATA_DIR + path.sep)) {
  console.error("The backup folder must be outside the data folder.");
  process.exit(1);
}
if (!fs.existsSync(DB_FILE)) {
  console.error(`Database not found: ${DB_FILE}`);
  process.exit(1);
}

const stats = { written: 0, unchanged: 0, removed: 0 };

/** Write a file only if its content differs from what is already there. */
function writeIfChanged(file, content) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  if (fs.existsSync(file) && fs.readFileSync(file).equals(content)) {
    stats.unchanged++;
    return;
  }
  fs.writeFileSync(`${file}.tmp`, content);
  fs.renameSync(`${file}.tmp`, file);
  stats.written++;
}

/** Delete files under `subdir` (recursively) that are not in `keep` (paths relative to BACKUP_DIR). */
function removeStale(subdir, keep) {
  const root = path.join(BACKUP_DIR, subdir);
  if (!fs.existsSync(root)) return;
  for (const e of fs.readdirSync(root, { withFileTypes: true, recursive: true })) {
    if (!e.isFile()) continue;
    const full = path.join(e.parentPath ?? e.path, e.name);
    const rel = path.relative(BACKUP_DIR, full).split(path.sep).join("/");
    if (!keep.has(rel)) {
      fs.rmSync(full);
      stats.removed++;
    }
  }
}

fs.mkdirSync(BACKUP_DIR, { recursive: true });

// Database snapshot: written to a temporary name, swapped in only if it differs
const snapshot = path.join(BACKUP_DIR, "shelfwise.db");
await snapshotDatabase(DB_FILE, `${snapshot}.tmp`);
if (fs.existsSync(snapshot) && fs.readFileSync(snapshot).equals(fs.readFileSync(`${snapshot}.tmp`))) {
  fs.rmSync(`${snapshot}.tmp`);
  stats.unchanged++;
} else {
  fs.renameSync(`${snapshot}.tmp`, snapshot);
  stats.written++;
}

// Readable JSON files
const { itemCount, files } = await buildJsonFiles(DB_FILE);
for (const f of files) writeIfChanged(path.join(BACKUP_DIR, f.path), f.content);
removeStale("items", new Set(files.map((f) => f.path)));

// Photos (upload names are unique and never modified, so size is enough to spot changes)
const photos = listPhotos(DATA_DIR);
for (const p of photos) {
  const dest = path.join(BACKUP_DIR, p.path);
  if (fs.existsSync(dest) && fs.statSync(dest).size === fs.statSync(p.source).size) {
    stats.unchanged++;
    continue;
  }
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(p.source, dest);
  stats.written++;
}
removeStale("uploads", new Set(photos.map((p) => p.path)));

console.log(`Backed up ${itemCount} items from ${DB_FILE} to ${BACKUP_DIR} (${stats.written} written, ${stats.unchanged} unchanged, ${stats.removed} removed)`);
