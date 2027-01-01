import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireEditor } from "@/lib/auth";
import { bad, handle, notFound, readBody } from "@/lib/api";
import { getCategory } from "@/lib/categories";
import { editionData } from "@/lib/mutations";

/** Add an edition to a work: { name, releaseDate, barcode, isbn, catalogueNumber, attributes } */
export const POST = handle(async (req: NextRequest, { params }: { params: Promise<{ id: string }> }) => {
  const denied = await requireEditor();
  if (denied) return denied;
  const prisma = await db();
  const { id } = await params;
  const work = await prisma.work.findUnique({ where: { id } });
  if (!work) return notFound();
  const cat = await getCategory(work.categoryId);
  if (!cat) return bad("Unknown category");
  const body = await readBody(req);
  const data = editionData(body, cat);
  if (!data.name) return bad("Give the edition a name");
  const edition = await prisma.edition.create({ data: { ...(data as { name: string }), workId: id, isDefault: false } });
  return NextResponse.json(edition, { status: 201 });
});
