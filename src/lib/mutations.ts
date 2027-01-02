import type { PrismaClient } from "@/generated/prisma/client";
import { InputError, int, num, oneOf, str, date } from "@/lib/api";
import { mergeAttributes, parseAttributes, type Attributes } from "@/lib/fields";
import { CONDITIONS, COPY_STATES, PLAY_STATUSES } from "@/lib/kinds";
import type { CategoryInfo } from "@/lib/types";
import { slugify, sortTitleFor } from "@/lib/utils";

/** Shared write helpers used by several route handlers. */

export async function uniqueSlug(prisma: PrismaClient, title: string, year: number | null, exceptId?: string): Promise<string> {
  const base = slugify(year ? `${title} ${year}` : title);
  let slug = base;
  for (let n = 2; ; n++) {
    const clash = await prisma.work.findUnique({ where: { slug }, select: { id: true } });
    if (!clash || clash.id === exceptId) return slug;
    slug = `${base}-${n}`;
  }
}

export async function uniqueSeriesSlug(prisma: PrismaClient, name: string, exceptId?: string): Promise<string> {
  const base = slugify(name);
  let slug = base;
  for (let n = 2; ; n++) {
    const clash = await prisma.series.findUnique({ where: { slug }, select: { id: true } });
    if (!clash || clash.id === exceptId) return slug;
    slug = `${base}-${n}`;
  }
}

function photoPath(v: unknown): string | null {
  const s = str(v, 300);
  if (s === null) return null;
  if (!/^\/uploads\/[\w.-]+$/.test(s)) throw new InputError("Photos must be uploaded first");
  return s;
}

export function photoList(v: unknown): string[] {
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v)) throw new InputError("Photos must be a list");
  return v.map(photoPath).filter((p): p is string => p !== null).slice(0, 30);
}

/** Work fields from a request body. Only keys present in the body are returned (for PATCH). */
export function workData(body: Record<string, unknown>, cat: CategoryInfo, existing?: { attributes: string }) {
  const data: Record<string, unknown> = {};
  if ("title" in body) {
    const title = str(body.title, 300);
    if (!title) throw new InputError("A title is needed");
    data.title = title;
    data.sortTitle = sortTitleFor(title);
  }
  if ("year" in body) data.year = int(body.year, { min: 0, max: 3000 });
  if ("description" in body) data.description = str(body.description, 10000);
  if ("notes" in body) data.notes = str(body.notes, 20000);
  if ("cover" in body) data.cover = photoPath(body.cover);
  if ("rating" in body) data.rating = int(body.rating, { min: 1, max: 5 });
  if ("favourite" in body) data.favourite = body.favourite === true;
  if ("status" in body) {
    if (!cat.hasStatus && body.status) throw new InputError("This category doesn't track progress");
    data.status = oneOf(body.status, PLAY_STATUSES.map((s) => s.value));
  }
  if ("hoursOffset" in body) data.hoursOffset = num(body.hoursOffset, { min: 0, max: 100000 }) ?? 0;
  if ("achievementsDone" in body) data.achievementsDone = int(body.achievementsDone, { min: 0, max: 100000 });
  if ("achievementsTotal" in body) data.achievementsTotal = int(body.achievementsTotal, { min: 0, max: 100000 });
  if ("attributes" in body) {
    const merged = mergeAttributes(cat.fields, "work", existing ? parseAttributes(existing.attributes) : {}, body.attributes);
    if (merged.error) throw new InputError(merged.error);
    data.attributes = JSON.stringify(merged.attributes);
  } else if (!existing) {
    const merged = mergeAttributes(cat.fields, "work", {}, {});
    if (merged.error) throw new InputError(merged.error);
  }
  return data;
}

export function editionData(body: Record<string, unknown>, cat: CategoryInfo, existing?: { attributes: string }) {
  const data: Record<string, unknown> = {};
  if ("name" in body) data.name = str(body.name, 200) ?? "Standard";
  if ("releaseDate" in body) data.releaseDate = str(body.releaseDate, 40);
  if ("isbn" in body) data.isbn = str(body.isbn, 20)?.replace(/[\s-]/g, "") ?? null;
  if ("cover" in body) data.cover = photoPath(body.cover);
  if ("attributes" in body || !existing) {
    const merged = mergeAttributes(cat.fields, "edition", existing ? parseAttributes(existing.attributes) : {}, body.attributes ?? {});
    if (merged.error) throw new InputError(merged.error);
    data.attributes = JSON.stringify(merged.attributes);
  }
  return data;
}

async function checkListId(prisma: PrismaClient, table: "platform" | "storefront" | "format" | "location", v: unknown): Promise<string | null> {
  const id = str(v, 50);
  if (!id) return null;
  const found =
    table === "platform"
      ? await prisma.platform.findUnique({ where: { id } })
      : table === "storefront"
        ? await prisma.storefront.findUnique({ where: { id } })
        : table === "format"
          ? await prisma.format.findUnique({ where: { id } })
          : await prisma.location.findUnique({ where: { id } });
  if (!found) throw new InputError(`Unknown ${table}`);
  return id;
}

export async function copyData(prisma: PrismaClient, body: Record<string, unknown>, cat: CategoryInfo, existing?: { attributes: string }) {
  const data: Record<string, unknown> = {};
  if ("formatId" in body) data.formatId = await checkListId(prisma, "format", body.formatId);
  if ("platformId" in body) data.platformId = await checkListId(prisma, "platform", body.platformId);
  if ("storefrontId" in body) data.storefrontId = await checkListId(prisma, "storefront", body.storefrontId);
  if ("locationId" in body) data.locationId = await checkListId(prisma, "location", body.locationId);
  if ("condition" in body) data.condition = oneOf(body.condition, CONDITIONS.map((c) => c.value));
  if ("state" in body) data.state = oneOf(body.state, COPY_STATES.map((c) => c.value), "owned");
  if ("acquiredOn" in body) data.acquiredOn = date(body.acquiredOn);
  if ("price" in body) data.price = int(body.price, { min: 0, max: 100_000_000 });
  if ("source" in body) data.source = str(body.source, 200);
  if ("notes" in body) data.notes = str(body.notes, 10000);
  if ("photos" in body) data.photos = JSON.stringify(photoList(body.photos));
  if ("attributes" in body || !existing) {
    const merged = mergeAttributes(cat.fields, "copy", existing ? parseAttributes(existing.attributes) : {}, body.attributes ?? {});
    if (merged.error) throw new InputError(merged.error);
    data.attributes = JSON.stringify(merged.attributes);
  }
  return data;
}

export async function wishlistData(prisma: PrismaClient, body: Record<string, unknown>, workId: string) {
  const data: Record<string, unknown> = {};
  if ("editionId" in body) {
    const id = str(body.editionId, 50);
    if (id) {
      const ed = await prisma.edition.findUnique({ where: { id } });
      if (!ed || ed.workId !== workId) throw new InputError("That edition belongs to something else");
    }
    data.editionId = id;
  }
  if ("platformId" in body) data.platformId = await checkListId(prisma, "platform", body.platformId);
  if ("storefrontId" in body) data.storefrontId = await checkListId(prisma, "storefront", body.storefrontId);
  if ("formatId" in body) data.formatId = await checkListId(prisma, "format", body.formatId);
  if ("priority" in body) data.priority = int(body.priority, { min: 1, max: 3 }) ?? 2;
  if ("maxPrice" in body) data.maxPrice = int(body.maxPrice, { min: 0, max: 100_000_000 });
  if ("note" in body) data.note = str(body.note, 2000);
  return data;
}

/** The hidden "Standard" edition for categories without editions (created if missing). */
export async function defaultEdition(prisma: PrismaClient, workId: string) {
  const existing = await prisma.edition.findFirst({ where: { workId }, orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }] });
  if (existing) return existing;
  return prisma.edition.create({ data: { workId, name: "Standard", isDefault: true, attributes: "{}" } });
}

/**
 * Tick off open wishlist entries that a newly added copy satisfies: same work,
 * and the same edition / platform / storefront / format wherever the wish named one.
 */
export async function fulfilWishes(
  prisma: PrismaClient,
  workId: string,
  copy: { editionId: string; platformId?: string | null; storefrontId?: string | null; formatId?: string | null },
): Promise<number> {
  const open = await prisma.wishlistItem.findMany({ where: { workId, fulfilledAt: null } });
  const matches = open.filter(
    (w) =>
      (!w.editionId || w.editionId === copy.editionId) &&
      (!w.platformId || w.platformId === copy.platformId) &&
      (!w.storefrontId || w.storefrontId === copy.storefrontId) &&
      (!w.formatId || w.formatId === copy.formatId),
  );
  if (matches.length) {
    await prisma.wishlistItem.updateMany({ where: { id: { in: matches.map((m) => m.id) } }, data: { fulfilledAt: new Date() } });
  }
  return matches.length;
}

export type { Attributes };

/**
 * Merge one item into another: two entries that are really the same thing, such as
 * Borderlands GOTY and GOTY Enhanced imported from Steam separately. Everything moves
 * to `intoId`, then `fromId` is deleted:
 *  - its editions become editions of the other (its main one named after the difference
 *    in titles), each keeping its copies, so Steam play time stays with each copy;
 *    for categories without editions the copies join the main edition;
 *  - activity, wishlist entries, add-ons, series places, links and "included in" entries;
 *  - details the other item hasn't got (cover, description, rating, progress, custom
 *    fields); notes from both are kept. The year becomes the earlier of the two, and each
 *    item's year is kept as its main edition's release date if that had none.
 */
export async function mergeWorks(prisma: PrismaClient, fromId: string, intoId: string, editionName: (fromTitle: string, intoTitle: string) => string) {
  if (fromId === intoId) throw new InputError("Choose a different item to merge into");
  const [from, into] = await Promise.all([
    prisma.work.findUnique({ where: { id: fromId }, include: { editions: true, category: true } }),
    prisma.work.findUnique({ where: { id: intoId }, include: { editions: true } }),
  ]);
  if (!from || !into) throw new InputError("That item no longer exists");
  if (from.categoryId !== into.categoryId) throw new InputError("Both items need to be in the same category");

  return prisma.$transaction(async (tx) => {
    // Editions and copies
    if (from.category.hasEditions) {
      // Each item's year goes on its main edition as its release date (if that has none),
      // so both releases keep their own date: GOTY 2009 beside GOTY Enhanced 2019
      const intoMain = into.editions.find((e) => e.isDefault);
      if (intoMain && !intoMain.releaseDate && into.year) await tx.edition.update({ where: { id: intoMain.id }, data: { releaseDate: String(into.year) } });
      const taken = new Set(into.editions.map((e) => e.name.toLowerCase()));
      for (const e of from.editions) {
        let name = e.isDefault || e.name === "Standard" ? editionName(from.title, into.title) : e.name;
        for (let n = 2; taken.has(name.toLowerCase()); n++) name = `${name.replace(/ \(\d+\)$/, "")} (${n})`;
        taken.add(name.toLowerCase());
        const releaseDate = e.releaseDate || (e.isDefault && from.year ? String(from.year) : null);
        await tx.edition.update({ where: { id: e.id }, data: { workId: intoId, isDefault: false, name, releaseDate } });
      }
    } else {
      const main =
        into.editions.find((e) => e.isDefault) ?? into.editions[0] ?? (await tx.edition.create({ data: { workId: intoId, name: "Standard", isDefault: true, attributes: "{}" } }));
      for (const e of from.editions) {
        await tx.copy.updateMany({ where: { editionId: e.id }, data: { editionId: main.id } });
        for (const c of await tx.editionContent.findMany({ where: { editionId: e.id } })) {
          const dupe = c.workId === intoId || (await tx.editionContent.findUnique({ where: { editionId_workId: { editionId: main.id, workId: c.workId } } }));
          if (!dupe) await tx.editionContent.create({ data: { editionId: main.id, workId: c.workId } });
        }
        await tx.wishlistItem.updateMany({ where: { editionId: e.id }, data: { editionId: null } });
        await tx.edition.delete({ where: { id: e.id } });
      }
    }

    // An edition that listed the other item as included would now include its own item
    await tx.editionContent.deleteMany({ where: { workId: intoId, edition: { workId: intoId } } });

    // Everything else that points at the item
    await tx.activity.updateMany({ where: { workId: fromId }, data: { workId: intoId } });
    await tx.wishlistItem.updateMany({ where: { workId: fromId }, data: { workId: intoId } });
    // Add-ons both had become one: the same Steam DLC, or the same name and kind if typed in by hand
    const intoAddOns = await tx.addOn.findMany({ where: { workId: intoId } });
    for (const a of await tx.addOn.findMany({ where: { workId: fromId } })) {
      const dupe = intoAddOns.find((b) => (a.steamAppId !== null ? b.steamAppId === a.steamAppId : b.steamAppId === null && b.kind === a.kind && b.name.trim().toLowerCase() === a.name.trim().toLowerCase()));
      if (dupe) {
        await tx.addOn.update({ where: { id: dupe.id }, data: { owned: dupe.owned || a.owned, notes: dupe.notes || a.notes } });
        await tx.addOn.delete({ where: { id: a.id } });
      } else await tx.addOn.update({ where: { id: a.id }, data: { workId: intoId } });
    }
    for (const s of await tx.seriesEntry.findMany({ where: { workId: fromId } })) {
      const dupe = await tx.seriesEntry.findUnique({ where: { seriesId_workId: { seriesId: s.seriesId, workId: intoId } } });
      if (!dupe) await tx.seriesEntry.update({ where: { id: s.id }, data: { workId: intoId } });
    }
    for (const r of await tx.workRelation.findMany({ where: { OR: [{ fromId }, { toId: fromId }] } })) {
      const a = r.fromId === fromId ? intoId : r.fromId;
      const b = r.toId === fromId ? intoId : r.toId;
      if (a === b) continue;
      const dupe = await tx.workRelation.findUnique({ where: { fromId_toId_type: { fromId: a, toId: b, type: r.type } } });
      if (!dupe) await tx.workRelation.update({ where: { id: r.id }, data: { fromId: a, toId: b } });
    }
    for (const c of await tx.editionContent.findMany({ where: { workId: fromId }, include: { edition: true } })) {
      if (c.edition.workId === intoId) continue; // the other item would include itself
      const dupe = await tx.editionContent.findUnique({ where: { editionId_workId: { editionId: c.editionId, workId: intoId } } });
      if (!dupe) await tx.editionContent.update({ where: { id: c.id }, data: { workId: intoId } });
    }

    // Details the other item hasn't got
    const attributes = { ...parseAttributes(from.attributes), ...parseAttributes(into.attributes) };
    const notes = [into.notes, from.notes].filter((n) => n && n.trim()).filter((n, i, all) => all.indexOf(n) === i).join("\n\n") || null;
    await tx.work.update({
      where: { id: intoId },
      data: {
        // The earlier year: the original release, with each edition keeping its own date
        year: into.year && from.year ? Math.min(into.year, from.year) : (into.year ?? from.year),
        description: into.description ?? from.description,
        cover: into.cover ?? from.cover,
        rating: into.rating ?? from.rating,
        status: into.status ?? from.status,
        favourite: into.favourite || from.favourite,
        hoursOffset: into.hoursOffset + from.hoursOffset,
        achievementsDone: into.achievementsDone ?? from.achievementsDone,
        achievementsTotal: into.achievementsTotal ?? from.achievementsTotal,
        attributes: JSON.stringify(attributes),
        notes,
      },
    });
    await tx.work.delete({ where: { id: fromId } });
    return { id: into.id, slug: into.slug };
  });
}
