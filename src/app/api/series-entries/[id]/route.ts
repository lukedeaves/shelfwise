import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireEditor } from "@/lib/auth";
import { handle, readBody, str } from "@/lib/api";

type Ctx = { params: Promise<{ id: string }> };

/** { label } */
export const PATCH = handle(async (req: NextRequest, { params }: Ctx) => {
  const denied = await requireEditor();
  if (denied) return denied;
  const prisma = await db();
  const { id } = await params;
  const entry = await prisma.seriesEntry.update({ where: { id }, data: { label: str((await readBody(req)).label, 100) } });
  return NextResponse.json(entry);
});

/** Take an item out of a series (the item itself stays). */
export const DELETE = handle(async (_req: NextRequest, { params }: Ctx) => {
  const denied = await requireEditor();
  if (denied) return denied;
  const prisma = await db();
  const { id } = await params;
  await prisma.seriesEntry.delete({ where: { id } });
  return NextResponse.json({ ok: true });
});
