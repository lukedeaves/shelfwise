import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireEditor } from "@/lib/auth";
import { bad, handle, readBody } from "@/lib/api";

/** { order: [categoryId, …] } */
export const PUT = handle(async (req: NextRequest) => {
  const denied = await requireEditor();
  if (denied) return denied;
  const prisma = await db();
  const order = (await readBody(req)).order;
  if (!Array.isArray(order) || !order.every((x) => typeof x === "string")) return bad("Send the new order");
  const existing = new Set((await prisma.category.findMany({ select: { id: true } })).map((c) => c.id));
  const ids = (order as string[]).filter((id) => existing.has(id));
  await prisma.$transaction(ids.map((id, position) => prisma.category.update({ where: { id }, data: { position } })));
  return NextResponse.json({ ok: true });
});
