import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireEditor } from "@/lib/auth";
import { bad, handle, oneOf, readBody, str } from "@/lib/api";
import { InboxError, createFromImport, matchImport } from "@/lib/inbox";

/** An imported title in the Inbox: { action: "match", workId } | { action: "create" } | { action: "ignore" } | { action: "restore" } */
export const POST = handle(async (req: NextRequest, { params }: { params: Promise<{ id: string }> }) => {
  const denied = await requireEditor();
  if (denied) return denied;
  const { id } = await params;
  const body = await readBody(req);
  const action = oneOf(body.action, ["match", "create", "ignore", "restore"] as const);
  const prisma = await db();
  try {
    if (action === "match") {
      const workId = str(body.workId, 50);
      if (!workId) return bad("Choose the item it matches");
      const { slug } = await matchImport(id, workId);
      return NextResponse.json({ ok: true, slug });
    }
    if (action === "create") {
      const { slug } = await createFromImport(id);
      return NextResponse.json({ ok: true, slug });
    }
    if (action === "ignore" || action === "restore") {
      const found = await prisma.inboxItem.findUnique({ where: { id } });
      if (!found || found.status === "done") return bad("It's no longer in the Inbox", 404);
      await prisma.inboxItem.update({ where: { id }, data: { status: action === "ignore" ? "ignored" : "pending" } });
      return NextResponse.json({ ok: true });
    }
    return bad("Choose what to do");
  } catch (err) {
    if (err instanceof InboxError) return bad(err.message);
    throw err;
  }
});

/** Remove it from the Inbox altogether (only from Ignored). */
export const DELETE = handle(async (_req: NextRequest, { params }: { params: Promise<{ id: string }> }) => {
  const denied = await requireEditor();
  if (denied) return denied;
  const { id } = await params;
  const prisma = await db();
  const { count } = await prisma.inboxItem.deleteMany({ where: { id, status: "ignored" } });
  if (!count) return bad("Only ignored entries can be removed", 404);
  return NextResponse.json({ ok: true });
});
