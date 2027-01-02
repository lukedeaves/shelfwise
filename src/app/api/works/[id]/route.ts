import { releaseSteamGames } from "@/lib/steam";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { isEditor, requireEditor } from "@/lib/auth";
import { bad, handle, notFound, readBody } from "@/lib/api";
import { getCategory } from "@/lib/categories";
import { uniqueSlug, workData } from "@/lib/mutations";
import { getWorkDetail } from "@/lib/collection";

type Ctx = { params: Promise<{ id: string }> };

/** Everything about one work (by id or slug). Your private notes are only included for signed-in devices. */
export const GET = handle(async (_req: NextRequest, { params }: Ctx) => {
  const prisma = await db();
  const { id } = await params;
  const row = await prisma.work.findFirst({ where: { OR: [{ id }, { slug: id }] }, select: { slug: true } });
  const detail = row ? await getWorkDetail(row.slug, { includePrivate: await isEditor() }) : null;
  if (!detail) return notFound();
  return NextResponse.json(detail);
});

/** Change a work. Send only the fields that change. Moving it to another category keeps all stored values. */
export const PATCH = handle(async (req: NextRequest, { params }: Ctx) => {
  const denied = await requireEditor();
  if (denied) return denied;
  const prisma = await db();
  const { id } = await params;
  const existing = await prisma.work.findUnique({ where: { id } });
  if (!existing) return notFound();
  const body = await readBody(req);

  const categoryId = typeof body.categoryId === "string" && body.categoryId ? body.categoryId : existing.categoryId;
  const cat = await getCategory(categoryId);
  if (!cat) return bad("Unknown category");
  const data = workData(body, cat, existing);
  if (categoryId !== existing.categoryId) {
    data.categoryId = categoryId;
    if (!cat.hasStatus) data.status = null;
  }
  // Keep the address stable unless the title or year changes
  const title = (data.title as string | undefined) ?? existing.title;
  const year = "year" in data ? (data.year as number | null) : existing.year;
  if (title !== existing.title || year !== existing.year) data.slug = await uniqueSlug(prisma, title, year, id);

  const work = await prisma.work.update({ where: { id }, data });
  return NextResponse.json({ id: work.id, slug: work.slug });
});

/** Delete a work with its editions, copies, activity and wishlist entries. */
export const DELETE = handle(async (_req: NextRequest, { params }: Ctx) => {
  const denied = await requireEditor();
  if (denied) return denied;
  const prisma = await db();
  const { id } = await params;
  await releaseSteamGames(prisma, { edition: { workId: id } });
  await prisma.work.delete({ where: { id } });
  return NextResponse.json({ ok: true });
});
