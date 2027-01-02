import fs from "node:fs";
import { getJson, throttle } from "@/lib/lookup/http";

/**
 * The DLC Steam's store lists for a game. Steam's Web API can't say which DLC you own
 * (only a DLC's publisher can ask that), so the list is offered for you to tick.
 * Both store calls are public: no key needed.
 */

export type AddOnKind = "dlc" | "expansion" | "soundtrack" | "other";

export interface SteamDlc {
  appId: number;
  name: string;
  kind: AddOnKind;
  /** The game it was listed under (a game can have a Steam copy for each release). */
  forAppId: number;
}

type Listed = { appid: number; name?: string; type?: number };

// Store item types: 4 is DLC, 11 is music (soundtracks)
const kindOf = (type: number | undefined): AddOnKind => (type === 11 ? "soundtrack" : type === 4 || type === undefined ? "dlc" : "other");

/** For tests without going online: { "<game app ID>": [{ appid, name, type }] } */
function sample(): Record<string, Listed[]> | null {
  const file = process.env.STEAM_STORE_SAMPLE_FILE;
  return file ? JSON.parse(fs.readFileSync(file, "utf-8")) : null;
}

async function dlcIds(appId: number): Promise<number[]> {
  await throttle("steam-store", 1500); // the store allows about 200 requests every 5 minutes
  const data = await getJson<Record<string, { success?: boolean; data?: { dlc?: number[] } }>>(`https://store.steampowered.com/api/appdetails?appids=${appId}&filters=basic`);
  const entry = data[String(appId)];
  return entry?.success && Array.isArray(entry.data?.dlc) ? entry.data.dlc.filter(Number.isInteger) : [];
}

async function names(ids: number[]): Promise<Listed[]> {
  const out: Listed[] = [];
  for (let i = 0; i < ids.length; i += 50) {
    const input = { ids: ids.slice(i, i + 50).map((appid) => ({ appid })), context: { language: "english", country_code: "GB" }, data_request: {} };
    const data = await getJson<{ response?: { store_items?: { appid?: number; name?: string; type?: number; success?: number }[] } }>(
      `https://api.steampowered.com/IStoreBrowseService/GetItems/v1/?input_json=${encodeURIComponent(JSON.stringify(input))}`,
    );
    for (const item of data.response?.store_items ?? []) if (item.appid && item.name && item.success === 1) out.push({ appid: item.appid, name: item.name, type: item.type });
  }
  return out;
}

/** Every DLC and soundtrack listed for these games, by name. At most 300 per game. */
export async function steamDlcFor(appIds: number[]): Promise<SteamDlc[]> {
  const saved = sample();
  const found = new Map<number, SteamDlc>();
  for (const forAppId of [...new Set(appIds)]) {
    const listed = saved ? (saved[String(forAppId)] ?? []) : await names((await dlcIds(forAppId)).slice(0, 300));
    for (const l of listed) {
      if (!found.has(l.appid) && l.name) found.set(l.appid, { appId: l.appid, name: l.name.replace(/[™®]/g, "").trim(), kind: kindOf(l.type), forAppId });
    }
  }
  return [...found.values()].sort((a, b) => (a.kind === b.kind ? a.name.localeCompare(b.name) : a.kind === "dlc" ? -1 : b.kind === "dlc" ? 1 : a.kind.localeCompare(b.kind)));
}
