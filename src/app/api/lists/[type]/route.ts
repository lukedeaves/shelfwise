import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireEditor } from "@/lib/auth";
import { bad, handle, readBody, str } from "@/lib/api";
import { isListType, listTable } from "@/lib/list-tables";

/** Add a platform, storefront, format or location: { name, categories?: [categoryId], physical? } */
export const POST = handle(async (req: NextRequest, { params }: { params: Promise<{ type: string }> }) => {
  const denied = await requireEditor();
  if (denied) return denied;
  const { type } = await params;
  if (!isListType(type)) return bad("Unknown list", 404);
  const prisma = await db();
  const body = await readBody(req);
  const name = str(body.name, 100);
  if (!name) return bad("Give it a name");
  const table = listTable(prisma, type);
  const last = await table.aggregate({ _max: { position: true } });
  const data: Record<string, unknown> = { name, position: (last._max.position ?? 0) + 1 };
  if (type !== "locations") {
    const cats = Array.isArray(body.categories) ? body.categories.filter((x): x is string => typeof x === "string") : [];
    data.categories = JSON.stringify(cats);
  }
  if (type === "formats") data.physical = body.physical !== false;
  const created = await table.create({ data });
  return NextResponse.json(created, { status: 201 });
});
