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
  if ("barcode" in body) data.barcode = str(body.barcode, 40)?.replace(/[\s-]/g, "") ?? null;
  if ("isbn" in body) data.isbn = str(body.isbn, 20)?.replace(/[\s-]/g, "") ?? null;
  if ("catalogueNumber" in body) data.catalogueNumber = str(body.catalogueNumber, 100);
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
