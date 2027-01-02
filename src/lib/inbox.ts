import { db } from "@/lib/db";
import type { PrismaClient } from "@/generated/prisma/client";
import { getCategory } from "@/lib/categories";
import { applyImportRows, type ImportRow } from "@/lib/import-rows";
import { createFromSteam, matchSteamGame, packagingKey, suggestMatch, type Suggestion } from "@/lib/steam";

/**
 * The Inbox: things waiting to be checked before they join the collection.
 * Games from Steam sync and titles from imported spreadsheets, each with a
 * suggested match where one looks likely.
 */

export type InboxSource = "steam" | "import";

export interface InboxEntry {
  /** "steam:<appId>" or "import:<id>" */
  key: string;
  from: InboxSource;
  id: string;
  title: string;
  status: "pending" | "ignored";
  categoryId: string | null;
  categoryName: string;
  suggestion: Suggestion | null;
  // Steam
  appId: number | null;
  minutes: number;
  lastPlayedAt: string | null;
  missing: boolean;
  // Import
  year: number | null;
  copies: number;
  wishes: number;
  source: string | null;
}

type WorkForMatch = { id: string; title: string; slug: string; year: number | null; categoryId: string; editions: { id: string; name: string; isDefault: boolean }[] };

/** Best match for an imported title in its category. A different year means a different thing (a remake), so those are skipped. */
function suggestForImport(title: string, year: number | null, works: WorkForMatch[]): Suggestion | null {
  const exact = works.find((w) => w.title.toLowerCase() === title.toLowerCase() && (w.year ?? null) === year);
  if (exact) return { workId: exact.id, title: exact.title, slug: exact.slug, editionId: null, editionName: null, score: 1 };
  const s = suggestMatch(title, works, (w) => year === null || w.year === null || w.year === year);
  return s ? { ...s, editionId: null, editionName: null } : null;
}

export async function getInbox(status: "pending" | "ignored" = "pending", from?: InboxSource): Promise<InboxEntry[]> {
  const prisma = await db();
  const [games, imports, works, categories] = await Promise.all([
    from === "import" ? [] : prisma.steamGame.findMany({ where: { status }, orderBy: [{ minutes: "desc" }, { name: "asc" }] }),
    from === "steam" ? [] : prisma.inboxItem.findMany({ where: { status }, orderBy: [{ title: "asc" }] }),
    prisma.work.findMany({ select: { id: true, title: true, slug: true, year: true, categoryId: true, category: { select: { key: true } }, editions: { select: { id: true, name: true, isDefault: true } } } }),
    prisma.category.findMany({ select: { id: true, name: true, singular: true, key: true } }),
  ]);
  const games_ = works.filter((w) => w.category.key === "video-game");
  const gameCat = categories.find((c) => c.key === "video-game");
  const catName = new Map(categories.map((c) => [c.id, c.singular || c.name]));
  // One list per category, so each is indexed for matching once
  const byCategory = new Map<string, WorkForMatch[]>();
  for (const w of works) byCategory.set(w.categoryId, [...(byCategory.get(w.categoryId) ?? []), w]);
  const blank = { appId: null, minutes: 0, lastPlayedAt: null, missing: false, year: null, copies: 0, wishes: 0, source: null };

  const steam: InboxEntry[] = games.map((g) => ({
    ...blank,
    key: `steam:${g.appId}`,
    from: "steam",
    id: String(g.appId),
    title: g.name,
    status: g.status as InboxEntry["status"],
    categoryId: gameCat?.id ?? null,
    categoryName: gameCat ? (gameCat.singular || gameCat.name) : "Video game",
    suggestion: suggestMatch(g.name, games_),
    appId: g.appId,
    minutes: g.minutes,
    lastPlayedAt: g.lastPlayedAt?.toISOString() ?? null,
    missing: g.missing,
  }));
  const imported: InboxEntry[] = imports.map((i) => {
    const rows = readRows(i.rows);
    return {
      ...blank,
      key: `import:${i.id}`,
      from: "import",
      id: i.id,
      title: i.title,
      status: i.status as InboxEntry["status"],
      categoryId: i.categoryId,
      categoryName: catName.get(i.categoryId) ?? "",
      suggestion: suggestForImport(i.title, i.year, byCategory.get(i.categoryId) ?? []),
      year: i.year,
      copies: rows.filter((r) => r.copy).length,
      wishes: rows.filter((r) => r.want).length,
      source: i.source,
    };
  });
  return [...steam, ...imported];
}

export async function inboxCount(): Promise<number> {
  const prisma = await db();
  const [a, b] = await Promise.all([prisma.steamGame.count({ where: { status: "pending" } }), prisma.inboxItem.count({ where: { status: "pending" } })]);
  return a + b;
}

export class InboxError extends Error {}

/** Stored rows, or none if they can't be read (so one bad entry can't break the page). */
function readRows(json: string): ImportRow[] {
  try {
    const rows = JSON.parse(json);
    return Array.isArray(rows) ? rows : [];
  } catch {
    return [];
  }
}

/**
 * Save an imported title: onto an existing item (workId), or as a new one.
 * All or nothing, in one transaction that first claims the entry (pending →
 * done), so a failure leaves nothing half-saved and two tabs can't both apply it.
 * Done entries are kept so importing the same file again adds nothing.
 */
async function applyImport(id: string, workId: string | null) {
  const prisma = await db();
  const item = await prisma.inboxItem.findUnique({ where: { id } });
  if (!item || item.status === "done") throw new InboxError("It's no longer in the Inbox");
  const cat = await getCategory(item.categoryId);
  if (!cat) throw new InboxError("Its category no longer exists");
  if (workId) {
    const work = await prisma.work.findUnique({ where: { id: workId }, select: { categoryId: true } });
    if (!work) throw new InboxError("That item no longer exists");
    if (work.categoryId !== item.categoryId) throw new InboxError("Choose an item in the same category");
  }
  return prisma.$transaction(async (tx) => {
    const claimed = await tx.inboxItem.updateMany({ where: { id, status: { not: "done" } }, data: { status: "done" } });
    if (claimed.count !== 1) throw new InboxError("It's no longer in the Inbox");
    return applyImportRows(tx as unknown as PrismaClient, cat, readRows(item.rows), workId);
  });
}

/** Match an imported title to an existing item: its copies and wishes are added there. */
export const matchImport = (id: string, workId: string) => applyImport(id, workId);

/** Add an imported title to the collection as a new item. */
export const createFromImport = (id: string) => applyImport(id, null);

/** Accept a suggestion or add as new, whichever source the entry came from. */
/**
 * Video games by packagingKey, so adding Steam games in bulk puts releases of one game
 * that differ only in packaging (GOTY, GOTY Enhanced) on one item as separate editions.
 * Kept up to date as games are added, so two in the same batch still end up together.
 */
export async function steamPackagingIndex(): Promise<Map<string, string>> {
  const prisma = await db();
  const works = await prisma.work.findMany({ where: { category: { key: "video-game" } }, select: { id: true, title: true }, orderBy: { createdAt: "asc" } });
  const index = new Map<string, string>();
  for (const w of works) if (!index.has(packagingKey(w.title))) index.set(packagingKey(w.title), w.id);
  return index;
}

/** Ignore an entry, or put an ignored one back in the Inbox. */
export async function setEntryStatus(entry: InboxEntry, status: "pending" | "ignored") {
  const prisma = await db();
  if (entry.from === "steam") await prisma.steamGame.update({ where: { appId: entry.appId! }, data: { status } });
  else await prisma.inboxItem.update({ where: { id: entry.id }, data: { status } });
}

export async function resolveEntry(entry: InboxEntry, action: "accept" | "create", packaging?: Map<string, string>) {
  if (entry.from === "steam") {
    if (action === "accept" && entry.suggestion) return void (await matchSteamGame(entry.appId!, entry.suggestion.workId, entry.suggestion.editionId));
    const key = packagingKey(entry.title);
    const same = packaging?.get(key);
    if (same) return void (await matchSteamGame(entry.appId!, same));
    const work = await createFromSteam(entry.appId!);
    packaging?.set(key, work.id);
  } else {
    if (action === "accept" && entry.suggestion) return void (await matchImport(entry.id, entry.suggestion.workId));
    // Something with the same title and year may have been added a moment ago (another file, or this batch)
    const prisma = await db();
    const same = entry.categoryId ? await prisma.work.findFirst({ where: { categoryId: entry.categoryId, title: entry.title, year: entry.year }, select: { id: true } }) : null;
    if (same) await matchImport(entry.id, same.id);
    else await createFromImport(entry.id);
  }
}
