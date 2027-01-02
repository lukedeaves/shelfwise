import { NextRequest, NextResponse } from "next/server";
import { requireEditor } from "@/lib/auth";
import { bad, handle, oneOf, readBody } from "@/lib/api";
import { getInbox, resolveEntry, setEntryStatus, steamPackagingIndex } from "@/lib/inbox";
import { queueDetails } from "@/lib/steam-details-job";

const BATCH = 20;

/**
 * Work through the Inbox in batches (so a big library doesn't time out):
 * { action: "accept" } matches entries with a suggestion to it;
 * { action: "create" } adds entries as new items (without `keys`, only those with no
 *   suggestion; Steam releases of one game that differ only in packaging share an item);
 * { action: "ignore" | "restore", keys } ignores chosen entries or puts them back.
 * `keys` limits it to the entries you ticked, `from` to Steam or imports. An entry that
 * fails is reported in "failed" (by key) and left in the Inbox; pass the keys back in
 * "skip" so the next batch moves past them. Returns { done, failed, remaining }.
 */
export const POST = handle(async (req: NextRequest) => {
  const denied = await requireEditor();
  if (denied) return denied;
  const body = await readBody(req);
  const action = oneOf(body.action, ["accept", "create", "ignore", "restore"] as const);
  const from = oneOf(body.from, ["steam", "import"] as const);
  if (!action) return bad("Choose what to do");
  const keys = Array.isArray(body.keys) ? new Set(body.keys.map(String).slice(0, 10000)) : null;
  if ((action === "ignore" || action === "restore") && !keys) return bad("Choose which entries");
  const skip = new Set(Array.isArray(body.skip) ? body.skip.map(String).slice(0, 10000) : []);
  const inbox = (await getInbox(action === "restore" ? "ignored" : "pending", from ?? undefined)).filter((e) => !skip.has(e.key) && (!keys || keys.has(e.key)));
  const todo = action === "accept" ? inbox.filter((e) => e.suggestion) : action === "create" && !keys ? inbox.filter((e) => !e.suggestion) : inbox;
  // Adding as new keeps releases of one game together (GOTY and GOTY Enhanced become two editions)
  const packaging = action === "create" && todo.some((e) => e.from === "steam") ? await steamPackagingIndex() : undefined;
  const quick = action === "ignore" || action === "restore";
  let done = 0;
  const failed: { key: string; title: string; error: string }[] = [];
  for (const e of todo.slice(0, quick ? BATCH * 25 : BATCH)) {
    try {
      if (quick) await setEntryStatus(e, action === "ignore" ? "ignored" : "pending");
      else await resolveEntry(e, action, packaging);
      done++;
    } catch (err) {
      failed.push({ key: e.key, title: e.title, error: err instanceof Error ? err.message : "Couldn't be saved" });
    }
  }
  if (done && !quick) queueDetails(); // store details for the new Steam games, in the background
  return NextResponse.json({ done, failed, remaining: todo.length - done - failed.length });
});
