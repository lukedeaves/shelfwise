import { db } from "@/lib/db";
import { getCategory } from "@/lib/categories";
import { applyImportRows, type ImportRow } from "@/lib/import-rows";
import { createFromSteam, matchSteamGame, suggestMatch, type Suggestion } from "@/lib/steam";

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
  const s = suggestMatch(title, works.filter((w) => year === null || w.year === null || w.year === year));
  return s ? { ...s, editionId: null, editionName: null } : null;
}

export async function getInbox(status: "pending" | "ignored" = "pending"): Promise<InboxEntry[]> {
  const prisma = await db();
  const [games, imports, works, categories] = await Promise.all([
    prisma.steamGame.findMany({ where: { status }, orderBy: [{ minutes: "desc" }, { name: "asc" }] }),
    prisma.inboxItem.findMany({ where: { status }, orderBy: [{ title: "asc" }] }),
    prisma.work.findMany({ select: { id: true, title: true, slug: true, year: true, categoryId: true, category: { select: { key: true } }, editions: { select: { id: true, name: true, isDefault: true } } } }),
    prisma.category.findMany({ select: { id: true, name: true, singular: true, key: true } }),
  ]);
  const games_ = works.filter((w) => w.category.key === "video-game");
  const gameCat = categories.find((c) => c.key === "video-game");
  const catName = new Map(categories.map((c) => [c.id, c.singular || c.name]));
  const blank = { appId: null, minutes: 0, lastPlayedAt: null, missing: false, year: null, copies: 0, wishes: 0, source: null };

  const steam: InboxEntry[] = games.map((g) => ({
    ...blank,
    key: `steam:${g.appId}`,
    from: "steam",
    id: String(g.appId),
    title: g.name,
    status: g.status as InboxEntry["status"],
    categoryName: gameCat ? (gameCat.singular || gameCat.name) : "Video game",
    suggestion: suggestMatch(g.name, games_),
    appId: g.appId,
    minutes: g.minutes,
    lastPlayedAt: g.lastPlayedAt?.toISOString() ?? null,
    missing: g.missing,
  }));
  const imported: InboxEntry[] = imports.map((i) => {
    const rows = JSON.parse(i.rows) as ImportRow[];
    return {
      ...blank,
      key: `import:${i.id}`,
      from: "import",
      id: i.id,
      title: i.title,
      status: i.status as InboxEntry["status"],
      categoryName: catName.get(i.categoryId) ?? "",
      suggestion: suggestForImport(i.title, i.year, works.filter((w) => w.categoryId === i.categoryId)),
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

/** Match an imported title to an existing item: its copies and wishes are added there. */
export async function matchImport(id: string, workId: string) {
  const prisma = await db();
  const item = await prisma.inboxItem.findUnique({ where: { id } });
  if (!item) throw new InboxError("It's no longer in the Inbox");
  const work = await prisma.work.findUnique({ where: { id: workId } });
  if (!work) throw new InboxError("That item no longer exists");
  if (work.categoryId !== item.categoryId) throw new InboxError("Choose an item in the same category");
  const cat = await getCategory(item.categoryId);
  if (!cat) throw new InboxError("Its category no longer exists");
  const res = await applyImportRows(prisma, cat, JSON.parse(item.rows), workId);
  await prisma.inboxItem.delete({ where: { id } });
  return res;
}

/** Add an imported title to the collection as a new item. */
export async function createFromImport(id: string) {
  const prisma = await db();
  const item = await prisma.inboxItem.findUnique({ where: { id } });
  if (!item) throw new InboxError("It's no longer in the Inbox");
  const cat = await getCategory(item.categoryId);
  if (!cat) throw new InboxError("Its category no longer exists");
  const res = await applyImportRows(prisma, cat, JSON.parse(item.rows), null);
  await prisma.inboxItem.delete({ where: { id } });
  return res;
}

/** Accept a suggestion or add as new, whichever source the entry came from. */
export async function resolveEntry(entry: InboxEntry, action: "accept" | "create") {
  if (entry.from === "steam") {
    if (action === "accept" && entry.suggestion) await matchSteamGame(entry.appId!, entry.suggestion.workId, entry.suggestion.editionId);
    else await createFromSteam(entry.appId!);
  } else {
    if (action === "accept" && entry.suggestion) await matchImport(entry.id, entry.suggestion.workId);
    else await createFromImport(entry.id);
  }
}
