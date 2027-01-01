import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireEditor } from "@/lib/auth";
import { bad, handle, notFound, readBody, str } from "@/lib/api";
import { wishlistData } from "@/lib/mutations";

/** Add a wishlist entry for an existing work: { workId, editionId?, platformId?, storefrontId?, formatId?, priority?, maxPrice?, note? } */
export const POST = handle(async (req: NextRequest) => {
  const denied = await requireEditor();
  if (denied) return denied;
  const prisma = await db();
  const body = await readBody(req);
  const workId = str(body.workId, 50);
  if (!workId) return bad("Choose an item");
  if (!(await prisma.work.findUnique({ where: { id: workId } }))) return notFound();
  const data = await wishlistData(prisma, body, workId);
  const item = await prisma.wishlistItem.create({ data: { ...(data as object), workId } });
  return NextResponse.json(item, { status: 201 });
});
