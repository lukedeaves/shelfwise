import { NextRequest, NextResponse } from "next/server";
import { requireEditor } from "@/lib/auth";
import { bad, handle, oneOf, readBody } from "@/lib/api";
import { getInbox, resolveEntry, steamPackagingIndex } from "@/lib/inbox";
import { queueDetails } from "@/lib/steam-details-job";

const BATCH = 20;

/**
 * Work through the Inbox in batches (so a big library doesn't time out):
 * { action: "accept", from?, skip? } matches everything with a suggestion to it;
 * { action: "create", from?, skip? } adds everything without one as new items
 * (Steam releases of the same game that differ only in packaging share one item).
 * "from" limits it to Steam or imports. An entry that fails is reported in
 * "failed" (by key) and left in the Inbox; pass the keys back in "skip" so the
 * next batch moves past them. Returns { done, failed, remaining }.
 */
export const POST = handle(async (req: NextRequest) => {
  const denied = await requireEditor();
  if (denied) return denied;
  const body = await readBody(req);
  const action = oneOf(body.action, ["accept", "create"] as const);
  const from = oneOf(body.from, ["steam", "import"] as const);
  if (!action) return bad("Choose what to do");
  const skip = new Set(Array.isArray(body.skip) ? body.skip.map(String).slice(0, 5000) : []);
  const inbox = (await getInbox("pending", from ?? undefined)).filter((e) => !skip.has(e.key));
  const todo = action === "accept" ? inbox.filter((e) => e.suggestion) : inbox.filter((e) => !e.suggestion);
  // Adding as new keeps releases of one game together (GOTY and GOTY Enhanced become two editions)
  const packaging = action === "create" && todo.some((e) => e.from === "steam") ? await steamPackagingIndex() : undefined;
  let done = 0;
  const failed: { key: string; title: string; error: string }[] = [];
  for (const e of todo.slice(0, BATCH)) {
    try {
      await resolveEntry(e, action, packaging);
      done++;
    } catch (err) {
      failed.push({ key: e.key, title: e.title, error: err instanceof Error ? err.message : "Couldn't be saved" });
    }
  }
  if (done) queueDetails(); // store details for the new Steam games, in the background
  return NextResponse.json({ done, failed, remaining: todo.length - done - failed.length });
});
