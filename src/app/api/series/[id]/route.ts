import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireEditor } from "@/lib/auth";
import { bad, handle, notFound, readBody, str } from "@/lib/api";
import { uniqueSeriesSlug } from "@/lib/mutations";

type Ctx = { params: Promise<{ id: string }> };

export const PATCH = handle(async (req: NextRequest, { params }: Ctx) => {
  const denied = await requireEditor();
  if (denied) return denied;
  const prisma = await db();
  const { id } = await params;
  const existing = await prisma.series.findUnique({ where: { id } });
  if (!existing) return notFound();
  const body = await readBody(req);
  const data: Record<string, unknown> = {};
  if ("name" in body) {
    const name = str(body.name, 200);
    if (!name) return bad("Give the series a name");
    data.name = name;
    if (name !== existing.name) data.slug = await uniqueSeriesSlug(prisma, name, id);
  }
  if ("description" in body) data.description = str(body.description, 4000);
  const series = await prisma.series.update({ where: { id }, data });
  return NextResponse.json(series);
});

/** Deletes the series only; the items in it stay in Shelfwise. */
export const DELETE = handle(async (_req: NextRequest, { params }: Ctx) => {
  const denied = await requireEditor();
  if (denied) return denied;
  const prisma = await db();
  const { id } = await params;
  await prisma.series.delete({ where: { id } });
  return NextResponse.json({ ok: true });
});
