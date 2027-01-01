import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireEditor } from "@/lib/auth";
import { date, handle, readBody } from "@/lib/api";

type Ctx = { params: Promise<{ id: string }> };

/** Mark returned: { returnedOn? } (today if omitted), or { returnedOn: null } to undo. */
export const PATCH = handle(async (req: NextRequest, { params }: Ctx) => {
  const denied = await requireEditor();
  if (denied) return denied;
  const prisma = await db();
  const { id } = await params;
  const body = await readBody(req);
  const returnedOn = "returnedOn" in body && body.returnedOn === null ? null : (date(body.returnedOn) ?? new Date());
  const loan = await prisma.loan.update({ where: { id }, data: { returnedOn } });
  return NextResponse.json(loan);
});

export const DELETE = handle(async (_req: NextRequest, { params }: Ctx) => {
  const denied = await requireEditor();
  if (denied) return denied;
  const prisma = await db();
  const { id } = await params;
  await prisma.loan.delete({ where: { id } });
  return NextResponse.json({ ok: true });
});
