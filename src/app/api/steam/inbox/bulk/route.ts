import { NextRequest, NextResponse } from "next/server";
import { requireEditor } from "@/lib/auth";
import { bad, handle, oneOf, readBody } from "@/lib/api";
import { getInbox } from "@/lib/steam-inbox";
import { createFromSteam, matchSteamGame } from "@/lib/steam";

const BATCH = 20;

/**
 * Work through the inbox in batches (so a big library doesn't time out):
 * { action: "accept" } matches every game to its suggestion;
 * { action: "create" } adds every game without a suggestion as a new item.
 * Returns { done, remaining }; call again while remaining > 0.
 */
export const POST = handle(async (req: NextRequest) => {
  const denied = await requireEditor();
  if (denied) return denied;
  const action = oneOf((await readBody(req)).action, ["accept", "create"] as const);
  if (!action) return bad("Choose what to do");
  const inbox = await getInbox();
  const todo = action === "accept" ? inbox.filter((g) => g.suggestion) : inbox.filter((g) => !g.suggestion);
  let done = 0;
  for (const g of todo.slice(0, BATCH)) {
    if (action === "accept") await matchSteamGame(g.appId, g.suggestion!.workId, g.suggestion!.editionId);
    else await createFromSteam(g.appId);
    done++;
  }
  return NextResponse.json({ done, remaining: todo.length - done });
});
