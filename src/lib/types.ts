import type { CoverShape } from "@/lib/kinds";
import type { FieldDef, FieldLevel } from "@/lib/fields";

// Shared types and helpers, safe for client components.

/** Everything a page or form needs to know about a category. Safe to pass to client components. */
export interface CategoryInfo {
  id: string;
  key: string | null;
  builtin: boolean;
  name: string;
  singular: string;
  slug: string;
  icon: string;
  color: string;
  coverShape: CoverShape;
  position: number;
  archived: boolean;
  hasEditions: boolean;
  hasSeries: boolean;
  hasActivity: boolean;
  hasStatus: boolean;
  /** Shown in the library's Everything view. Off for things like furniture, which keep their own tab. */
  inEverything: boolean;
  /** Past tense, e.g. "played", "worn". */
  verb: string;
  /** Button wording, e.g. "Play", "Log". */
  verbNow: string;
  tracksHours: boolean;
  /** Built-in fields first, then yours in your order. Includes archived ones (flagged). */
  fields: FieldDef[];
}

export function activeFields(cat: CategoryInfo, level: FieldLevel): FieldDef[] {
  return cat.fields.filter((f) => !f.archived && f.level === level);
}

/** Lookup lists, each entry with the category ids it applies to. */
export interface ListEntry {
  id: string;
  name: string;
  categories: string[];
  physical?: boolean;
}

export interface Lists {
  platforms: ListEntry[];
  storefronts: ListEntry[];
  formats: ListEntry[];
  locations: ListEntry[];
}

/** Entries of a list that apply to a category. Locations apply everywhere. */
export function forCategory(list: ListEntry[], categoryId: string): ListEntry[] {
  return list.filter((e) => e.categories.includes(categoryId));
}
