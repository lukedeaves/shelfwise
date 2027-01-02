import { NextResponse } from "next/server";
import { requireEditor } from "@/lib/auth";
import { SteamError, syncSteam } from "@/lib/steam";

export const dynamic = "force-dynamic";

/** Fetch the Steam library now. Also called daily by the systemd timer (npm run sync:steam). */
export async function POST() {
  const denied = await requireEditor();
  if (denied) return denied;
  try {
    return NextResponse.json(await syncSteam());
  } catch (err) {
    // Anything unexpected goes in the service log (journalctl -u shelfwise) with its details
    if (!(err instanceof SteamError)) console.error("Steam sync failed:", err);
    const message = err instanceof SteamError ? err.message : "The Steam sync failed. The details are in the Shelfwise log.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
