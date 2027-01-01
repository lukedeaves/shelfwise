import type { BuiltinKey } from "@/lib/kinds";

export interface LookupCandidate {
  id: string;
  title: string;
  year?: number;
  /** e.g. artist, author, "TV series" */
  subtitle?: string;
  /** Remote thumbnail; shown through /api/lookup/image so the browser never contacts the service. */
  thumb?: string;
}

export interface LookupDetail {
  title: string;
  year?: number;
  description?: string;
  coverUrl?: string;
  /** Extra cover URLs to try, in order, if the first is missing. */
  coverFallbacks?: string[];
  /** Values for built-in fields (keys like "b_director"). */
  attributes: Record<string, unknown>;
  edition?: {
    name?: string;
    releaseDate?: string;
    barcode?: string;
    isbn?: string;
    catalogueNumber?: string;
    attributes?: Record<string, unknown>;
  };
  /** Shown to you for reference, e.g. "MusicBrainz release 1234". */
  sourceLabel?: string;
}

export interface Provider {
  id: string;
  name: string;
  categoryKeys: BuiltinKey[];
  /** What to set in .env to switch it on, or null if it needs nothing. */
  setting: string | null;
  enabled(): boolean;
  /** Hosts images may be downloaded from (exact host or a parent domain). */
  imageHosts: string[];
  /** Placeholder for the search box. */
  hint: string;
  search(query: string): Promise<LookupCandidate[]>;
  details(id: string): Promise<LookupDetail>;
  /** Credit that must be shown when this provider is used. */
  attribution?: string;
}

export class LookupError extends Error {}
