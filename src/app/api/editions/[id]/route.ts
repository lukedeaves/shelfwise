import { releaseSteamGames } from "@/lib/steam";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireEditor } from "@/lib/auth";
import { bad, handle, notFound, readBody } from "@/lib/api";
import { getCategory } from "@/lib/categories";
import { editionData } from "@/lib/mutations";

type Ctx = { params: Promise<{ id: string }> };

export const PATCH = handle(async (req: NextRequest, { params }: Ctx) => {
  const denied = await requireEditor();
  if (denied) return denied;
  const prisma = await db();
  const { id } = await params;
  const existing = await prisma.edition.findUnique({ where: { id }, include: { work: true } });
  if (!existing) return notFound();
  const cat = await getCategory(existing.work.categoryId);
  if (!cat) return bad("Unknown category");
  const body = await readBody(req);
  const data = editionData(body, cat, existing);
  // Naming the hidden standard edition makes it a real one
  if (typeof data.name === "string" && data.name !== "Standard") data.isDefault = false;
  const edition = await prisma.edition.update({ where: { id }, data });
  return NextResponse.json(edition);
});

/** Delete an edition and its copies. The last edition of a work can't be deleted. */
export const DELETE = handle(async (_req: NextRequest, { params }: Ctx) => {
  const denied = await requireEditor();
  if (denied) return denied;
  const prisma = await db();
  const { id } = await params;
  const edition = await prisma.edition.findUnique({ where: { id } });
  if (!edition) return notFound();
  const count = await prisma.edition.count({ where: { workId: edition.workId } });
  if (count <= 1) return bad("Every item keeps at least one edition. Delete the item instead.");
  await releaseSteamGames(prisma, { editionId: id });
  await prisma.edition.delete({ where: { id } });
  return NextResponse.json({ ok: true });
});
