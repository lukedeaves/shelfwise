import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireEditor } from "@/lib/auth";
import { bad, handle, notFound, readBody } from "@/lib/api";
import { categoryData } from "@/lib/category-input";

type Ctx = { params: Promise<{ id: string }> };

export const PATCH = handle(async (req: NextRequest, { params }: Ctx) => {
  const denied = await requireEditor();
  if (denied) return denied;
  const prisma = await db();
  const { id } = await params;
  const existing = await prisma.category.findUnique({ where: { id } });
  if (!existing) return notFound();
  const data = categoryData(await readBody(req), Boolean(existing.key));
  const category = await prisma.category.update({ where: { id }, data });
  return NextResponse.json(category);
});

/** Only an empty category you made can be deleted. Otherwise archive it. */
export const DELETE = handle(async (_req: NextRequest, { params }: Ctx) => {
  const denied = await requireEditor();
  if (denied) return denied;
  const prisma = await db();
  const { id } = await params;
  const cat = await prisma.category.findUnique({ where: { id }, include: { _count: { select: { works: true } } } });
  if (!cat) return notFound();
  if (cat.key) return bad("Built-in categories can be archived but not deleted");
  if (cat._count.works > 0) return bad(`It still has ${cat._count.works} item${cat._count.works === 1 ? "" : "s"}. Archive it instead, or move or delete them first.`);
  await prisma.category.delete({ where: { id } });
  return NextResponse.json({ ok: true });
});
