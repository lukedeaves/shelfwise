import type { PrismaClient } from "@/generated/prisma/client";
import { conditionFromCsv, csvColumns, csvDate, fieldFromCsv, parseCsv, statusFromCsv } from "@/lib/csv";
import { uniqueSlug } from "@/lib/mutations";
import { sortTitleFor } from "@/lib/utils";
import type { CategoryInfo } from "@/lib/types";

/**
 * Spreadsheet import, in two halves: reading and checking a CSV (parseImport),
 * and saving a group of rows as one item (applyImportRows). Imports wait in the
 * Inbox between the two, so each title can be matched, added or ignored.
 */

type ListName = "storefront" | "platform" | "format" | "location";

export type ImportRow = {
  row: number;
  work: Record<string, unknown>;
  edition: Record<string, unknown>;
  copy: Record<string, unknown> | null;
  want: boolean;
  lists: Partial<Record<ListName, string>>;
};

export type ImportSummary = { items: number; existing: number; editions: number; copies: number; wishes: number };

/** Read and check a CSV. Columns are matched by heading, in any order; unknown ones are reported and ignored. */
export function parseImport(cat: CategoryInfo, csv: string): { error: string } | { rows: ImportRow[]; total: number; errors: { row: number; message: string }[]; unknown: string[] } {
  const rows = parseCsv(csv);
  if (rows.length < 2) return { error: "The file has no rows under the headings" };
  const headers = rows[0].map((h) => h.trim().toLowerCase());
  const col = (name: string) => headers.indexOf(name.toLowerCase());
  if (col("title") < 0) return { error: "The file needs a “Title” column" };
  const cols = csvColumns(cat);
  const unknown = rows[0].filter((h) => h.trim() && !cols.headers.some((x) => x.toLowerCase() === h.trim().toLowerCase()));
  const errors: { row: number; message: string }[] = [];
  const get = (r: string[], name: string) => {
    const i = col(name);
    return i >= 0 ? (r[i] ?? "").trim() : "";
  };
  const parsed: ImportRow[] = [];
  rows.slice(1).forEach((r, idx) => {
    const rowNo = idx + 2;
    try {
      const title = get(r, "Title");
      if (!title) throw "Title is empty";
      const yearText = get(r, "Year");
      const year = yearText ? Number(yearText) : null;
      if (yearText && (!Number.isInteger(year) || year! < 0 || year! > 3000)) throw "Year should be a whole number like 2004";
      const ratingText = get(r, "Rating");
      const rating = ratingText ? Number(ratingText) : null;
      if (ratingText && (!Number.isInteger(rating) || rating! < 1 || rating! > 5)) throw "Rating should be 1 to 5";
      const attrs: Record<string, unknown> = {};
      for (const f of cols.work) {
        const v = fieldFromCsv(f, get(r, f.label));
        if (v !== undefined) attrs[f.key] = v;
        else if (f.required) throw `${f.label} is required`;
      }
      const eAttrs: Record<string, unknown> = {};
      for (const f of cols.edition) {
        const v = fieldFromCsv(f, get(r, f.label));
        if (v !== undefined) eAttrs[f.key] = v;
      }
      const cAttrs: Record<string, unknown> = {};
      for (const f of cols.copy) {
        const v = fieldFromCsv(f, get(r, f.label));
        if (v !== undefined) cAttrs[f.key] = v;
      }
      const owned = get(r, "Owned").toLowerCase();
      const lists = { storefront: get(r, "Store"), platform: get(r, "Platform"), format: get(r, "Format"), location: get(r, "Location") };
      const copyDetails = [lists.storefront, lists.platform, lists.format, lists.location, get(r, "Condition"), get(r, "Got it on"), get(r, "Paid"), get(r, "From"), get(r, "Copy notes")].some(Boolean) || Object.keys(cAttrs).length > 0;
      const want = /^(want|wanted|wishlist|wish)$/.test(owned);
      const state = /^(sold|given away|given-away|lost)$/.test(owned) ? owned.replace(" ", "-") : "owned";
      const hasCopy = !want && (/^(y|yes|own|owned|true|1|x|sold|given away|given-away|lost)$/.test(owned) || (owned === "" && copyDetails));
      const paidText = get(r, "Paid");
      const paid = paidText ? Math.round(Number(paidText.replace(/[^0-9.-]/g, "")) * 100) : null;
      if (paidText && !Number.isFinite(paid)) throw "Paid should be an amount like 12.99";
      const got = get(r, "Got it on");
      const progress = cat.hasStatus ? statusFromCsv(get(r, "Progress")) : null;
      parsed.push({
        row: rowNo,
        want,
        lists,
        work: {
          title,
          year,
          description: get(r, "Description") || null,
          status: progress,
          rating,
          favourite: /^(y|yes|true|1|x)$/i.test(get(r, "Favourite")),
          notes: get(r, "Notes") || null,
          attributes: attrs,
        },
        edition: {
          name: cat.hasEditions ? get(r, "Edition") || "Standard" : "Standard",
          releaseDate: get(r, "Released") || null,
          barcode: get(r, "Barcode").replace(/[\s-]/g, "") || null,
          isbn: get(r, "ISBN").replace(/[\s-]/g, "") || null,
          catalogueNumber: get(r, "Catalogue number") || null,
          attributes: eAttrs,
        },
        copy: hasCopy
          ? {
              state,
              condition: conditionFromCsv(get(r, "Condition")),
              acquiredOn: got ? new Date(`${csvDate(got, "Got it on")}T00:00:00`) : null,
              price: paid,
              source: get(r, "From") || null,
              notes: get(r, "Copy notes") || null,
              attributes: cAttrs,
            }
          : null,
      });
    } catch (message) {
      errors.push({ row: rowNo, message: String(message) });
    }
  });
  return { rows: parsed, total: rows.length - 1, errors, unknown };
}

/** Rows with the same title and year belong to one item. */
export function groupImportRows(rows: ImportRow[]): ImportRow[][] {
  const groups = new Map<string, ImportRow[]>();
  for (const r of rows) {
    const key = `${String(r.work.title).toLowerCase()}|${r.work.year ?? ""}`;
    groups.set(key, [...(groups.get(key) ?? []), r]);
  }
  return [...groups.values()];
}

/**
 * Save a group of rows: as a new item (workId null), or onto an existing one.
 * Editions are matched by name; copies and wishlist entries are added. Stores,
 * platforms, formats and locations that don't exist yet are created.
 */
export async function applyImportRows(prisma: PrismaClient, cat: CategoryInfo, rows: ImportRow[], workId: string | null): Promise<{ slug: string; summary: ImportSummary }> {
  const summary: ImportSummary = { items: 0, existing: 0, editions: 0, copies: 0, wishes: 0 };
  const listCache = new Map<string, string>();
  const listId = async (kind: ListName, name: string) => {
    if (!name) return null;
    const key = `${kind}:${name.toLowerCase()}`;
    if (listCache.has(key)) return listCache.get(key)!;
    const id = await findOrCreateList(prisma, kind, name, cat);
    listCache.set(key, id);
    return id;
  };

  let work = workId ? await prisma.work.findUnique({ where: { id: workId }, include: { editions: true } }) : null;
  if (workId && !work) throw new Error("That item no longer exists");
  for (const p of rows) {
    const title = String(p.work.title);
    const year = (p.work.year as number | null) ?? null;
    if (!work) {
      const w = p.work;
      work = await prisma.work.create({
        data: {
          categoryId: cat.id,
          title,
          sortTitle: sortTitleFor(title),
          slug: await uniqueSlug(prisma, title, year),
          year,
          description: w.description as string | null,
          status: w.status as string | null,
          rating: w.rating as number | null,
          favourite: w.favourite as boolean,
          notes: w.notes as string | null,
          attributes: JSON.stringify(w.attributes),
        },
        include: { editions: true },
      });
      summary.items++;
    } else {
      summary.existing++;
    }
    work = await prisma.work.findUniqueOrThrow({ where: { id: work.id }, include: { editions: true } });
    const edName = String(p.edition.name);
    let edition = work.editions.find((e) => (edName === "Standard" ? e.isDefault || e.name === "Standard" : e.name.toLowerCase() === edName.toLowerCase()));
    if (!edition) {
      edition = await prisma.edition.create({
        data: {
          workId: work.id,
          name: edName,
          isDefault: edName === "Standard",
          releaseDate: p.edition.releaseDate as string | null,
          barcode: p.edition.barcode as string | null,
          isbn: p.edition.isbn as string | null,
          catalogueNumber: p.edition.catalogueNumber as string | null,
          attributes: JSON.stringify(p.edition.attributes),
        },
      });
      summary.editions++;
    }
    if (p.copy) {
      await prisma.copy.create({
        data: {
          editionId: edition.id,
          storefrontId: await listId("storefront", p.lists.storefront ?? ""),
          platformId: await listId("platform", p.lists.platform ?? ""),
          formatId: await listId("format", p.lists.format ?? ""),
          locationId: await listId("location", p.lists.location ?? ""),
          state: p.copy.state as string,
          condition: p.copy.condition as string | null,
          acquiredOn: p.copy.acquiredOn ? new Date(p.copy.acquiredOn as string) : null,
          price: p.copy.price as number | null,
          source: p.copy.source as string | null,
          notes: p.copy.notes as string | null,
          attributes: JSON.stringify(p.copy.attributes),
        },
      });
      summary.copies++;
    }
    if (p.want) {
      await prisma.wishlistItem.create({
        data: {
          workId: work.id,
          editionId: edName === "Standard" ? null : edition.id,
          storefrontId: await listId("storefront", p.lists.storefront ?? ""),
          platformId: await listId("platform", p.lists.platform ?? ""),
          formatId: await listId("format", p.lists.format ?? ""),
        },
      });
      summary.wishes++;
    }
  }
  return { slug: work!.slug, summary };
}

async function findOrCreateList(prisma: PrismaClient, kind: ListName, name: string, cat: CategoryInfo): Promise<string> {
  const table = { storefront: prisma.storefront, platform: prisma.platform, format: prisma.format, location: prisma.location }[kind] as unknown as {
    findMany(a: unknown): Promise<{ id: string; name: string; categories?: string }[]>;
    create(a: unknown): Promise<{ id: string }>;
    update(a: unknown): Promise<unknown>;
  };
  const all = await table.findMany({});
  const found = all.find((x) => x.name.toLowerCase() === name.toLowerCase());
  if (found) {
    // Make sure it shows up for this category from now on
    if (kind !== "location" && found.categories !== undefined) {
      const cats: string[] = JSON.parse(found.categories || "[]");
      if (!cats.includes(cat.id)) await table.update({ where: { id: found.id }, data: { categories: JSON.stringify([...cats, cat.id]) } });
    }
    return found.id;
  }
  const created = await table.create({ data: kind === "location" ? { name } : { name, categories: JSON.stringify([cat.id]) } });
  return created.id;
}
