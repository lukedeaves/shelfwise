import { LookupError } from "./types";

export function userAgent(): string {
  // MusicBrainz asks clients to identify themselves. LOOKUP_CONTACT lets you add
  // a contact (an email or URL) if you want to; nothing personal is sent otherwise.
  const contact = process.env.LOOKUP_CONTACT?.trim();
  return `Shelfwise/0.1 (${contact || "self-hosted home collection app"})`;
}

export async function getJson<T>(url: string, init: RequestInit = {}, retries = 3): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      ...init,
      headers: { Accept: "application/json", "User-Agent": userAgent(), ...(init.headers ?? {}) },
      signal: AbortSignal.timeout(15000),
      cache: "no-store",
    });
  } catch {
    throw new LookupError("Couldn't reach the lookup service. Is the machine running Shelfwise online?");
  }
  if (res.status === 401 || res.status === 403) throw new LookupError("The lookup service refused the request. Check the key in .env.");
  if (res.status === 404) throw new LookupError("Not found");
  if (res.status === 429 || res.status === 503) {
    if (retries > 0) {
      // Busy services (MusicBrainz sheds search load) say when to try again
      const after = Math.min(Math.max(Number(res.headers.get("retry-after")) || 1, 1), 5);
      await new Promise((r) => setTimeout(r, after * 1000 + Math.random() * 500));
      return getJson<T>(url, init, retries - 1);
    }
    throw new LookupError("The lookup service is busy. Try again in a moment.");
  }
  if (!res.ok) throw new LookupError(`The lookup service returned an error (${res.status}).`);
  return (await res.json()) as T;
}

/**
 * Per-service spacing between requests (MusicBrainz allows one a second).
 * Kept on globalThis so every route shares the same clock.
 */
const store = globalThis as unknown as { __lookupThrottle?: Map<string, number> };
const lastCall = (store.__lookupThrottle ??= new Map<string, number>());
export async function throttle(key: string, gapMs: number): Promise<void> {
  const now = Date.now();
  const next = Math.max(now, (lastCall.get(key) ?? 0) + gapMs);
  lastCall.set(key, next);
  if (next > now) await new Promise((r) => setTimeout(r, next - now));
}

export function yearOf(s: string | undefined | null): number | undefined {
  const m = s?.match(/\b(1[89]\d\d|20\d\d)\b/);
  return m ? Number(m[1]) : undefined;
}

export function hostAllowed(url: string, hosts: string[]): boolean {
  try {
    const u = new URL(url);
    if (u.protocol !== "https:" && u.protocol !== "http:") return false;
    return hosts.some((h) => u.hostname === h || u.hostname.endsWith(`.${h}`));
  } catch {
    return false;
  }
}

const IMAGE_TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif" };

/**
 * Fetch an image from an allowed host, following up to 4 redirects and checking
 * every hop against the allow-list. Returns null if missing or not an image.
 */
export async function fetchImage(url: string, hosts: string[], maxBytes = 10 * 1024 * 1024): Promise<{ data: Buffer; ext: string; type: string } | null> {
  let current = url;
  for (let hop = 0; hop < 5; hop++) {
    if (!hostAllowed(current, hosts)) return null;
    let res: Response;
    try {
      res = await fetch(current, { redirect: "manual", headers: { "User-Agent": userAgent() }, signal: AbortSignal.timeout(20000), cache: "no-store" });
    } catch {
      return null;
    }
    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get("location");
      if (!loc) return null;
      current = new URL(loc, current).toString();
      continue;
    }
    if (!res.ok) return null;
    const type = (res.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
    const ext = IMAGE_TYPES[type];
    if (!ext) return null;
    const len = Number(res.headers.get("content-length") ?? 0);
    if (len > maxBytes) return null;
    const data = Buffer.from(await res.arrayBuffer());
    if (data.length > maxBytes || data.length < 200) return null;
    return { data, ext, type };
  }
  return null;
}
