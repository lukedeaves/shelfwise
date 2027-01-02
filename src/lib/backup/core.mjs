// Shared backup/export logic, used by the in-app "Download full backup"
// (src/app/api/export/full/route.ts) and the backup script (scripts/backup.mjs).
// Plain JavaScript so the script runs with plain `node`, without a build step.
//
// A backup contains:
//   shelfwise.db                       consistent snapshot of the database (full restore)
//   items/<category>/<slug>.json       one readable file per item, with its editions,
//                                      copies, loans, activity, wishlist, add-ons and links
//   categories.json                    categories and their fields
//   series.json, lists.json
//   uploads/                           every photo and cover

import { createClient } from "@libsql/client";
import fs from "node:fs";
import path from "node:path";

export const FORMAT = "shelfwise-v1";

/** Write a consistent copy of the database to `destPath`, even while the app is using it. */
export async function snapshotDatabase(/** @type {string} */ dbFile, /** @type {string} */ destPath) {
  fs.rmSync(destPath, { force: true });
  const db = createClient({ url: `file:${dbFile}` });
  try {
    await db.execute({ sql: "VACUUM INTO ?", args: [destPath] });
  } finally {
    db.close();
  }
}

const json = (/** @type {unknown} */ value) => Buffer.from(JSON.stringify(value, null, 2) + "\n");
const parse = (/** @type {unknown} */ text, /** @type {unknown} */ fallback) => {
  try {
    return JSON.parse(String(text ?? ""));
  } catch {
    return fallback;
  }
};
const date = (/** @type {unknown} */ v) =>
  v == null ? null : typeof v === "number" || typeof v === "bigint" ? new Date(Number(v)).toISOString() : String(v);
const bool = (/** @type {unknown} */ v) => (v == null ? null : Boolean(Number(v)));
const num = (/** @type {unknown} */ v) => (v == null ? null : Number(v));

/**
 * Build the readable JSON part of a backup.
 * @param {string} dbFile
 * @returns {Promise<{ itemCount: number, files: { path: string, content: Buffer }[] }>}
 */
export async function buildJsonFiles(dbFile) {
  const db = createClient({ url: `file:${dbFile}` });
  /** @param {string} sql */
  const rows = async (sql) => /** @type {Record<string, any>[]} */ ((await db.execute(sql)).rows);
  try {
    const [categories, fields, works, editions, contents, copies, loans, activity, wishlist, relations, series, entries, platforms, storefronts, formats, locations, addOns] =
      await Promise.all([
        rows(`SELECT * FROM "Category" ORDER BY "position", "name"`),
        rows(`SELECT * FROM "FieldDefinition" ORDER BY "position", "label"`),
        rows(`SELECT * FROM "Work" ORDER BY "slug"`),
        rows(`SELECT * FROM "Edition" ORDER BY "isDefault" DESC, "createdAt", "id"`),
        rows(`SELECT * FROM "EditionContent"`),
        rows(`SELECT * FROM "Copy" ORDER BY "createdAt", "id"`),
        rows(`SELECT * FROM "Loan" ORDER BY "lentOn", "id"`),
        rows(`SELECT * FROM "Activity" ORDER BY "date", "id"`),
        rows(`SELECT * FROM "WishlistItem" ORDER BY "createdAt", "id"`),
        rows(`SELECT * FROM "WorkRelation"`),
        rows(`SELECT * FROM "Series" ORDER BY "name"`),
        rows(`SELECT * FROM "SeriesEntry" ORDER BY "position"`),
        rows(`SELECT * FROM "Platform" ORDER BY "position", "name"`),
        rows(`SELECT * FROM "Storefront" ORDER BY "position", "name"`),
        rows(`SELECT * FROM "Format" ORDER BY "position", "name"`),
        rows(`SELECT * FROM "Location" ORDER BY "position", "name"`),
        rows(`SELECT * FROM "AddOn" ORDER BY "kind", "name", "id"`),
      ]);

    const nameOf = (/** @type {Record<string, any>[]} */ list) => {
      const m = new Map(list.map((x) => [x.id, x.name]));
      return (/** @type {string | null} */ id) => (id ? (m.get(id) ?? null) : null);
    };
    const platform = nameOf(platforms), storefront = nameOf(storefronts), format = nameOf(formats), location = nameOf(locations);
    const slugById = new Map(works.map((w) => [w.id, w.slug]));
    const catById = new Map(categories.map((c) => [c.id, c]));
    const slug = (/** @type {string} */ id) => slugById.get(id) ?? id;

    /** @type {{ path: string, content: Buffer }[]} */
    const files = works.map((w) => {
      const cat = catById.get(w.categoryId);
      const eds = editions.filter((e) => e.workId === w.id);
      return {
        path: `items/${cat?.slug ?? "other"}/${w.slug}.json`,
        content: json({
          _format: FORMAT,
          id: w.id,
          slug: w.slug,
          category: cat?.key ?? cat?.slug ?? null,
          title: w.title,
          year: num(w.year),
          description: w.description,
          cover: w.cover,
          attributes: parse(w.attributes, {}),
          rating: num(w.rating),
          favourite: bool(w.favourite),
          notes: w.notes,
          status: w.status,
          hoursOffset: num(w.hoursOffset),
          achievements: w.achievementsTotal == null ? null : { done: num(w.achievementsDone), total: num(w.achievementsTotal) },
          createdAt: date(w.createdAt),
          updatedAt: date(w.updatedAt),
          editions: eds.map((e) => ({
            id: e.id,
            name: e.name,
            standard: bool(e.isDefault),
            releaseDate: e.releaseDate,
            barcode: e.barcode,
            isbn: e.isbn,
            catalogueNumber: e.catalogueNumber,
            cover: e.cover,
            attributes: parse(e.attributes, {}),
            includes: contents.filter((c) => c.editionId === e.id).map((c) => slug(c.workId)),
            copies: copies
              .filter((c) => c.editionId === e.id)
              .map((c) => ({
                id: c.id,
                state: c.state,
                storefront: storefront(c.storefrontId),
                platform: platform(c.platformId),
                format: format(c.formatId),
                location: location(c.locationId),
                condition: c.condition,
                acquiredOn: date(c.acquiredOn),
                price: num(c.price),
                source: c.source,
                notes: c.notes,
                photos: parse(c.photos, []),
                attributes: parse(c.attributes, {}),
                external: c.externalSource ? { source: c.externalSource, id: c.externalId, minutes: num(c.syncedMinutes), lastPlayedAt: date(c.lastPlayedAt) } : null,
                loans: loans
                  .filter((l) => l.copyId === c.id)
                  .map((l) => ({ borrower: l.borrower, lentOn: date(l.lentOn), dueOn: date(l.dueOn), returnedOn: date(l.returnedOn), note: l.note })),
              })),
          })),
          activity: activity
            .filter((a) => a.workId === w.id)
            .map((a) => ({ date: date(a.date), minutes: num(a.minutes), note: a.note, completed: bool(a.completed), copy: a.copyId, place: a.place ?? null })),
          wishlist: wishlist
            .filter((x) => x.workId === w.id)
            .map((x) => ({
              edition: x.editionId,
              storefront: storefront(x.storefrontId),
              platform: platform(x.platformId),
              format: format(x.formatId),
              priority: num(x.priority),
              maxPrice: num(x.maxPrice),
              note: x.note,
              createdAt: date(x.createdAt),
              fulfilledAt: date(x.fulfilledAt),
            })),
          addOns: addOns
            .filter((a) => a.workId === w.id)
            .map((a) => ({ name: a.name, kind: a.kind, owned: bool(a.owned), steamAppId: num(a.steamAppId), notes: a.notes })),
          links: relations
            .filter((r) => r.fromId === w.id || r.toId === w.id)
            .map((r) => (r.fromId === w.id ? { is: r.type, of: slug(r.toId) } : { has: r.type, item: slug(r.fromId) })),
        }),
      };
    });

    files.push({
      path: "categories.json",
      content: json(
        categories.map((c) => ({
          id: c.id,
          builtIn: c.key,
          name: c.name,
          singular: c.singular,
          slug: c.slug,
          icon: c.icon,
          color: c.color,
          coverShape: c.coverShape,
          archived: bool(c.archived),
          parts: { editions: bool(c.hasEditions), series: bool(c.hasSeries), activity: bool(c.hasActivity), progress: bool(c.hasStatus) },
          activityVerb: c.activityVerb,
          fields: fields
            .filter((f) => f.categoryId === c.id)
            .map((f) => ({ key: f.key, label: f.label, type: f.type, level: f.level, required: bool(f.required), archived: bool(f.archived), options: parse(f.options, []) })),
        })),
      ),
    });
    files.push({
      path: "series.json",
      content: json(series.map((s) => ({ name: s.name, slug: s.slug, description: s.description, items: entries.filter((e) => e.seriesId === s.id).map((e) => ({ item: slug(e.workId), label: e.label })) }))),
    });
    const listOut = (/** @type {Record<string, any>[]} */ l) =>
      l.map((x) => ({ name: x.name, categories: parse(x.categories, []).map((/** @type {string} */ id) => catById.get(id)?.slug ?? id), ...(x.physical !== undefined ? { physical: bool(x.physical) } : {}) }));
    files.push({
      path: "lists.json",
      content: json({ platforms: listOut(platforms), storefronts: listOut(storefronts), formats: listOut(formats), locations: locations.map((l) => l.name) }),
    });

    return { itemCount: works.length, files };
  } finally {
    db.close();
  }
}

/**
 * Photo files to include, as `uploads/<name>` paths with their source on disk.
 * @param {string} dataDir
 * @returns {{ path: string, source: string }[]}
 */
export function listPhotos(dataDir) {
  const dir = path.join(dataDir, "uploads");
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((e) => e.isFile())
    .map((e) => ({ path: `uploads/${e.name}`, source: path.join(dir, e.name) }))
    .sort((a, b) => a.path.localeCompare(b.path));
}
