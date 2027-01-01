import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireEditor } from "@/lib/auth";
import { bad, handle, notFound, readBody } from "@/lib/api";
import { getCategory } from "@/lib/categories";
import { copyData, fulfilWishes } from "@/lib/mutations";

/** Add a copy you own to an edition. Ticks off matching wishlist entries unless { fulfilWishlist: false }. */
export const POST = handle(async (req: NextRequest, { params }: { params: Promise<{ id: string }> }) => {
  const denied = await requireEditor();
  if (denied) return denied;
  const prisma = await db();
  const { id } = await params;
  const edition = await prisma.edition.findUnique({ where: { id }, include: { work: true } });
  if (!edition) return notFound();
  const cat = await getCategory(edition.work.categoryId);
  if (!cat) return bad("Unknown category");
  const body = await readBody(req);
  const data = await copyData(prisma, body, cat);
  const copy = await prisma.copy.create({ data: { ...(data as object), editionId: id } });
  const fulfilled = body.fulfilWishlist === false ? 0 : await fulfilWishes(prisma, edition.workId, copy);
  return NextResponse.json({ ...copy, fulfilled }, { status: 201 });
});
