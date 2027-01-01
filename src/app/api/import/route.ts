import { NextRequest, NextResponse } from "next/server";
import type { PrismaClient } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { requireEditor } from "@/lib/auth";
import { bad, readBody } from "@/lib/api";
import { getCategory } from "@/lib/categories";
import { conditionFromCsv, csvColumns, csvDate, fieldFromCsv, parseCsv, statusFromCsv } from "@/lib/csv";
import { uniqueSlug } from "@/lib/mutations";
import { sortTitleFor } from "@/lib/utils";
import type { CategoryInfo } from "@/lib/types";

export const dynamic = "force-dynamic";

type ListName = "storefront" | "platform" | "format" | "location";

/**
 * Import a spreadsheet into a category: { categoryId, csv, dryRun? }.
 * Columns are matched by heading (any order; unknown ones are ignored). Rows with
 * the same title and year become copies of one item, and an "Edition" column
 * groups them into editions. Stores, platforms, formats and locations that don't
 * exist yet are created. With dryRun nothing is saved: you get the summary and any problems.
 */
export async function POST(req: NextRequest) {
  const denied = await requireEditor();
  if (denied) return denied;
  const body = await readBody(req);
  const cat = await getCategory(String(body.categoryId ?? ""));
  if (!cat) return bad("Choose a category");
  if (typeof body.csv !== "string" || body.csv.length > 20_000_000) return bad("Choose a CSV file (up to 20 MB)");
  const rows = parseCsv(body.csv);
  if (rows.length < 2) return bad("The file has no rows under the headings");
  const dryRun = body.dryRun === true;

  const headers = rows[0].map((h) => h.trim().toLowerCase());
  const col = (name: string) => headers.indexOf(name.toLowerCase());
  if (col("title") < 0) return bad("The file needs a “Title” column");
  const cols = csvColumns(cat);
  const unknown = rows[0].filter((h) => h.trim() && !cols.headers.some((x) => x.toLowerCase() === h.trim().toLowerCase()));

  const prisma = await db();
  const errors: { row: number; message: string }[] = [];
  const summary = { items: 0, existing: 0, editions: 0, copies: 0, wishes: 0, rows: rows.length - 1 };
  const get = (r: string[], name: string) => {
    const i = col(name);
    return i >= 0 ? (r[i] ?? "").trim() : "";
  };

  // Validate and group rows first, so a dry run reports every problem
  type Parsed = { row: number; r: string[]; work: Record<string, unknown>; edition: Record<string, unknown>; copy: Record<string, unknown> | null; want: boolean; lists: Partial<Record<ListName, string>> };
  const parsed: Parsed[] = [];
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
        r,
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

  if (dryRun || errors.length) {
    // Count what would be created
    const keys = new Set<string>();
    for (const p of parsed) {
      const k = `${String(p.work.title).toLowerCase()}|${p.work.year ?? ""}`;
      const existing = await prisma.work.findFirst({ where: { categoryId: cat.id, title: String(p.work.title), year: (p.work.year as number | null) ?? null } });
      if (!keys.has(k)) {
        keys.add(k);
        if (existing) summary.existing++;
        else summary.items++;
      }
      if (p.copy) summary.copies++;
      if (p.want) summary.wishes++;
    }
    return NextResponse.json({ dryRun: true, summary, errors, ignoredColumns: unknown }, { status: errors.length && !dryRun ? 400 : 200 });
  }

  const listCache = new Map<string, string>();
  const listId = async (kind: ListName, name: string) => {
    if (!name) return null;
    const key = `${kind}:${name.toLowerCase()}`;
    if (listCache.has(key)) return listCache.get(key)!;
    const id = await findOrCreateList(prisma, kind, name, cat);
    listCache.set(key, id);
    return id;
  };

  for (const p of parsed) {
    const title = String(p.work.title);
    const year = (p.work.year as number | null) ?? null;
    let work = await prisma.work.findFirst({ where: { categoryId: cat.id, title, year }, include: { editions: true } });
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
          acquiredOn: p.copy.acquiredOn as Date | null,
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
  return NextResponse.json({ dryRun: false, summary, errors: [], ignoredColumns: unknown });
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
