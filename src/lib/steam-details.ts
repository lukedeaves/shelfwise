import fs from "node:fs";
import type { PrismaClient } from "@/generated/prisma/client";
import { getJson, throttle, yearOf } from "@/lib/lookup/http";
import { steamCoverUrls, STEAM_IMAGE_HOSTS } from "@/lib/lookup/providers";
import { parseAttributes } from "@/lib/fields";
import { downloadCover } from "@/lib/uploads";

/**
 * A game's details from the Steam store (public, no key): developer, publisher,
 * genres, release date and description. Used by Look up, when Steam games are
 * added from the Inbox, by "Fill in from Steam" and by the background fill.
 */

export interface SteamDetails {
  appId: number;
  name: string;
  description: string | null;
  developers: string[];
  publishers: string[];
  genres: string[];
  /** As Steam shows it, e.g. "31 Aug, 2023" */
  releaseText: string | null;
  /** 2023-08-31, 2023-08 or 2023 when it can be read, otherwise null (e.g. "Coming soon") */
  releaseDate: string | null;
  headerImage: string | null;
}

type AppDetails = Record<
  string,
  {
    success?: boolean;
    data?: {
      name?: string;
      short_description?: string;
      developers?: string[];
      publishers?: string[];
      genres?: { description?: string }[];
      release_date?: { coming_soon?: boolean; date?: string };
      header_image?: string;
    };
  }
>;

export const decodeSteamText = (s: string) =>
  s
    .replace(/[™®]/g, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#(\d+);/g, (_m, n: string) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_m, n: string) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();

/** Steam lists these as genres, but they're about pricing or release stage, not the kind of game. */
const NOT_GENRES = new Set(["free to play", "early access"]);

const MONTHS: Record<string, number> = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 };
const pad = (n: number) => String(n).padStart(2, "0");

/** Steam's release date text as 2023-08-31 (or 2023-08, or 2023); null if it isn't a date. */
export function parseSteamDate(text: string | null | undefined): string | null {
  if (!text) return null;
  const s = text.toLowerCase().replace(/,/g, " ").replace(/\s+/g, " ").trim();
  const valid = (y: number, m: number, d: number) => {
    const date = new Date(Date.UTC(y, m - 1, d));
    return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
  };
  let m = s.match(/^(\d{1,2}) ([a-z]{3,9})\.? (\d{4})$/); // 31 aug 2023
  if (m && MONTHS[m[2].slice(0, 3)] && valid(+m[3], MONTHS[m[2].slice(0, 3)], +m[1])) return `${m[3]}-${pad(MONTHS[m[2].slice(0, 3)])}-${pad(+m[1])}`;
  m = s.match(/^([a-z]{3,9})\.? (\d{1,2}) (\d{4})$/); // aug 31 2023
  if (m && MONTHS[m[1].slice(0, 3)] && valid(+m[3], MONTHS[m[1].slice(0, 3)], +m[2])) return `${m[3]}-${pad(MONTHS[m[1].slice(0, 3)])}-${pad(+m[2])}`;
  m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m && valid(+m[1], +m[2], +m[3])) return s;
  m = s.match(/^([a-z]{3,9})\.? (\d{4})$/); // aug 2023
  if (m && MONTHS[m[1].slice(0, 3)]) return `${m[2]}-${pad(MONTHS[m[1].slice(0, 3)])}`;
  m = s.match(/^(\d{4})$/);
  return m ? m[1] : null;
}

/** For tests without going online: { "<app ID>": <appdetails "data"> } */
function sample(): Record<string, NonNullable<AppDetails[string]["data"]>> | null {
  const file = process.env.STEAM_DETAILS_SAMPLE_FILE;
  return file ? JSON.parse(fs.readFileSync(file, "utf-8")) : null;
}

/** null when Steam has no store page for the app (delisted, a tool, region-locked…). */
export async function steamAppDetails(appId: number): Promise<SteamDetails | null> {
  const saved = sample();
  let d: AppDetails[string]["data"];
  if (saved) d = saved[String(appId)];
  else {
    await throttle("steam-store", 1500); // the store allows about 200 requests every 5 minutes
    const data = await getJson<AppDetails>(`https://store.steampowered.com/api/appdetails?appids=${appId}&l=english&cc=gb`);
    d = data[String(appId)]?.success ? data[String(appId)].data : undefined;
  }
  if (!d?.name) return null;
  const list = (xs: (string | undefined)[] | undefined) => [...new Set((xs ?? []).map((x) => (x ? decodeSteamText(x) : "")).filter(Boolean))];
  const releaseText = d.release_date?.date?.trim() || null;
  return {
    appId,
    name: decodeSteamText(d.name),
    description: d.short_description ? decodeSteamText(d.short_description) || null : null,
    developers: list(d.developers),
    publishers: list(d.publishers),
    genres: list(d.genres?.map((g) => g.description)).filter((g) => !NOT_GENRES.has(g.toLowerCase())),
    releaseText,
    releaseDate: d.release_date?.coming_soon ? null : parseSteamDate(releaseText),
    headerImage: d.header_image ?? null,
  };
}

export const yearOfSteamDate = (d: SteamDetails) => (d.releaseDate ? Number(d.releaseDate.slice(0, 4)) : (yearOf(d.releaseText) ?? null));

const empty = (v: unknown) => v === undefined || v === null || v === "" || (Array.isArray(v) && v.length === 0);

/**
 * Fill in an item's missing details from the Steam store, for its Steam copies (or just
 * `appIds`). Only empty things are filled, never anything you've typed: developer,
 * publisher, genres, year, description and cover on the item, and each Steam edition's
 * release date. Marks each copy as looked up. Returns what was filled in, e.g.
 * ["developer", "release date"]. Network problems are thrown; a game Steam has no page
 * for is just marked.
 */
export async function fillFromSteam(prisma: PrismaClient, workId: string, { appIds }: { appIds?: number[] } = {}): Promise<string[]> {
  const work = await prisma.work.findUnique({
    where: { id: workId },
    include: {
      category: true,
      editions: { include: { copies: { where: { externalSource: "steam" }, orderBy: { createdAt: "asc" } } }, orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }] },
    },
  });
  if (!work) return [];
  const targets = work.editions.flatMap((e) =>
    e.copies
      .map((c) => ({ copy: c, edition: e, appId: Number(c.externalId) }))
      .filter((t) => Number.isInteger(t.appId) && t.appId > 0 && (!appIds || appIds.includes(t.appId))),
  );
  if (!targets.length) return [];

  // Everything from the network first, so the writes below happen together, on fresh data
  const details = new Map<number, SteamDetails | null>();
  for (const t of targets) if (!details.has(t.appId)) details.set(t.appId, await steamAppDetails(t.appId));
  const found = targets.map((t) => details.get(t.appId)).filter((d): d is SteamDetails => Boolean(d));
  const main = found[0];
  const cover =
    main && !work.cover
      ? await downloadCover([...steamCoverUrls(main.appId), ...(main.headerImage ? [main.headerImage] : [])], STEAM_IMAGE_HOSTS).catch(() => null)
      : null;

  // Each write only lands if the field is still empty, so an edit made meanwhile is never overwritten
  const filled = new Set<string>();
  const now = new Date();
  for (const t of targets) {
    const d = details.get(t.appId);
    if (d?.releaseDate) {
      const { count } = await prisma.edition.updateMany({ where: { id: t.edition.id, OR: [{ releaseDate: null }, { releaseDate: "" }] }, data: { releaseDate: d.releaseDate } });
      if (count) filled.add("release date");
    }
    await prisma.copy.update({ where: { id: t.copy.id }, data: { detailsFetchedAt: now } });
  }
  if (!main) return [];

  // The item's own details come from its main release where there's a choice
  const year = yearOfSteamDate(main);
  if (year && (await prisma.work.updateMany({ where: { id: workId, year: null }, data: { year } })).count) filled.add("year");
  if (main.description && (await prisma.work.updateMany({ where: { id: workId, OR: [{ description: null }, { description: "" }] }, data: { description: main.description } })).count) filled.add("description");
  if (cover && (await prisma.work.updateMany({ where: { id: workId, OR: [{ cover: null }, { cover: "" }] }, data: { cover } })).count) filled.add("cover");
  if (work.category.key === "video-game") {
    const fresh = await prisma.work.findUnique({ where: { id: workId }, select: { attributes: true } });
    const attributes = parseAttributes(fresh?.attributes ?? "{}");
    const before = filled.size;
    const set = (key: string, label: string, value: unknown) => {
      if (empty(attributes[key]) && !empty(value)) {
        attributes[key] = value as never;
        filled.add(label);
      }
    };
    set("b_developer", "developer", main.developers.join(", "));
    set("b_publisher", "publisher", main.publishers.join(", "));
    set("b_genres", "genres", main.genres);
    if (filled.size > before) await prisma.work.update({ where: { id: workId }, data: { attributes: JSON.stringify(attributes) } });
  }
  return [...filled];
}
