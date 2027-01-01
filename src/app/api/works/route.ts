import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireEditor } from "@/lib/auth";
import { bad, date, handle, readBody, str, int, oneOf, InputError } from "@/lib/api";
import { getCategory } from "@/lib/categories";
import { copyData, editionData, fulfilWishes, uniqueSlug, wishlistData, workData } from "@/lib/mutations";
import { PLACES, RELATION_TYPES } from "@/lib/kinds";

/**
 * Add something to Shelfwise:
 * { categoryId, title, …work fields, edition?: {…}, copy?: {…} | null, wishlist?: {…} | null,
 *   seriesId?, seriesLabel?, relation?: { type, toId },
 *   seen?: { date?, place?, completed? } } (seen: watched/read/played it without owning it, logged straight away)
 */
export const POST = handle(async (req: NextRequest) => {
  const denied = await requireEditor();
  if (denied) return denied;
  const prisma = await db();
  const body = await readBody(req);

  const cat = await getCategory(String(body.categoryId ?? ""));
  if (!cat || cat.archived) return bad("Choose a category");
  const data = workData(body, cat);
  if (!data.title) return bad("A title is needed");
  const slug = await uniqueSlug(prisma, String(data.title), (data.year as number | null) ?? null);

  const editionBody = (body.edition && typeof body.edition === "object" ? body.edition : {}) as Record<string, unknown>;
  const edData = editionData(cat.hasEditions ? editionBody : {}, cat);
  const copyBody = body.copy && typeof body.copy === "object" ? (body.copy as Record<string, unknown>) : null;
  const cpData = copyBody ? await copyData(prisma, copyBody, cat) : null;
  const wishBody = body.wishlist && typeof body.wishlist === "object" ? (body.wishlist as Record<string, unknown>) : null;
  const seriesId = str(body.seriesId, 50);
  const relation = body.relation && typeof body.relation === "object" ? (body.relation as Record<string, unknown>) : null;
  const relType = relation ? oneOf(relation.type, RELATION_TYPES.map((r) => r.value)) : null;
  const relTo = relation ? str(relation.toId, 50) : null;
  if (relation && (!relType || !relTo)) throw new InputError("Choose how it's related");
  // "I've watched it": checked now, so a bad date or place saves nothing
  const seenBody = body.seen && typeof body.seen === "object" ? (body.seen as Record<string, unknown>) : null;
  const seenLog = seenBody && cat.hasActivity ? { date: date(seenBody.date) ?? new Date(), place: oneOf(seenBody.place, PLACES.map((p) => p.value)), completed: seenBody.completed === true } : null;

  const work = await prisma.work.create({
    data: {
      ...(data as { title: string; sortTitle: string }),
      categoryId: cat.id,
      slug,
      editions: {
        create: {
          ...(edData as object),
          name: cat.hasEditions ? ((edData.name as string | null) ?? "Standard") : "Standard",
          isDefault: !cat.hasEditions || !edData.name || edData.name === "Standard",
        },
      },
    },
    include: { editions: true },
  });
  const edition = work.editions[0];

  if (cpData) {
    await prisma.copy.create({ data: { ...(cpData as object), editionId: edition.id } });
  }
  if (wishBody) {
    const wd = await wishlistData(prisma, { ...wishBody, editionId: wishBody.editionId === "new" ? edition.id : wishBody.editionId }, work.id);
    await prisma.wishlistItem.create({ data: { ...(wd as object), workId: work.id } });
  }
  if (seriesId) {
    const series = await prisma.series.findUnique({ where: { id: seriesId }, include: { entries: { select: { position: true } } } });
    if (series) {
      const position = int(body.seriesPosition, { min: 0 }) ?? Math.max(-1, ...series.entries.map((e) => e.position)) + 1;
      // Make room when inserting into a gap
      await prisma.seriesEntry.updateMany({ where: { seriesId, position: { gte: position } }, data: { position: { increment: 1 } } });
      await prisma.seriesEntry.create({ data: { seriesId, workId: work.id, position, label: str(body.seriesLabel, 100) } });
    }
  }
  if (relType && relTo && (await prisma.work.findUnique({ where: { id: relTo } }))) {
    await prisma.workRelation.create({ data: { fromId: work.id, toId: relTo, type: relType } });
  }
  if (seenLog) {
    await prisma.activity.create({ data: { workId: work.id, ...seenLog } });
    if (cat.hasStatus && !(data as { status?: string | null }).status) {
      await prisma.work.update({ where: { id: work.id }, data: { status: seenLog.completed ? "finished" : "playing" } });
    }
  }
  if (cpData && body.fulfilWishlist !== false) {
    await fulfilWishes(prisma, work.id, { editionId: edition.id, ...(cpData as object) });
  }

  return NextResponse.json({ id: work.id, slug: work.slug }, { status: 201 });
});
