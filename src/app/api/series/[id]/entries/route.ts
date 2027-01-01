import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireEditor } from "@/lib/auth";
import { bad, handle, int, notFound, readBody, str } from "@/lib/api";

type Ctx = { params: Promise<{ id: string }> };

/** Add an existing work: { workId, label?, position? } (end of the series if no position). */
export const POST = handle(async (req: NextRequest, { params }: Ctx) => {
  const denied = await requireEditor();
  if (denied) return denied;
  const prisma = await db();
  const { id } = await params;
  const series = await prisma.series.findUnique({ where: { id }, include: { entries: true } });
  if (!series) return notFound();
  const body = await readBody(req);
  const workId = str(body.workId, 50);
  if (!workId || !(await prisma.work.findUnique({ where: { id: workId } }))) return bad("Choose an item");
  if (series.entries.some((e) => e.workId === workId)) return bad("It's already in this series", 409);
  const position = int(body.position, { min: 0 }) ?? Math.max(-1, ...series.entries.map((e) => e.position)) + 1;
  await prisma.seriesEntry.updateMany({ where: { seriesId: id, position: { gte: position } }, data: { position: { increment: 1 } } });
  const entry = await prisma.seriesEntry.create({ data: { seriesId: id, workId, position, label: str(body.label, 100) } });
  return NextResponse.json(entry, { status: 201 });
});

/** Reorder: { order: [entryId, …] } — every entry of the series, in the new order. */
export const PUT = handle(async (req: NextRequest, { params }: Ctx) => {
  const denied = await requireEditor();
  if (denied) return denied;
  const prisma = await db();
  const { id } = await params;
  const body = await readBody(req);
  const order = Array.isArray(body.order) ? body.order.filter((x): x is string => typeof x === "string") : [];
  const entries = await prisma.seriesEntry.findMany({ where: { seriesId: id } });
  const ids = new Set(entries.map((e) => e.id));
  if (order.length !== entries.length || !order.every((x) => ids.has(x)) || new Set(order).size !== order.length) {
    return bad("The order must list every entry once");
  }
  await prisma.$transaction(order.map((entryId, position) => prisma.seriesEntry.update({ where: { id: entryId }, data: { position } })));
  return NextResponse.json({ ok: true });
});
