import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireEditor } from "@/lib/auth";
import { bad, handle, notFound, oneOf, readBody, str } from "@/lib/api";
import { ADD_ON_KINDS } from "@/lib/kinds";

type Ctx = { params: Promise<{ id: string }> };

/**
 * Add add-ons to an item:
 *  { name, kind?, owned?, notes? } for one typed in, or
 *  { steam: [{ appId, name, kind }] } for ones ticked from the Steam store's list (owned).
 * Steam ones already on the item are left as they are, apart from being marked owned.
 */
export const POST = handle(async (req: NextRequest, { params }: Ctx) => {
  const denied = await requireEditor();
  if (denied) return denied;
  const prisma = await db();
  const { id } = await params;
  if (!(await prisma.work.findUnique({ where: { id }, select: { id: true } }))) return notFound();
  const body = await readBody(req);
  const kinds = ADD_ON_KINDS.map((k) => k.value);

  if (Array.isArray(body.steam)) {
    type Row = { appId: number; name: string; kind: string };
    const rows: Row[] = (body.steam as Record<string, unknown>[])
      .slice(0, 500)
      .map((r) => ({ appId: Number(r?.appId), name: str(r?.name, 300) ?? "", kind: oneOf(r?.kind, kinds) ?? "dlc" }))
      .filter((r) => Number.isInteger(r.appId) && r.appId > 0 && r.name);
    if (!rows.length) return bad("Tick at least one");
    await prisma.$transaction(
      rows.map((r) =>
        prisma.addOn.upsert({
          where: { workId_steamAppId: { workId: id, steamAppId: r.appId } },
          update: { owned: true },
          create: { workId: id, steamAppId: r.appId, name: r.name, kind: r.kind, owned: true },
        }),
      ),
    );
    return NextResponse.json({ added: rows.length });
  }

  const name = str(body.name, 300);
  if (!name) return bad("Give it a name");
  const addOn = await prisma.addOn.create({
    data: { workId: id, name, kind: oneOf(body.kind, kinds) ?? "dlc", owned: body.owned !== false, notes: str(body.notes, 2000) },
  });
  return NextResponse.json(addOn);
});
