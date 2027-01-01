#!/usr/bin/env node
// Sync the Steam library by asking the running Shelfwise to do it, exactly like
// pressing "Sync now". Run daily by deploy/shelfwise-steam-sync.timer.
//
//   npm run sync:steam
//
// Reads SHELFWISE_PASSWORD (to sign the request) and SHELFWISE_PORT (default 2666) from .env.

import { createHmac } from "node:crypto";
import "./lib.mjs";

const port = process.env.SHELFWISE_PORT || "2666";
const password = process.env.SHELFWISE_PASSWORD || "";
// Same token the app gives a signed-in device (see src/lib/auth.ts)
const token = createHmac("sha256", password).update("shelfwise-editor-v1").digest("hex");

try {
  const res = await fetch(`http://127.0.0.1:${port}/api/steam/sync`, {
    method: "POST",
    headers: { Cookie: `shelfwise-editor=${token}` },
    signal: AbortSignal.timeout(5 * 60 * 1000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    console.error(`Steam sync failed: ${data.error ?? res.status}`);
    process.exit(1);
  }
  console.log(`Steam sync: ${data.total} games · ${data.added} new · ${data.updated} updated · ${data.missing} no longer listed`);
} catch (err) {
  console.error(`Couldn't reach Shelfwise on port ${port}. Is it running? (${err.message})`);
  process.exit(1);
}
