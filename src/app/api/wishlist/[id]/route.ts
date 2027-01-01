import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireEditor } from "@/lib/auth";
import { handle, notFound, readBody } from "@/lib/api";
import { wishlistData } from "@/lib/mutations";

type Ctx = { params: Promise<{ id: string }> };

export const PATCH = handle(async (req: NextRequest, { params }: Ctx) => {
  const denied = await requireEditor();
  if (denied) return denied;
  const prisma = await db();
  const { id } = await params;
  const existing = await prisma.wishlistItem.findUnique({ where: { id } });
  if (!existing) return notFound();
  const data = await wishlistData(prisma, await readBody(req), existing.workId);
  const item = await prisma.wishlistItem.update({ where: { id }, data });
  return NextResponse.json(item);
});

export const DELETE = handle(async (_req: NextRequest, { params }: Ctx) => {
  const denied = await requireEditor();
  if (denied) return denied;
  const prisma = await db();
  const { id } = await params;
  await prisma.wishlistItem.delete({ where: { id } });
  return NextResponse.json({ ok: true });
});
