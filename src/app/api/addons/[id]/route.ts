import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireEditor } from "@/lib/auth";
import { bad, handle, oneOf, readBody, str } from "@/lib/api";
import { ADD_ON_KINDS } from "@/lib/kinds";

type Ctx = { params: Promise<{ id: string }> };

/** Change an add-on: { name?, kind?, owned?, notes? } */
export const PATCH = handle(async (req: NextRequest, { params }: Ctx) => {
  const denied = await requireEditor();
  if (denied) return denied;
  const { id } = await params;
  const body = await readBody(req);
  const data: Record<string, unknown> = {};
  if ("name" in body) {
    const name = str(body.name, 300);
    if (!name) return bad("Give it a name");
    data.name = name;
  }
  if ("kind" in body) data.kind = oneOf(body.kind, ADD_ON_KINDS.map((k) => k.value)) ?? "dlc";
  if ("owned" in body) data.owned = body.owned === true;
  if ("notes" in body) data.notes = str(body.notes, 2000);
  return NextResponse.json(await (await db()).addOn.update({ where: { id }, data }));
});

export const DELETE = handle(async (_req: NextRequest, { params }: Ctx) => {
  const denied = await requireEditor();
  if (denied) return denied;
  const { id } = await params;
  await (await db()).addOn.delete({ where: { id } });
  return NextResponse.json({ ok: true });
});
