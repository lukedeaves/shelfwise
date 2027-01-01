import { NextResponse } from "next/server";
import { db } from "@/lib/db";

/** All series, for pickers. */
export async function GET() {
  const prisma = await db();
  const rows = await prisma.series.findMany({ include: { _count: { select: { entries: true } } }, orderBy: { name: "asc" } });
  return NextResponse.json({ series: rows.map((s) => ({ id: s.id, name: s.name, slug: s.slug, count: s._count.entries })) });
}
