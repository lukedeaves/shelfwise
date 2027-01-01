import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireEditor } from "@/lib/auth";
import { bad, handle, notFound, oneOf, readBody, str } from "@/lib/api";
import { RELATION_TYPES } from "@/lib/kinds";

type Ctx = { params: Promise<{ id: string }> };

/**
 * Link two works: { type, toId } means "this work is <type> of toId",
 * or { type, fromId } means "fromId is <type> of this work".
 */
export const POST = handle(async (req: NextRequest, { params }: Ctx) => {
  const denied = await requireEditor();
  if (denied) return denied;
  const prisma = await db();
  const { id } = await params;
  const body = await readBody(req);
  const type = oneOf(body.type, RELATION_TYPES.map((r) => r.value));
  const toId = str(body.toId, 50);
  const fromId = str(body.fromId, 50);
  if (!type || (!toId && !fromId)) return bad("Choose the related item and how it's related");
  const from = fromId ?? id;
  const to = toId ?? id;
  if (from === to) return bad("An item can't be related to itself");
  const found = await prisma.work.count({ where: { id: { in: [from, to] } } });
  if (found !== 2) return notFound("That item doesn't exist");
  const relation = await prisma.workRelation.upsert({
    where: { fromId_toId_type: { fromId: from, toId: to, type } },
    update: {},
    create: { fromId: from, toId: to, type },
  });
  return NextResponse.json(relation, { status: 201 });
});

/** { relationId } */
export const DELETE = handle(async (req: NextRequest, { params }: Ctx) => {
  const denied = await requireEditor();
  if (denied) return denied;
  const prisma = await db();
  const { id } = await params;
  const relationId = str((await readBody(req)).relationId, 50);
  if (!relationId) return bad("Choose the link to remove");
  await prisma.workRelation.deleteMany({ where: { id: relationId, OR: [{ fromId: id }, { toId: id }] } });
  return NextResponse.json({ ok: true });
});
