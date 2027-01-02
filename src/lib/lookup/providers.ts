import { getJson, throttle, yearOf } from "./http";
import { LookupError, type LookupCandidate, type Provider } from "./types";
import { steamAppDetails, yearOfSteamDate } from "@/lib/steam-details";

const decode = (s: string) =>
  s
    .replace(/[™®]/g, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();

const digits = (s: string) => s.replace(/[\s-]/g, "");

// ─── MusicBrainz + Cover Art Archive (CDs, vinyl…) ─────────────────────────

type MbArtistCredit = { name: string; joinphrase?: string }[];
type MbRelease = {
  id: string;
  title: string;
  date?: string;
  country?: string;
  barcode?: string;
  "artist-credit"?: MbArtistCredit;
  "label-info"?: { "catalog-number"?: string; label?: { name: string } }[];
  media?: { format?: string; "track-count"?: number; tracks?: { number?: string; title: string; length?: number }[] }[];
  "release-group"?: { id: string; title: string; "first-release-date"?: string; "primary-type"?: string };
};

const artistName = (ac?: MbArtistCredit) => (ac ?? []).map((a) => a.name + (a.joinphrase ?? "")).join("").trim();

const mbFormats = (r: MbRelease) => {
  const formats = (r.media ?? []).map((m) => m.format).filter(Boolean) as string[];
  const counts = new Map<string, number>();
  formats.forEach((f) => counts.set(f, (counts.get(f) ?? 0) + 1));
  return Array.from(counts, ([f, n]) => (n > 1 ? `${n}×${f}` : f)).join(" + ");
};

const MB = "https://musicbrainz.org/ws/2";

export const musicbrainz: Provider = {
  id: "musicbrainz",
  name: "MusicBrainz",
  categoryKeys: ["music"],
  setting: null,
  enabled: () => true,
  imageHosts: ["coverartarchive.org", "archive.org"],
  hint: "Artist and album, or the barcode",
  async search(query) {
    const q = query.trim();
    const isBarcode = /^\d{8,14}$/.test(digits(q));
    const lucene = isBarcode ? `barcode:${digits(q)}` : q;
    await throttle("musicbrainz", 1100);
    const data = await getJson<{ releases?: MbRelease[] }>(`${MB}/release/?query=${encodeURIComponent(lucene)}&limit=12&fmt=json`);
    return (data.releases ?? []).map(
      (r): LookupCandidate => ({
        id: r.id,
        title: r.title,
        year: yearOf(r.date),
        subtitle: [artistName(r["artist-credit"]), mbFormats(r), r.country].filter(Boolean).join(" · "),
        thumb: `https://coverartarchive.org/release/${r.id}/front-250`,
      }),
    );
  },
  async details(id) {
    if (!/^[0-9a-f-]{36}$/.test(id)) throw new LookupError("Unknown MusicBrainz release");
    await throttle("musicbrainz", 1100);
    const r = await getJson<MbRelease>(`${MB}/release/${id}?inc=artist-credits+labels+recordings+release-groups&fmt=json`);
    const rg = r["release-group"];
    const multiDisc = (r.media ?? []).length > 1;
    const tracks = (r.media ?? [])
      .flatMap((m, disc) =>
        (m.tracks ?? []).map((t) => {
          const len = t.length ? ` (${Math.floor(t.length / 60000)}:${String(Math.round((t.length % 60000) / 1000)).padStart(2, "0")})` : "";
          return `${multiDisc ? `${disc + 1}-` : ""}${t.number ?? ""}. ${t.title}${len}`;
        }),
      )
      .join("\n");
    const label = r["label-info"]?.[0];
    return {
      title: rg?.title ?? r.title,
      year: yearOf(rg?.["first-release-date"]) ?? yearOf(r.date),
      coverUrl: `https://coverartarchive.org/release/${r.id}/front-500`,
      coverFallbacks: rg ? [`https://coverartarchive.org/release-group/${rg.id}/front-500`] : [],
      attributes: { b_artist: artistName(r["artist-credit"]) || undefined, b_tracks: tracks || undefined },
      edition: {
        name: [mbFormats(r), r.country, yearOf(r.date)].filter(Boolean).join(", ") || "Release",
        releaseDate: r.date,
        attributes: { b_label: label?.label?.name || undefined },
      },
      sourceLabel: `MusicBrainz release ${r.id}`,
    };
  },
};

// ─── Open Library (books) ──────────────────────────────────────────────────

const OL = "https://openlibrary.org";
type OlDoc = { key: string; title: string; author_name?: string[]; first_publish_year?: number; cover_i?: number };
type OlEdition = {
  title: string;
  publishers?: string[];
  publish_date?: string;
  number_of_pages?: number;
  isbn_13?: string[];
  isbn_10?: string[];
  covers?: number[];
  works?: { key: string }[];
  physical_format?: string;
};
type OlWork = {
  title: string;
  description?: string | { value: string };
  covers?: number[];
  subjects?: string[];
  authors?: { author?: { key: string } }[];
  first_publish_date?: string;
};

const olCover = (id: number | undefined) => (id && id > 0 ? `https://covers.openlibrary.org/b/id/${id}-L.jpg` : undefined);

async function olAuthors(work: OlWork): Promise<string | undefined> {
  const keys = (work.authors ?? []).map((a) => a.author?.key).filter((k): k is string => Boolean(k && /^\/authors\/OL\d+A$/.test(k))).slice(0, 3);
  const names = await Promise.all(keys.map((k) => getJson<{ name?: string }>(`${OL}${k}.json`).then((a) => a.name).catch(() => undefined)));
  return names.filter(Boolean).join(", ") || undefined;
}

const olDescription = (d: OlWork["description"]) => (typeof d === "string" ? d : d?.value)?.trim().slice(0, 4000);

export const openlibrary: Provider = {
  id: "openlibrary",
  name: "Open Library",
  categoryKeys: ["book"],
  setting: null,
  enabled: () => true,
  imageHosts: ["openlibrary.org", "archive.org"],
  hint: "Title and author, or the ISBN",
  async search(query) {
    const q = digits(query.trim());
    if (/^(\d{9}[\dXx]|\d{13})$/.test(q)) {
      const ed = await getJson<OlEdition>(`${OL}/isbn/${q}.json`);
      return [{ id: `isbn:${q}`, title: ed.title, year: yearOf(ed.publish_date), subtitle: [ed.publishers?.[0], ed.physical_format].filter(Boolean).join(" · "), thumb: olCover(ed.covers?.[0])?.replace("-L.", "-M.") }];
    }
    const data = await getJson<{ docs?: OlDoc[] }>(
      `${OL}/search.json?q=${encodeURIComponent(query.trim())}&limit=12&fields=key,title,author_name,first_publish_year,cover_i`,
    );
    return (data.docs ?? [])
      .filter((d) => /^\/works\/OL\d+W$/.test(d.key))
      .map((d) => ({
        id: `work:${d.key}`,
        title: d.title,
        year: d.first_publish_year,
        subtitle: d.author_name?.slice(0, 2).join(", "),
        thumb: olCover(d.cover_i)?.replace("-L.", "-M."),
      }));
  },
  async details(id) {
    if (id.startsWith("isbn:")) {
      const isbn = id.slice(5);
      if (!/^(\d{9}[\dXx]|\d{13})$/.test(isbn)) throw new LookupError("Not an ISBN");
      const ed = await getJson<OlEdition>(`${OL}/isbn/${isbn}.json`);
      const workKey = ed.works?.[0]?.key;
      const work = workKey && /^\/works\/OL\d+W$/.test(workKey) ? await getJson<OlWork>(`${OL}${workKey}.json`).catch(() => null) : null;
      return {
        title: work?.title ?? ed.title,
        year: yearOf(work?.first_publish_date) ?? yearOf(ed.publish_date),
        description: olDescription(work?.description),
        coverUrl: olCover(ed.covers?.[0]) ?? olCover(work?.covers?.[0]),
        attributes: { b_author: work ? await olAuthors(work) : undefined, b_genres: work?.subjects?.slice(0, 5) },
        edition: {
          name: [ed.physical_format, ed.publishers?.[0], yearOf(ed.publish_date)].filter(Boolean).join(", ") || "Edition",
          releaseDate: ed.publish_date,
          isbn: ed.isbn_13?.[0] ?? ed.isbn_10?.[0] ?? isbn,
          attributes: { b_publisher: ed.publishers?.[0], b_pages: ed.number_of_pages },
        },
        sourceLabel: `Open Library ISBN ${isbn}`,
      };
    }
    const key = id.startsWith("work:") ? id.slice(5) : "";
    if (!/^\/works\/OL\d+W$/.test(key)) throw new LookupError("Unknown Open Library work");
    const work = await getJson<OlWork>(`${OL}${key}.json`);
    const search = await getJson<{ docs?: OlDoc[] }>(`${OL}/search.json?q=key:${encodeURIComponent(key)}&fields=first_publish_year&limit=1`).catch(() => ({ docs: [] as OlDoc[] }));
    return {
      title: work.title,
      year: search.docs?.[0]?.first_publish_year ?? yearOf(work.first_publish_date),
      description: olDescription(work.description),
      coverUrl: olCover(work.covers?.[0]),
      attributes: { b_author: await olAuthors(work), b_genres: work.subjects?.slice(0, 5) },
      sourceLabel: `Open Library ${key}`,
    };
  },
};

// ─── TMDB (films and TV) ───────────────────────────────────────────────────

/** TMDB_API_BASE is only for tests (a stand-in server); everyone else uses TMDB itself. */
const tmdbBase = () => (process.env.TMDB_API_BASE?.trim() || "https://api.themoviedb.org/3").replace(/\/$/, "");

/** The key as pasted into .env, tidied: quotes, a "Bearer " prefix or spaces are dropped. */
export function tmdbKey(): string {
  return (process.env.TMDB_API_KEY ?? "")
    .trim()
    .replace(/^["']|["']$/g, "")
    .replace(/^Bearer\s+/i, "")
    .replace(/\s+/g, "");
}

async function tmdbFetch<T>(path: string): Promise<T> {
  const key = tmdbKey();
  if (!key) throw new LookupError("TMDB isn't set up. Add TMDB_API_KEY to .env and restart Shelfwise.");
  // Accepts either the short "API key" (32 characters) or the long "API Read Access Token"
  const sep = path.includes("?") ? "&" : "?";
  try {
    return key.length > 60
      ? await getJson<T>(`${tmdbBase()}${path}`, { headers: { Authorization: `Bearer ${key}` } })
      : await getJson<T>(`${tmdbBase()}${path}${sep}api_key=${encodeURIComponent(key)}`);
  } catch (err) {
    if (err instanceof LookupError && /refused/.test(err.message)) {
      throw new LookupError(
        "TMDB didn't accept the key. In .env, TMDB_API_KEY should be the “API Key” or the “API Read Access Token” from themoviedb.org → Settings → API, then restart Shelfwise.",
      );
    }
    throw err;
  }
}

type TmdbResult = { id: number; media_type?: string; title?: string; name?: string; release_date?: string; first_air_date?: string; poster_path?: string | null };
type TmdbCredits = { cast?: { name: string }[]; crew?: { job: string; name: string }[] };
type TmdbMovie = { title: string; release_date?: string; overview?: string; runtime?: number; genres?: { name: string }[]; poster_path?: string | null; credits?: TmdbCredits };
type TmdbTv = {
  name: string;
  first_air_date?: string;
  overview?: string;
  number_of_seasons?: number;
  episode_run_time?: number[];
  genres?: { name: string }[];
  created_by?: { name: string }[];
  poster_path?: string | null;
  credits?: TmdbCredits;
  /** The cast across every season, ordered by how many episodes each appears in */
  aggregate_credits?: { cast?: { name: string; total_episode_count?: number }[] };
  last_episode_to_air?: { runtime?: number | null } | null;
};

/** TMDB files documentaries as a genre; Shelfwise has them as a type. */
const tmdbType = (genres: { name: string }[] | undefined, otherwise: string) => (genres?.some((g) => g.name === "Documentary") ? "documentary" : otherwise);

const poster = (p: string | null | undefined, size = "w500") => (p ? `https://image.tmdb.org/t/p/${size}${p}` : undefined);

export const tmdb: Provider = {
  id: "tmdb",
  name: "TMDB",
  categoryKeys: ["film-tv"],
  setting: "TMDB_API_KEY",
  enabled: () => Boolean(tmdbKey()),
  imageHosts: ["image.tmdb.org"],
  hint: "Film or TV series title",
  attribution: "This product uses the TMDB API but is not endorsed or certified by TMDB.",
  async search(query) {
    const data = await tmdbFetch<{ results?: TmdbResult[] }>(`/search/multi?query=${encodeURIComponent(query.trim())}&include_adult=false&language=en-GB`);
    return (data.results ?? [])
      .filter((r) => r.media_type === "movie" || r.media_type === "tv")
      .slice(0, 12)
      .map((r) => ({
        id: `${r.media_type}:${r.id}`,
        title: r.title ?? r.name ?? "Untitled",
        year: yearOf(r.release_date ?? r.first_air_date),
        subtitle: r.media_type === "tv" ? "TV series" : "Film",
        thumb: poster(r.poster_path, "w185"),
      }));
  },
  async details(id) {
    const m = id.match(/^(movie|tv):(\d+)$/);
    if (!m) throw new LookupError("Unknown TMDB id");
    if (m[1] === "movie") {
      const d = await tmdbFetch<TmdbMovie>(`/movie/${m[2]}?append_to_response=credits&language=en-GB`);
      return {
        title: d.title,
        year: yearOf(d.release_date),
        description: d.overview || undefined,
        coverUrl: poster(d.poster_path),
        attributes: {
          b_type: tmdbType(d.genres, "film"),
          b_director: d.credits?.crew?.filter((c) => c.job === "Director").map((c) => c.name).join(", ") || undefined,
          b_cast: d.credits?.cast?.slice(0, 8).map((c) => c.name),
          b_runtime: d.runtime || undefined,
          b_genres: d.genres?.map((g) => g.name),
        },
        sourceLabel: `TMDB film ${m[2]}`,
      };
    }
    const d = await tmdbFetch<TmdbTv>(`/tv/${m[2]}?append_to_response=aggregate_credits,credits&language=en-GB`);
    const cast = d.aggregate_credits?.cast?.length ? d.aggregate_credits.cast : d.credits?.cast;
    return {
      title: d.name,
      year: yearOf(d.first_air_date),
      description: d.overview || undefined,
      coverUrl: poster(d.poster_path),
      attributes: {
        b_type: tmdbType(d.genres, "tv-series"),
        b_director: d.created_by?.map((c) => c.name).join(", ") || undefined,
        b_cast: cast?.slice(0, 8).map((c) => c.name),
        // TMDB has stopped filling episode_run_time for many series; the latest episode's length is the fallback
        b_runtime: d.episode_run_time?.[0] || d.last_episode_to_air?.runtime || undefined,
        b_seasons: d.number_of_seasons || undefined,
        b_genres: d.genres?.map((g) => g.name),
      },
      sourceLabel: `TMDB TV ${m[2]}`,
    };
  },
};

// ─── Steam Store (video games; no key needed) ──────────────────────────────

type SteamSearch = { items?: { id: number; name: string; tiny_image?: string; type?: string }[] };

export function steamCoverUrls(appId: number | string): string[] {
  return [
    `https://shared.cloudflare.steamstatic.com/store_item_assets/steam/apps/${appId}/library_600x900_2x.jpg`,
    `https://shared.cloudflare.steamstatic.com/store_item_assets/steam/apps/${appId}/library_600x900.jpg`,
    `https://cdn.cloudflare.steamstatic.com/steam/apps/${appId}/library_600x900.jpg`,
    `https://shared.cloudflare.steamstatic.com/store_item_assets/steam/apps/${appId}/header.jpg`,
    `https://cdn.cloudflare.steamstatic.com/steam/apps/${appId}/header.jpg`,
  ];
}

export const STEAM_IMAGE_HOSTS = ["steamstatic.com", "steampowered.com", "akamaihd.net"];

export const steamStore: Provider = {
  id: "steam-store",
  name: "Steam Store",
  categoryKeys: ["video-game"],
  setting: null,
  enabled: () => true,
  imageHosts: STEAM_IMAGE_HOSTS,
  hint: "Game title (finds games sold on Steam)",
  async search(query) {
    const data = await getJson<SteamSearch>(
      `https://store.steampowered.com/api/storesearch/?term=${encodeURIComponent(query.trim())}&l=english&cc=GB`,
    );
    return (data.items ?? [])
      .filter((i) => !i.type || i.type === "app")
      .slice(0, 12)
      .map((i) => ({ id: String(i.id), title: decode(i.name), subtitle: "Steam", thumb: i.tiny_image }));
  },
  async details(id) {
    if (!/^\d{1,10}$/.test(id)) throw new LookupError("Unknown Steam app");
    const d = await steamAppDetails(Number(id));
    if (!d) throw new LookupError("Steam has no details for that game");
    const urls = steamCoverUrls(id);
    return {
      title: d.name,
      year: yearOfSteamDate(d) ?? undefined,
      description: d.description ?? undefined,
      coverUrl: urls[0],
      coverFallbacks: [...urls.slice(1), ...(d.headerImage ? [d.headerImage] : [])],
      attributes: {
        b_developer: d.developers.join(", ") || undefined,
        b_publisher: d.publishers.join(", ") || undefined,
        b_genres: d.genres.length ? d.genres : undefined,
      },
      edition: d.releaseDate ? { releaseDate: d.releaseDate } : undefined,
      sourceLabel: `Steam app ${id}`,
    };
  },
};

// ─── IGDB (video games on every platform; a free Twitch developer app) ──────

/** IGDB_API_BASE and IGDB_TOKEN_URL are only for tests (a stand-in server). */
const igdbBase = () => (process.env.IGDB_API_BASE?.trim() || "https://api.igdb.com/v4").replace(/\/$/, "");
const igdbTokenUrl = () => process.env.IGDB_TOKEN_URL?.trim() || "https://id.twitch.tv/oauth2/token";
const igdbCreds = () => ({ id: process.env.IGDB_CLIENT_ID?.trim() ?? "", secret: process.env.IGDB_CLIENT_SECRET?.trim() ?? "" });
const IGDB_REFUSED = "IGDB didn't accept the Client ID and Secret. In .env, IGDB_CLIENT_ID and IGDB_CLIENT_SECRET should come from your app at dev.twitch.tv/console, then restart Shelfwise.";

// The access token lasts about two months; kept on globalThis so every route shares it
const igdbStore = globalThis as unknown as { __igdbToken?: { token: string; expires: number } };

async function igdbToken(renew = false): Promise<string> {
  const saved = igdbStore.__igdbToken;
  if (!renew && saved && saved.expires > Date.now() + 60_000) return saved.token;
  const { id, secret } = igdbCreds();
  const url = `${igdbTokenUrl()}?client_id=${encodeURIComponent(id)}&client_secret=${encodeURIComponent(secret)}&grant_type=client_credentials`;
  let data: { access_token?: string; expires_in?: number };
  try {
    data = await getJson(url, { method: "POST" }, 1);
  } catch (err) {
    // Twitch answers a wrong ID with 400 and a wrong secret with 403
    if (err instanceof LookupError && (/refused/.test(err.message) || /\(400\)/.test(err.message))) throw new LookupError(IGDB_REFUSED);
    throw err;
  }
  if (!data.access_token) throw new LookupError(IGDB_REFUSED);
  igdbStore.__igdbToken = { token: data.access_token, expires: Date.now() + (data.expires_in ?? 3600) * 1000 };
  return data.access_token;
}

async function igdbQuery<T>(endpoint: string, query: string): Promise<T> {
  await throttle("igdb", 260); // IGDB allows 4 requests a second
  const run = async (token: string) =>
    getJson<T>(`${igdbBase()}/${endpoint}`, { method: "POST", headers: { "Client-ID": igdbCreds().id, Authorization: `Bearer ${token}`, "Content-Type": "text/plain" }, body: query }, 2);
  try {
    return await run(await igdbToken());
  } catch (err) {
    // The token may have been withdrawn early: get a new one and try once more
    if (err instanceof LookupError && /refused/.test(err.message)) {
      try {
        return await run(await igdbToken(true));
      } catch (again) {
        if (again instanceof LookupError && /refused/.test(again.message)) throw new LookupError(IGDB_REFUSED);
        throw again;
      }
    }
    throw err;
  }
}

type IgdbGame = {
  id: number;
  name: string;
  summary?: string;
  first_release_date?: number;
  cover?: { image_id?: string };
  platforms?: { name?: string; abbreviation?: string }[];
  genres?: { name: string }[];
  involved_companies?: { developer?: boolean; publisher?: boolean; company?: { name?: string } }[];
};

const igdbImage = (imageId: string | undefined, size: string) => (imageId ? `https://images.igdb.com/igdb/image/upload/${size}/${imageId}.jpg` : undefined);
const igdbDate = (unix: number | undefined) => (unix ? new Date(unix * 1000).toISOString().slice(0, 10) : undefined);
/** Text inside an IGDB query string */
const igdbText = (s: string) => s.replace(/["\\]/g, " ").trim();

export const igdb: Provider = {
  id: "igdb",
  name: "IGDB",
  categoryKeys: ["video-game"],
  setting: "IGDB_CLIENT_ID and IGDB_CLIENT_SECRET",
  enabled: () => Boolean(igdbCreds().id && igdbCreds().secret),
  imageHosts: ["images.igdb.com"],
  hint: "Game title, any platform",
  attribution: "Game details from IGDB.com.",
  async search(query) {
    const games = await igdbQuery<IgdbGame[]>(
      "games",
      `search "${igdbText(query)}"; fields name,first_release_date,cover.image_id,platforms.abbreviation,platforms.name; where version_parent = null; limit 12;`,
    );
    return games.map((g) => ({
      id: String(g.id),
      title: g.name,
      year: g.first_release_date ? new Date(g.first_release_date * 1000).getUTCFullYear() : undefined,
      subtitle: (g.platforms ?? []).map((p) => p.abbreviation || p.name).filter(Boolean).slice(0, 5).join(", ") || undefined,
      thumb: igdbImage(g.cover?.image_id, "t_cover_small"),
    }));
  },
  async details(id) {
    if (!/^\d+$/.test(id)) throw new LookupError("Unknown IGDB id");
    const [g] = await igdbQuery<IgdbGame[]>(
      "games",
      `fields name,summary,first_release_date,cover.image_id,genres.name,involved_companies.developer,involved_companies.publisher,involved_companies.company.name; where id = ${id};`,
    );
    if (!g) throw new LookupError("Not found");
    const companies = (role: "developer" | "publisher") => [...new Set((g.involved_companies ?? []).filter((c) => c[role] && c.company?.name).map((c) => c.company!.name!))].join(", ") || undefined;
    const date = igdbDate(g.first_release_date);
    return {
      title: g.name,
      year: date ? Number(date.slice(0, 4)) : undefined,
      description: g.summary || undefined,
      coverUrl: igdbImage(g.cover?.image_id, "t_cover_big_2x"),
      coverFallbacks: [igdbImage(g.cover?.image_id, "t_cover_big")].filter((u): u is string => Boolean(u)),
      attributes: { b_developer: companies("developer"), b_publisher: companies("publisher"), b_genres: g.genres?.map((x) => x.name) },
      edition: date ? { releaseDate: date } : undefined,
      sourceLabel: `IGDB game ${id}`,
    };
  },
};

export const PROVIDERS: Provider[] = [steamStore, igdb, tmdb, musicbrainz, openlibrary];

export function getProvider(id: string): Provider | undefined {
  return PROVIDERS.find((p) => p.id === id);
}

export function enabledProviders(): { id: string; name: string; categoryKeys: string[] }[] {
  return PROVIDERS.filter((p) => p.enabled()).map((p) => ({ id: p.id, name: p.name, categoryKeys: p.categoryKeys }));
}
