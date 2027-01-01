import { NextRequest, NextResponse } from "next/server";
import { requireEditor } from "@/lib/auth";
import { bad, handle, oneOf, readBody } from "@/lib/api";
import { getInbox, resolveEntry } from "@/lib/inbox";

const BATCH = 20;

/**
 * Work through the Inbox in batches (so a big library doesn't time out):
 * { action: "accept", from? } matches everything with a suggestion to it;
 * { action: "create", from? } adds everything without one as new items.
 * "from" limits it to Steam or imports. Returns { done, remaining }; call again while remaining > 0.
 */
export const POST = handle(async (req: NextRequest) => {
  const denied = await requireEditor();
  if (denied) return denied;
  const body = await readBody(req);
  const action = oneOf(body.action, ["accept", "create"] as const);
  const from = oneOf(body.from, ["steam", "import"] as const);
  if (!action) return bad("Choose what to do");
  const inbox = (await getInbox()).filter((e) => !from || e.from === from);
  const todo = action === "accept" ? inbox.filter((e) => e.suggestion) : inbox.filter((e) => !e.suggestion);
  let done = 0;
  for (const e of todo.slice(0, BATCH)) {
    await resolveEntry(e, action);
    done++;
  }
  return NextResponse.json({ done, remaining: todo.length - done });
});
