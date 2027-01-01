import fs from "node:fs";
import type { PrismaClient } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { getJson } from "@/lib/lookup/http";
import { steamCoverUrls, STEAM_IMAGE_HOSTS } from "@/lib/lookup/providers";
import { downloadCover } from "@/lib/uploads";
import { defaultEdition, fulfilWishes, uniqueSlug } from "@/lib/mutations";
import { sortTitleFor } from "@/lib/utils";

/**
 * Steam library sync.
 *
 * Each sync fetches the games you own and:
 *  - puts new ones in the review inbox (nothing is added to Shelfwise unchecked);
 *  - updates playtime and last played on Steam copies you've matched;
 *  - never deletes anything: games Steam stops listing are flagged.
 */

export interface SteamOwnedGame {
  appid: number;
  name?: string;
  playtime_forever?: number;
  rtime_last_played?: number;
}

export function steamConfigured(): boolean {
  return Boolean(process.env.STEAM_API_KEY?.trim() && process.env.STEAM_ID?.trim()) || Boolean(process.env.STEAM_SAMPLE_FILE);
}

export class SteamError extends Error {}

async function fetchOwnedGames(): Promise<SteamOwnedGame[]> {
  // For testing without a key: a saved GetOwnedGames response
  const sample = process.env.STEAM_SAMPLE_FILE;
  if (sample) {
    const data = JSON.parse(fs.readFileSync(sample, "utf-8"));
    return data.response?.games ?? [];
  }
  const key = process.env.STEAM_API_KEY?.trim();
  const id = process.env.STEAM_ID?.trim();
  if (!key || !id) throw new SteamError("Add STEAM_API_KEY and STEAM_ID to .env to sync your Steam library.");
  if (!/^\d{17}$/.test(id)) throw new SteamError("STEAM_ID should be your 17-digit Steam ID (starts with 7656…).");
  const url = `https://api.steampowered.com/IPlayerService/GetOwnedGames/v1/?key=${encodeURIComponent(key)}&steamid=${id}&include_appinfo=1&include_played_free_games=1&format=json`;
  let data: { response?: { game_count?: number; games?: SteamOwnedGame[] } };
  try {
    data = await getJson(url);
  } catch (err) {
    throw new SteamError(err instanceof Error ? err.message : "Couldn't reach Steam");
  }
  if (!data.response || data.response.game_count === undefined) {
    throw new SteamError("Steam returned no games. Check that your profile's “Game details” privacy setting isn't Private.");
  }
  return data.response.games ?? [];
}

export interface SyncResult {
  total: number;
  added: number;
  updated: number;
  missing: number;
  at: string;
}

export async function syncSteam(): Promise<SyncResult> {
  const prisma = await db();
  const games = await fetchOwnedGames();
  const known = await prisma.steamGame.findMany();
  if (games.length === 0 && known.length > 0) {
    // Safer to assume a privacy or API problem than that every game vanished
    throw new SteamError("Steam returned an empty library, so nothing was changed. Check your profile's “Game details” privacy setting.");
  }

  const byId = new Map(known.map((g) => [g.appId, g]));
  const copies = await prisma.copy.findMany({ where: { externalSource: "steam" }, select: { id: true, externalId: true } });
  const copyByApp = new Map(copies.map((c) => [c.externalId, c.id]));
  const now = new Date();
  let added = 0;
  let updated = 0;

  for (const g of games) {
    if (!Number.isInteger(g.appid)) continue;
    const minutes = g.playtime_forever ?? 0;
    const lastPlayedAt = g.rtime_last_played ? new Date(g.rtime_last_played * 1000) : null;
    const name = (g.name ?? `Steam app ${g.appid}`).slice(0, 300);
    const existing = byId.get(g.appid);
    const copyId = existing?.copyId ?? copyByApp.get(String(g.appid)) ?? null;
    if (!existing) {
      await prisma.steamGame.create({
        data: { appId: g.appid, name, minutes, lastPlayedAt, status: copyId ? "matched" : "pending", copyId, firstSeen: now, lastSeen: now },
      });
      added++;
    } else {
      const changed = existing.minutes !== minutes || existing.name !== name || existing.missing || (existing.lastPlayedAt?.getTime() ?? 0) !== (lastPlayedAt?.getTime() ?? 0);
      await prisma.steamGame.update({ where: { appId: g.appid }, data: { name, minutes, lastPlayedAt, missing: false, lastSeen: now, ...(copyId && !existing.copyId ? { copyId, status: "matched" } : {}) } });
      if (changed) updated++;
    }
    if (copyId) {
      await prisma.copy.update({ where: { id: copyId }, data: { syncedMinutes: minutes, lastPlayedAt, missingFromSource: false } });
    }
  }

  // Flag (never delete) games Steam no longer lists
  const seen = new Set(games.map((g) => g.appid));
  const gone = known.filter((g) => !seen.has(g.appId) && !g.missing);
  for (const g of gone) {
    await prisma.steamGame.update({ where: { appId: g.appId }, data: { missing: true } });
    if (g.copyId) await prisma.copy.updateMany({ where: { id: g.copyId }, data: { missingFromSource: true } });
  }

  const at = now.toISOString();
  await prisma.setting.upsert({ where: { key: "steam-last-sync" }, update: { value: at }, create: { key: "steam-last-sync", value: at } });
  return { total: games.length, added, updated, missing: gone.length, at };
}

// ─── Matching ──────────────────────────────────────────────────────────────

const EDITION_WORDS = /\b(game of the year|goty|gold|complete|definitive|deluxe|ultimate|enhanced|remastered|anniversary|collection|collector'?s|legendary|special|premium|edition)\b/g;

export function normaliseTitle(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[™®©]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/^the\s+/, "")
    .trim();
}

// Titles are compared many times over (every Inbox entry against every item), so their word sets are kept
const wordCache = new Map<string, Set<string>>();
function wordSet(s: string, stripEditionWords: boolean): Set<string> {
  const key = `${stripEditionWords ? 1 : 0}${s}`;
  let set = wordCache.get(key);
  if (!set) {
    const base = normaliseTitle(s);
    set = new Set((stripEditionWords ? base.replace(EDITION_WORDS, " ") : base).split(/\s+/).filter((w) => w.length > 1 || /\d/.test(w)));
    if (wordCache.size > 50_000) wordCache.clear();
    wordCache.set(key, set);
  }
  return set;
}

const ROMAN: Record<string, number> = { i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7, viii: 8, ix: 9, x: 10, xi: 11, xii: 12, xiii: 13 };
/**
 * The numbers in a title (digits, or Roman numerals after the first word), as one
 * sorted string: "Call of Duty: Black Ops III" → "3", "Civilization VI" → "6".
 */
function numbersIn(s: string): string {
  const words = normaliseTitle(s).split(" ");
  const found = words.flatMap((w, i) => (/^\d+$/.test(w) ? [Number(w)] : i > 0 && ROMAN[w] ? [ROMAN[w]] : []));
  return [...new Set(found)].sort((x, y) => x - y).join(",");
}

function dice(a: Set<string>, b: Set<string>): number {
  if (!a.size || !b.size) return 0;
  let shared = 0;
  a.forEach((w) => b.has(w) && shared++);
  return (2 * shared) / (a.size + b.size);
}

/**
 * 0–1: how alike two titles are. Matching every word (including "Remastered",
 * "Gold" and so on) beats matching only once edition words are ignored, so
 * "Rome Remastered" prefers the Remastered item over the original.
 */
export function titleSimilarity(a: string, b: string): number {
  if (a === b || normaliseTitle(a) === normaliseTitle(b)) return 1;
  // Different numbers mean a different game: Black Ops II isn't Black Ops III, FIFA 21 isn't FIFA 22
  if (numbersIn(a) !== numbersIn(b)) return 0;
  const full = dice(wordSet(a, false), wordSet(b, false));
  const core = dice(wordSet(a, true), wordSet(b, true));
  return Math.max(full, core * 0.95);
}

export interface Suggestion {
  workId: string;
  title: string;
  slug: string;
  editionId: string | null;
  editionName: string | null;
  score: number;
}

type Matchable = { id: string; title: string; slug: string; editions: { id: string; name: string; isDefault: boolean }[] };

/** Works by the words in their titles (and edition names), built once per list of works. */
const indexes = new WeakMap<object, Map<string, Set<Matchable>>>();
function candidates<T extends Matchable>(name: string, works: T[]): T[] {
  let index = indexes.get(works);
  if (!index) {
    index = new Map();
    for (const w of works) {
      const words = new Set([...wordSet(w.title, false), ...w.editions.flatMap((e) => [...wordSet(e.name, false)])]);
      for (const word of words) {
        if (!index.has(word)) index.set(word, new Set());
        index.get(word)!.add(w);
      }
    }
    indexes.set(works, index);
  }
  const found = new Set<Matchable>();
  for (const word of wordSet(name, false)) for (const w of index.get(word) ?? []) found.add(w);
  return works.filter((w) => found.has(w));
}

/**
 * How alike a title must be to be suggested (and so accepted by "Accept suggestions").
 * 95% means the same title, or the same apart from words like Edition, GOTY or
 * Remastered. Anything looser suggested wrong games ("Black Ops III" for
 * "Black Ops II Multiplayer"); those can still be matched by hand.
 */
export const MATCH_THRESHOLD = 0.95;

/**
 * Best existing video game (and edition) for a Steam title, if one is close enough.
 * Similarity is by shared words, so only works sharing a word with the title are scored.
 */
export function suggestMatch<T extends Matchable>(name: string, works: T[], accept?: (w: T) => boolean): Suggestion | null {
  let best: Suggestion | null = null;
  for (const w of candidates(name, works)) {
    if (accept && !accept(w)) continue;
    let score = titleSimilarity(name, w.title);
    let edition: { id: string; name: string } | null = null;
    for (const e of w.editions) {
      if (e.isDefault) continue;
      const s = titleSimilarity(name, `${w.title} ${e.name}`);
      const exactEdition = normaliseTitle(name).includes(normaliseTitle(e.name));
      if (exactEdition && s >= score) {
        score = Math.max(score, s);
        edition = e;
      }
    }
    if (!best || score > best.score) best = { workId: w.id, title: w.title, slug: w.slug, editionId: edition?.id ?? null, editionName: edition?.name ?? null, score };
  }
  return best && best.score >= MATCH_THRESHOLD ? best : null;
}

// ─── Inbox actions ─────────────────────────────────────────────────────────

async function listIdByName(prisma: PrismaClient, table: "storefront" | "platform" | "format", name: string, videoGameCat: string | null) {
  const t = table === "storefront" ? prisma.storefront : table === "platform" ? prisma.platform : prisma.format;
  const found = await (t as typeof prisma.storefront).findUnique({ where: { name } });
  if (found) return found.id;
  const created = await (t as typeof prisma.storefront).create({ data: { name, categories: JSON.stringify(videoGameCat ? [videoGameCat] : []) } });
  return created.id;
}

async function steamCopyDefaults(prisma: PrismaClient) {
  const cat = await prisma.category.findUnique({ where: { key: "video-game" } });
  const catId = cat?.id ?? null;
  return {
    storefrontId: await listIdByName(prisma, "storefront", "Steam", catId),
    platformId: await listIdByName(prisma, "platform", "PC", catId),
    formatId: await listIdByName(prisma, "format", "Digital", catId),
  };
}

/** Record a Steam game as a copy of an existing work (and edition). */
export async function matchSteamGame(appId: number, workId: string, editionId?: string | null) {
  const prisma = await db();
  const game = await prisma.steamGame.findUnique({ where: { appId } });
  if (!game) throw new SteamError("That game isn't in the inbox");
  if (game.copyId && (await prisma.copy.findUnique({ where: { id: game.copyId } }))) throw new SteamError("Already matched");
  let edition = editionId ? await prisma.edition.findUnique({ where: { id: editionId } }) : null;
  if (edition && edition.workId !== workId) throw new SteamError("That edition belongs to something else");
  if (!edition) edition = await defaultEdition(prisma, workId);
  const defaults = await steamCopyDefaults(prisma);
  const copy = await prisma.copy.create({
    data: {
      editionId: edition.id,
      ...defaults,
      externalSource: "steam",
      externalId: String(appId),
      syncedMinutes: game.minutes,
      lastPlayedAt: game.lastPlayedAt,
      missingFromSource: game.missing,
      state: "owned",
    },
  });
  await prisma.steamGame.update({ where: { appId }, data: { status: "matched", copyId: copy.id } });
  await fulfilWishes(prisma, workId, copy);
  // Progress is left as it is: owning a game on Steam doesn't say whether you're playing it
  return copy;
}

/** Add a Steam game to Shelfwise as a new video game, with its cover. */
export async function createFromSteam(appId: number, { withCover = true } = {}) {
  const prisma = await db();
  const game = await prisma.steamGame.findUnique({ where: { appId } });
  if (!game) throw new SteamError("That game isn't in the inbox");
  const cat = await prisma.category.findUnique({ where: { key: "video-game" } });
  if (!cat) throw new SteamError("The Video games category is missing");
  const title = game.name.replace(/[™®]/g, "").trim();
  const cover = withCover ? await downloadCover(steamCoverUrls(appId), STEAM_IMAGE_HOSTS).catch(() => null) : null;
  const work = await prisma.work.create({
    data: {
      categoryId: cat.id,
      title,
      sortTitle: sortTitleFor(title),
      slug: await uniqueSlug(prisma, title, null),
      cover,
      // No progress until you set one: time played on Steam doesn't say whether it's on the go
      status: null,
      editions: { create: { name: "Standard", isDefault: true } },
    },
  });
  await matchSteamGame(appId, work.id);
  return work;
}
