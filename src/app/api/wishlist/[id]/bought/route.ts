import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireEditor } from "@/lib/auth";
import { bad, handle, notFound, readBody, str } from "@/lib/api";
import { getCategory } from "@/lib/categories";
import { copyData, defaultEdition } from "@/lib/mutations";

/**
 * "I bought it": turn a wishlist entry into an owned copy in one step.
 * Body is a copy ({ formatId, storefrontId, price, acquiredOn … }); anything the
 * wish already named (edition, platform, store, format) is used unless overridden.
 */
export const POST = handle(async (req: NextRequest, { params }: { params: Promise<{ id: string }> }) => {
  const denied = await requireEditor();
  if (denied) return denied;
  const prisma = await db();
  const { id } = await params;
  const wish = await prisma.wishlistItem.findUnique({ where: { id }, include: { work: true } });
  if (!wish) return notFound();
  if (wish.fulfilledAt) return bad("Already ticked off");
  const cat = await getCategory(wish.work.categoryId);
  if (!cat) return bad("Unknown category");
  const body = await readBody(req);
  const defaults: Record<string, unknown> = {
    platformId: wish.platformId,
    storefrontId: wish.storefrontId,
    formatId: wish.formatId,
    acquiredOn: new Date().toISOString(),
  };
  const data = await copyData(prisma, { ...defaults, ...body }, cat);
  let editionId = str(body.editionId, 50) ?? wish.editionId;
  if (editionId) {
    const ed = await prisma.edition.findUnique({ where: { id: editionId } });
    if (!ed || ed.workId !== wish.workId) return bad("That edition belongs to something else");
  } else {
    editionId = (await defaultEdition(prisma, wish.workId)).id;
  }
  const [copy] = await prisma.$transaction([
    prisma.copy.create({ data: { ...(data as object), editionId } }),
    prisma.wishlistItem.update({ where: { id }, data: { fulfilledAt: new Date() } }),
  ]);
  return NextResponse.json(copy, { status: 201 });
});
