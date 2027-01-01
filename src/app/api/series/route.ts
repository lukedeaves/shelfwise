import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireEditor } from "@/lib/auth";
import { bad, handle, readBody, str } from "@/lib/api";
import { uniqueSeriesSlug } from "@/lib/mutations";

/** Create a series: { name, description?, workIds?: string[] } */
export const POST = handle(async (req: NextRequest) => {
  const denied = await requireEditor();
  if (denied) return denied;
  const prisma = await db();
  const body = await readBody(req);
  const name = str(body.name, 200);
  if (!name) return bad("Give the series a name");
  const workIds = Array.isArray(body.workIds) ? body.workIds.filter((x): x is string => typeof x === "string").slice(0, 500) : [];
  const valid = workIds.length ? (await prisma.work.findMany({ where: { id: { in: workIds } }, select: { id: true } })).map((w) => w.id) : [];
  const series = await prisma.series.create({
    data: {
      name,
      slug: await uniqueSeriesSlug(prisma, name),
      description: str(body.description, 4000),
      entries: { create: workIds.filter((id) => valid.includes(id)).map((workId, position) => ({ workId, position })) },
    },
  });
  return NextResponse.json(series, { status: 201 });
});
