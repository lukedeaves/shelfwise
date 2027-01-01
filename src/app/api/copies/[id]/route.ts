import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireEditor } from "@/lib/auth";
import { bad, handle, notFound, readBody, str } from "@/lib/api";
import { getCategory } from "@/lib/categories";
import { copyData } from "@/lib/mutations";

type Ctx = { params: Promise<{ id: string }> };

/** Change a copy. { editionId } moves it to another edition of the same work. */
export const PATCH = handle(async (req: NextRequest, { params }: Ctx) => {
  const denied = await requireEditor();
  if (denied) return denied;
  const prisma = await db();
  const { id } = await params;
  const existing = await prisma.copy.findUnique({ where: { id }, include: { edition: { include: { work: true } } } });
  if (!existing) return notFound();
  const cat = await getCategory(existing.edition.work.categoryId);
  if (!cat) return bad("Unknown category");
  const body = await readBody(req);
  const data = await copyData(prisma, body, cat, existing);
  const editionId = str(body.editionId, 50);
  if (editionId && editionId !== existing.editionId) {
    const target = await prisma.edition.findUnique({ where: { id: editionId } });
    if (!target || target.workId !== existing.edition.workId) return bad("That edition belongs to something else");
    data.editionId = editionId;
  }
  const copy = await prisma.copy.update({ where: { id }, data });
  return NextResponse.json(copy);
});

export const DELETE = handle(async (_req: NextRequest, { params }: Ctx) => {
  const denied = await requireEditor();
  if (denied) return denied;
  const prisma = await db();
  const { id } = await params;
  const copy = await prisma.copy.findUnique({ where: { id } });
  if (!copy) return notFound();
  await prisma.copy.delete({ where: { id } });
  // A Steam copy that is deleted goes back to the review inbox
  if (copy.externalSource === "steam") {
    await prisma.steamGame.updateMany({ where: { copyId: id }, data: { status: "pending", copyId: null } });
  }
  return NextResponse.json({ ok: true });
});
