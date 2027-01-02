import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireEditor } from "@/lib/auth";
import { handle, notFound } from "@/lib/api";
import { fillFromSteam } from "@/lib/steam-details";
import { LookupError } from "@/lib/lookup/types";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/**
 * Fill in this item's missing details from the Steam store, for each of its Steam copies.
 * Only empty fields are filled. Returns { filled: ["developer", "release date", …] }.
 */
export const POST = handle(async (_req: NextRequest, { params }: Ctx) => {
  const denied = await requireEditor();
  if (denied) return denied;
  const prisma = await db();
  const { id } = await params;
  const work = await prisma.work.findUnique({ where: { id }, select: { editions: { select: { copies: { where: { externalSource: "steam" }, select: { id: true } } } } } });
  if (!work) return notFound();
  if (!work.editions.some((e) => e.copies.length)) return NextResponse.json({ error: "This item has no Steam copy to look up" }, { status: 400 });
  try {
    return NextResponse.json({ filled: await fillFromSteam(prisma, id) });
  } catch (err) {
    if (!(err instanceof LookupError)) console.error("Filling in from Steam failed:", err);
    return NextResponse.json({ error: err instanceof LookupError ? err.message : "Couldn't get the details from Steam" }, { status: 502 });
  }
});
