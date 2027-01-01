// Shared helpers for the command-line scripts.
import "dotenv/config";
import os from "node:os";
import path from "node:path";

/** Must match resolveDataDir() in src/lib/paths.ts */
export const expandHome = (/** @type {string} */ p) => p.replace(/^~(?=$|[\\/])/, os.homedir());

export const DATA_DIR = path.resolve(process.cwd(), expandHome(process.env.SHELFWISE_DATA_DIR || "data"));
export const DB_FILE = path.join(DATA_DIR, "shelfwise.db");
