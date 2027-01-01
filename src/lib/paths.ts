import os from "node:os";
import path from "node:path";

/**
 * All user data (the SQLite database and uploaded photos) lives in one data
 * folder so it is easy to find, back up or move. Set SHELFWISE_DATA_DIR to
 * choose it; a leading ~ means your home folder and relative paths resolve
 * against the project folder. Defaults to ./data.
 *
 * Keep in sync with expandHome() in scripts/lib.mjs.
 */
export function resolveDataDir(value: string | undefined): string {
  const dir = (value || "data").replace(/^~(?=$|[\\/])/, os.homedir());
  return path.resolve(/*turbopackIgnore: true*/ process.cwd(), dir);
}

export const DATA_DIR = resolveDataDir(process.env.SHELFWISE_DATA_DIR);

export const UPLOADS_DIR = path.join(DATA_DIR, "uploads");

export const DB_FILE = path.join(DATA_DIR, "shelfwise.db");
