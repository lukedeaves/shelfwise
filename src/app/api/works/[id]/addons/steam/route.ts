import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireEditor } from "@/lib/auth";
import { handle, notFound } from "@/lib/api";
import { steamDlcFor } from "@/lib/steam-dlc";
import { LookupError } from "@/lib/lookup/types";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/** The DLC Steam's store lists for this item's Steam copies, each marked if it's already added. */
export const GET = handle(async (_req: NextRequest, { params }: Ctx) => {
  const denied = await requireEditor();
  if (denied) return denied;
  const prisma = await db();
  const { id } = await params;
  const work = await prisma.work.findUnique({
    where: { id },
    select: { addOns: { select: { steamAppId: true, owned: true } }, editions: { select: { copies: { where: { externalSource: "steam" }, select: { externalId: true } } } } },
  });
  if (!work) return notFound();
  const appIds = work.editions.flatMap((e) => e.copies.map((c) => Number(c.externalId))).filter((n) => Number.isInteger(n) && n > 0);
  if (!appIds.length) return NextResponse.json({ error: "This item has no Steam copy to look up" }, { status: 400 });
  try {
    const have = new Map(work.addOns.filter((a) => a.steamAppId !== null).map((a) => [a.steamAppId, a.owned]));
    const dlc = await steamDlcFor(appIds);
    return NextResponse.json({ dlc: dlc.map((d) => ({ ...d, added: have.has(d.appId), owned: have.get(d.appId) ?? false })) });
  } catch (err) {
    const message = err instanceof LookupError ? err.message : "Couldn't get the DLC list from Steam";
    if (!(err instanceof LookupError)) console.error("Steam DLC lookup failed:", err);
    return NextResponse.json({ error: message }, { status: 502 });
  }
});
