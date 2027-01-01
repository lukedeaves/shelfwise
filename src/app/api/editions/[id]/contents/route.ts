import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireEditor } from "@/lib/auth";
import { bad, handle, notFound, readBody, str } from "@/lib/api";

type Ctx = { params: Promise<{ id: string }> };

/** Record that an edition includes another work: { workId } (e.g. Gold Edition includes an expansion). */
export const POST = handle(async (req: NextRequest, { params }: Ctx) => {
  const denied = await requireEditor();
  if (denied) return denied;
  const prisma = await db();
  const { id } = await params;
  const edition = await prisma.edition.findUnique({ where: { id } });
  if (!edition) return notFound();
  const workId = str((await readBody(req)).workId, 50);
  if (!workId) return bad("Choose what it includes");
  if (workId === edition.workId) return bad("An edition always includes its own item");
  if (!(await prisma.work.findUnique({ where: { id: workId } }))) return notFound("That item doesn't exist");
  const content = await prisma.editionContent.upsert({
    where: { editionId_workId: { editionId: id, workId } },
    update: {},
    create: { editionId: id, workId },
  });
  return NextResponse.json(content, { status: 201 });
});

/** { workId } */
export const DELETE = handle(async (req: NextRequest, { params }: Ctx) => {
  const denied = await requireEditor();
  if (denied) return denied;
  const prisma = await db();
  const { id } = await params;
  const workId = str((await readBody(req)).workId, 50);
  if (!workId) return bad("Choose what to remove");
  await prisma.editionContent.deleteMany({ where: { editionId: id, workId } });
  return NextResponse.json({ ok: true });
});
