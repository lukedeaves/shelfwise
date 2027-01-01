import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireEditor } from "@/lib/auth";
import { bad, handle, int, readBody, str } from "@/lib/api";
import { isListType, listTable } from "@/lib/list-tables";

type Ctx = { params: Promise<{ type: string; id: string }> };

/** { name?, categories?, physical?, position? } */
export const PATCH = handle(async (req: NextRequest, { params }: Ctx) => {
  const denied = await requireEditor();
  if (denied) return denied;
  const { type, id } = await params;
  if (!isListType(type)) return bad("Unknown list", 404);
  const prisma = await db();
  const body = await readBody(req);
  const data: Record<string, unknown> = {};
  if ("name" in body) {
    const name = str(body.name, 100);
    if (!name) return bad("Give it a name");
    data.name = name;
  }
  if ("position" in body) data.position = int(body.position, { min: 0 }) ?? 0;
  if (type !== "locations" && "categories" in body) {
    const cats = Array.isArray(body.categories) ? body.categories.filter((x): x is string => typeof x === "string") : [];
    data.categories = JSON.stringify(cats);
  }
  if (type === "formats" && "physical" in body) data.physical = body.physical === true;
  const updated = await listTable(prisma, type).update({ where: { id }, data });
  return NextResponse.json(updated);
});

/** Copies that used it keep everything else; this detail just becomes blank. */
export const DELETE = handle(async (_req: NextRequest, { params }: Ctx) => {
  const denied = await requireEditor();
  if (denied) return denied;
  const { type, id } = await params;
  if (!isListType(type)) return bad("Unknown list", 404);
  const prisma = await db();
  await listTable(prisma, type).delete({ where: { id } });
  return NextResponse.json({ ok: true });
});
