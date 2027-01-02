import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireEditor } from "@/lib/auth";
import { bad, handle, readBody } from "@/lib/api";
import { categoryData } from "@/lib/category-input";
import { slugify } from "@/lib/utils";
import { getCategories } from "@/lib/categories";

/** All categories with their fields (archived ones included, flagged). */
export async function GET() {
  return NextResponse.json({ categories: await getCategories({ includeArchived: true }) });
}

/** Make your own category. */
export const POST = handle(async (req: NextRequest) => {
  const denied = await requireEditor();
  if (denied) return denied;
  const prisma = await db();
  const body = await readBody(req);
  const data = categoryData({ icon: "Package", color: "slate", coverShape: "square", inEverything: false, ...body }, false);
  if (!data.name) return bad("Give the category a name");
  let slug = slugify(String(data.name));
  for (let n = 2; await prisma.category.findUnique({ where: { slug } }); n++) slug = `${slugify(String(data.name))}-${n}`;
  const last = await prisma.category.aggregate({ _max: { position: true } });
  const category = await prisma.category.create({
    data: {
      ...(data as { name: string; icon: string; color: string }),
      singular: (data.singular as string | undefined) ?? String(data.name),
      slug,
      position: (last._max.position ?? 0) + 1,
    },
  });
  return NextResponse.json(category, { status: 201 });
});
