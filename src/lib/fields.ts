/**
 * Field definitions and values. Used on both server and client, so no server-only imports.
 *
 * Values are stored in the `attributes` JSON of a work, edition or copy, keyed
 * by the field's fixed `key`. Renaming a field's label, or a pick-list option's
 * label, therefore never touches the stored data. Archived fields keep their
 * values; they are just hidden until the field is restored.
 */

export const FIELD_TYPES = [
  { value: "text", label: "Text" },
  { value: "longtext", label: "Long text" },
  { value: "number", label: "Number" },
  { value: "date", label: "Date" },
  { value: "money", label: "Money" },
  { value: "boolean", label: "Yes / no" },
  { value: "select", label: "Pick-list (one)" },
  { value: "multiselect", label: "Pick-list (several)" },
  { value: "tags", label: "Tags" },
] as const;

export type FieldType = (typeof FIELD_TYPES)[number]["value"];
export type FieldLevel = "work" | "edition" | "copy";

export interface FieldOption {
  id: string;
  label: string;
}

export interface FieldDef {
  id: string;
  key: string;
  label: string;
  type: FieldType;
  level: FieldLevel;
  options: FieldOption[];
  required: boolean;
  archived: boolean;
  builtin: boolean;
}

export type Attributes = Record<string, unknown>;

export function isFieldType(v: unknown): v is FieldType {
  return FIELD_TYPES.some((t) => t.value === v);
}

export function parseJson<T>(json: string | null | undefined, fallback: T): T {
  if (!json) return fallback;
  try {
    return JSON.parse(json) as T;
  } catch {
    return fallback;
  }
}

export function parseAttributes(json: string | null | undefined): Attributes {
  const v = parseJson<unknown>(json, {});
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Attributes) : {};
}

function isEmpty(v: unknown): boolean {
  return v === undefined || v === null || v === "" || (Array.isArray(v) && v.length === 0);
}

/** Normalise one submitted value. Returns undefined for "no value", or throws a message. */
function normalise(def: FieldDef, raw: unknown): unknown {
  if (isEmpty(raw)) return undefined;
  switch (def.type) {
    case "text":
    case "longtext": {
      const s = String(raw).trim();
      return s === "" ? undefined : s.slice(0, def.type === "text" ? 500 : 20000);
    }
    case "number": {
      const n = typeof raw === "number" ? raw : Number(String(raw).trim());
      if (!Number.isFinite(n)) throw `${def.label} must be a number`;
      return n;
    }
    case "money": {
      // Stored in minor units (pence). Accepts a number of minor units.
      const n = typeof raw === "number" ? raw : Number(String(raw).trim());
      if (!Number.isFinite(n)) throw `${def.label} must be an amount`;
      return Math.round(n);
    }
    case "date": {
      const s = String(raw).trim();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) throw `${def.label} must be a date`;
      return s;
    }
    case "boolean":
      return raw === true || raw === "true" || raw === "yes" || raw === 1;
    case "select": {
      const id = String(raw);
      if (!def.options.some((o) => o.id === id)) throw `${def.label}: unknown option`;
      return id;
    }
    case "multiselect": {
      const ids = (Array.isArray(raw) ? raw : [raw]).map(String);
      const valid = ids.filter((id) => def.options.some((o) => o.id === id));
      if (valid.length !== ids.length) throw `${def.label}: unknown option`;
      return valid.length ? Array.from(new Set(valid)) : undefined;
    }
    case "tags": {
      const list = (Array.isArray(raw) ? raw : String(raw).split(","))
        .map((t) => String(t).trim())
        .filter(Boolean)
        .map((t) => t.slice(0, 100));
      return list.length ? Array.from(new Set(list)) : undefined;
    }
  }
}

/**
 * Merge submitted values for the given fields into existing attributes.
 * Only keys of the active fields at this level are touched; archived fields and
 * anything else already stored are kept as they are.
 */
export function mergeAttributes(
  defs: FieldDef[],
  level: FieldLevel,
  existing: Attributes,
  submitted: unknown,
): { attributes: Attributes; error?: string } {
  const input = submitted && typeof submitted === "object" && !Array.isArray(submitted) ? (submitted as Attributes) : {};
  const out: Attributes = { ...existing };
  for (const def of defs) {
    if (def.archived || def.level !== level) continue;
    if (!(def.key in input)) {
      if (def.required && isEmpty(out[def.key])) return { attributes: existing, error: `${def.label} is required` };
      continue;
    }
    try {
      const v = normalise(def, input[def.key]);
      if (v === undefined) {
        if (def.required) return { attributes: existing, error: `${def.label} is required` };
        delete out[def.key];
      } else {
        out[def.key] = v;
      }
    } catch (message) {
      return { attributes: existing, error: String(message) };
    }
  }
  return { attributes: out };
}

export function formatMoney(minor: number | null | undefined, currency = "GBP"): string {
  if (minor === null || minor === undefined) return "";
  try {
    return new Intl.NumberFormat("en-GB", { style: "currency", currency }).format(minor / 100);
  } catch {
    return (minor / 100).toFixed(2);
  }
}

/** Parse "12.99" or "£12.99" into minor units. Returns null for blank, NaN for invalid. */
export function parseMoneyInput(s: string): number | null {
  const t = s.replace(/[^0-9.,-]/g, "").replace(",", ".").trim();
  if (t === "") return null;
  const n = Number(t);
  return Number.isFinite(n) ? Math.round(n * 100) : NaN;
}

export function formatDate(iso: string): string {
  const d = new Date(`${iso}T00:00:00`);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

/** A value as display text, or "" if empty. */
export function formatFieldValue(def: FieldDef, value: unknown, currency = "GBP"): string {
  if (isEmpty(value)) return "";
  switch (def.type) {
    case "boolean":
      return value ? "Yes" : "No";
    case "money":
      return formatMoney(Number(value), currency);
    case "date":
      return formatDate(String(value));
    case "select":
      return def.options.find((o) => o.id === value)?.label ?? "";
    case "multiselect":
      return (Array.isArray(value) ? value : [])
        .map((id) => def.options.find((o) => o.id === id)?.label)
        .filter(Boolean)
        .join(", ");
    case "tags":
      return (Array.isArray(value) ? value : []).join(", ");
    case "number":
      return Number(value).toLocaleString("en-GB");
    default:
      return String(value);
  }
}

/** Text that search should match for a value. */
export function searchableText(def: FieldDef, value: unknown): string {
  if (def.type === "text" || def.type === "longtext" || def.type === "tags" || def.type === "select" || def.type === "multiselect") {
    return formatFieldValue(def, value);
  }
  return "";
}

/** Whether a field can be used as a filter in the library. */
export function isFilterable(def: FieldDef): boolean {
  return !def.archived && (def.type === "select" || def.type === "multiselect" || def.type === "boolean" || def.type === "tags");
}

/** Whether a stored value matches a filter value from the URL. */
export function matchesFilter(def: FieldDef, value: unknown, filter: string): boolean {
  switch (def.type) {
    case "boolean":
      return filter === "yes" ? value === true : value !== true;
    case "select":
      return value === filter;
    case "multiselect":
      return Array.isArray(value) && value.includes(filter);
    case "tags":
      return Array.isArray(value) && value.some((t) => String(t).toLowerCase() === filter.toLowerCase());
    default:
      return true;
  }
}

/** A new fixed key for a field you create: short, random, never reused. */
export function newFieldKey(): string {
  return `f_${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-3)}`;
}

export function newOptionId(label: string): string {
  const base = label.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 24) || "option";
  return `${base}-${Math.random().toString(36).slice(2, 6)}`;
}
