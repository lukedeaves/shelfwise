import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireEditor } from "@/lib/auth";
import { bad, handle, oneOf, readBody, str } from "@/lib/api";
import { SteamError, createFromSteam, matchSteamGame } from "@/lib/steam";
import { queueDetails } from "@/lib/steam-details-job";

/** { action: "match", workId, editionId? } | { action: "create" } | { action: "ignore" } | { action: "restore" } */
export const POST = handle(async (req: NextRequest, { params }: { params: Promise<{ appId: string }> }) => {
  const denied = await requireEditor();
  if (denied) return denied;
  const appId = Number((await params).appId);
  if (!Number.isInteger(appId)) return bad("Unknown game", 404);
  const body = await readBody(req);
  const action = oneOf(body.action, ["match", "create", "ignore", "restore"] as const);
  const prisma = await db();
  try {
    if (action === "match") {
      const workId = str(body.workId, 50);
      if (!workId) return bad("Choose the item it matches");
      await matchSteamGame(appId, workId, str(body.editionId, 50));
      queueDetails(); // developer, publisher, release date… from the store, in the background
    } else if (action === "create") {
      const work = await createFromSteam(appId);
      queueDetails();
      return NextResponse.json({ ok: true, slug: work.slug });
    } else if (action === "ignore" || action === "restore") {
      await prisma.steamGame.update({ where: { appId }, data: { status: action === "ignore" ? "ignored" : "pending" } });
    } else {
      return bad("Choose what to do");
    }
  } catch (err) {
    if (err instanceof SteamError) return bad(err.message);
    throw err;
  }
  return NextResponse.json({ ok: true });
});
