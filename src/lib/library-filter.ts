import type { LibraryWork } from "@/lib/collection";
import type { CategoryInfo, Lists } from "@/lib/types";
import { isFilterable, matchesFilter, type FieldDef } from "@/lib/fields";

export type SearchParams = Record<string, string | string[] | undefined>;

export interface LibraryQuery {
  q: string;
  cat: string; // category slug or ""
  status: string;
  /** "all" is the default: owned and wanted. "seen" is neither (watched at the cinema, borrowed…). */
  own: "all" | "owned" | "wanted" | "seen" | "everything";
  platform: string;
  storefront: string;
  format: string;
  location: string;
  loan: boolean;
  fav: boolean;
  sort: "title" | "added" | "year" | "played" | "rating" | "hours";
  view: "grid" | "table" | "list";
  fields: Record<string, string>; // field key -> filter value
}

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export function parseQuery(sp: SearchParams): LibraryQuery {
  const own = first(sp.own);
  const sort = first(sp.sort);
  const view = first(sp.view);
  const fields: Record<string, string> = {};
  for (const [k, v] of Object.entries(sp)) {
    if (k.startsWith("f.") && first(v)) fields[k.slice(2)] = first(v);
  }
  return {
    q: first(sp.q).trim(),
    cat: first(sp.cat),
    status: first(sp.status),
    own: own === "owned" || own === "wanted" || own === "seen" || own === "everything" ? own : own === "not-owned" ? "seen" : "all",
    platform: first(sp.platform),
    storefront: first(sp.storefront),
    format: first(sp.format),
    location: first(sp.location),
    loan: first(sp.loan) === "1",
    fav: first(sp.fav) === "1",
    sort: (["title", "added", "year", "played", "rating", "hours"].includes(sort) ? sort : "title") as LibraryQuery["sort"],
    // "copies" was the List view's old name
    view: (view === "copies" ? "list" : ["grid", "table", "list"].includes(view) ? view : "grid") as LibraryQuery["view"],
    fields,
  };
}

export function isOwned(w: LibraryWork): boolean {
  return w.copies.length > 0 || w.ownedVia.length > 0;
}

/** Whether a work belongs under an ownership choice. The default shows what you own or want. */
export function matchesOwnership(w: LibraryWork, own: LibraryQuery["own"]): boolean {
  if (own === "everything") return true;
  if (own === "owned") return isOwned(w);
  if (own === "wanted") return w.wanted;
  if (own === "seen") return !isOwned(w) && !w.wanted;
  return isOwned(w) || w.wanted;
}

/** Filterable fields for the selected category (built-in and yours). */
export function filterFields(cat: CategoryInfo | undefined): FieldDef[] {
  return cat ? cat.fields.filter(isFilterable) : [];
}

export function applyQuery(works: LibraryWork[], query: LibraryQuery, categories: CategoryInfo[], lists: Lists): LibraryWork[] {
  const cat = categories.find((c) => c.slug === query.cat);
  // Archived categories are already excluded. Everything (no category chosen) leaves out
  // categories switched out of it, like furniture, unless you're searching.
  const visibleCats = new Set(categories.filter((c) => cat || query.q || c.inEverything).map((c) => c.id));
  const nameOf = (list: { id: string; name: string }[], id: string) => list.find((e) => e.id === id)?.name;
  const platform = query.platform && nameOf(lists.platforms, query.platform);
  const storefront = query.storefront && nameOf(lists.storefronts, query.storefront);
  const format = query.format && nameOf(lists.formats, query.format);
  const location = query.location && nameOf(lists.locations, query.location);
  const words = query.q.toLowerCase().split(/\s+/).filter(Boolean);
  const fieldDefs = filterFields(cat);

  const out = works.filter((w) => {
    if (!visibleCats.has(w.categoryId)) return false;
    if (cat && w.categoryId !== cat.id) return false;
    if (words.length && !words.every((word) => w.searchText.includes(word))) return false;
    if (query.status === "none" ? w.status : query.status && w.status !== query.status) return false;
    if (!matchesOwnership(w, query.own)) return false;
    if (query.fav && !w.favourite) return false;
    if (platform && !w.copies.some((c) => c.platform === platform)) return false;
    if (storefront && !w.copies.some((c) => c.storefront === storefront)) return false;
    if (format && !w.copies.some((c) => c.format === format)) return false;
    if (location && !w.copies.some((c) => c.location === location)) return false;
    if (query.loan && !w.copies.some((c) => c.onLoanTo)) return false;
    for (const [key, value] of Object.entries(query.fields)) {
      const def = fieldDefs.find((d) => d.key === key);
      if (!def) continue;
      const values =
        def.level === "work" ? [w.attributes[key]] : def.level === "edition" ? w.editionAttributes.map((a) => a[key]) : w.copies.map((c) => c.attributes[key]);
      if (!values.some((v) => matchesFilter(def, v, value))) return false;
    }
    return true;
  });

  const byTitle = (a: LibraryWork, b: LibraryWork) => a.sortTitle.localeCompare(b.sortTitle, "en-GB", { numeric: true });
  const sorters: Record<LibraryQuery["sort"], (a: LibraryWork, b: LibraryWork) => number> = {
    title: byTitle,
    added: (a, b) => b.createdAt.localeCompare(a.createdAt) || byTitle(a, b),
    year: (a, b) => (b.year ?? -1) - (a.year ?? -1) || byTitle(a, b),
    played: (a, b) => (b.lastActivity ?? "").localeCompare(a.lastActivity ?? "") || byTitle(a, b),
    rating: (a, b) => (b.rating ?? 0) - (a.rating ?? 0) || byTitle(a, b),
    hours: (a, b) => b.hours - a.hours || byTitle(a, b),
  };
  return out.sort(sorters[query.sort]);
}

/** Build a library URL from the current query with some values changed. */
export function libraryHref(query: LibraryQuery, changes: Partial<Record<string, string | null>>): string {
  const params = new URLSearchParams();
  const base: Record<string, string> = {
    q: query.q,
    cat: query.cat,
    status: query.status,
    own: query.own === "all" ? "" : query.own,
    platform: query.platform,
    storefront: query.storefront,
    format: query.format,
    location: query.location,
    loan: query.loan ? "1" : "",
    fav: query.fav ? "1" : "",
    sort: query.sort === "title" ? "" : query.sort,
    view: query.view === "grid" ? "" : query.view,
  };
  for (const [k, v] of Object.entries(query.fields)) base[`f.${k}`] = v;
  for (const [k, v] of Object.entries(changes)) base[k] = v ?? "";
  // Switching category clears that category's field filters
  if ("cat" in changes) for (const k of Object.keys(base)) if (k.startsWith("f.")) delete base[k];
  for (const [k, v] of Object.entries(base)) if (v) params.set(k, v);
  const s = params.toString();
  return s ? `/?${s}` : "/";
}
