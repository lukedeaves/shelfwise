import type { CategoryInfo } from "@/lib/types";
import { activeFields } from "@/lib/types";
import { formatMoney, type FieldDef } from "@/lib/fields";
import { CONDITIONS, PLAY_STATUSES } from "@/lib/kinds";

/** Minimal RFC 4180 CSV: quoted fields, doubled quotes, commas and newlines inside quotes. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  const s = text.replace(/^﻿/, "");
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (quoted) {
      if (ch === '"') {
        if (s[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += ch;
    } else if (ch === '"' && field === "") quoted = true;
    else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && s[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else field += ch;
  }
  if (field !== "" || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ""));
}

const cell = (v: unknown) => {
  const s = v === null || v === undefined ? "" : String(v);
  return /[",\n\r]/.test(s) || /^\s|\s$/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function toCsv(rows: unknown[][]): string {
  // Leading BOM so Excel opens it as UTF-8
  return "﻿" + rows.map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}

/** The columns for a category, in order. Field columns use the field's label. */
export function csvColumns(cat: CategoryInfo) {
  const work = activeFields(cat, "work");
  const edition = cat.hasEditions ? activeFields(cat, "edition") : [];
  const copy = activeFields(cat, "copy");
  const base = ["Title", "Year", "Description", ...(cat.hasStatus ? ["Progress"] : []), "Rating", "Favourite", "Notes"];
  const ed = cat.hasEditions ? ["Edition", "Released", "Barcode", "ISBN", "Catalogue number"] : ["Barcode"];
  const own = ["Owned", "Store", "Platform", "Format", "Location", "Condition", "Got it on", "Paid", "From", "Copy notes"];
  return { work, edition, copy, headers: [...base, ...work.map((f) => f.label), ...ed, ...edition.map((f) => f.label), ...own, ...copy.map((f) => f.label)] };
}

/** A value in CSV form (pick-lists by label, lists joined with "; "). */
export function csvValue(def: FieldDef, value: unknown, currency: string): string {
  if (value === undefined || value === null || value === "") return "";
  switch (def.type) {
    case "boolean":
      return value ? "yes" : "no";
    case "money":
      return (Number(value) / 100).toFixed(2);
    case "select":
      return def.options.find((o) => o.id === value)?.label ?? "";
    case "multiselect":
      return (Array.isArray(value) ? value : []).map((id) => def.options.find((o) => o.id === id)?.label).filter(Boolean).join("; ");
    case "tags":
      return (Array.isArray(value) ? value : []).join("; ");
    default:
      void currency;
      return String(value);
  }
}

/** Turn a CSV cell into a stored value for a field, or throw a readable message. */
export function fieldFromCsv(def: FieldDef, raw: string): unknown {
  const s = raw.trim();
  if (s === "") return undefined;
  switch (def.type) {
    case "boolean":
      if (/^(y|yes|true|1|x)$/i.test(s)) return true;
      if (/^(n|no|false|0)$/i.test(s)) return false;
      throw `${def.label}: use yes or no`;
    case "number": {
      const n = Number(s.replace(/,/g, ""));
      if (!Number.isFinite(n)) throw `${def.label}: not a number`;
      return n;
    }
    case "money": {
      const n = Number(s.replace(/[^0-9.-]/g, ""));
      if (!Number.isFinite(n)) throw `${def.label}: not an amount`;
      return Math.round(n * 100);
    }
    case "date":
      return csvDate(s, def.label);
    case "select": {
      const o = def.options.find((x) => x.label.toLowerCase() === s.toLowerCase());
      if (!o) throw `${def.label}: “${s}” isn't one of the options`;
      return o.id;
    }
    case "multiselect":
      return splitList(s).map((part) => {
        const o = def.options.find((x) => x.label.toLowerCase() === part.toLowerCase());
        if (!o) throw `${def.label}: “${part}” isn't one of the options`;
        return o.id;
      });
    case "tags":
      return splitList(s);
    default:
      return s;
  }
}

export function splitList(s: string): string[] {
  return s
    .split(/[;|]/)
    .map((x) => x.trim())
    .filter(Boolean);
}

/** YYYY-MM-DD, DD/MM/YYYY or a bare year. */
export function csvDate(s: string, label: string): string {
  const t = s.trim();
  let iso: string | null = null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) iso = t;
  const m = t.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  if (m) iso = `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  if (/^\d{4}$/.test(t)) iso = `${t}-01-01`;
  if (!iso) throw `${label}: use a date like 2024-03-31 or 31/03/2024`;
  // A date that doesn't exist (31/02/2024, 2024-13-45) is refused rather than dropped
  const [y, mo, d] = iso.split("-").map(Number);
  const check = new Date(y, mo - 1, d);
  if (check.getFullYear() !== y || check.getMonth() !== mo - 1 || check.getDate() !== d) throw `${label}: ${t} isn't a real date`;
  return iso;
}

export function statusFromCsv(s: string): string | null {
  const t = s.trim().toLowerCase();
  if (!t) return null;
  const match = PLAY_STATUSES.find((p) => p.value === t || p.label.toLowerCase() === t);
  if (match) return match.value;
  const aliases: Record<string, string> = {
    playing: "playing", watching: "playing", reading: "playing", listening: "playing", started: "playing",
    done: "finished", completed: "finished", complete: "finished", read: "finished", watched: "finished",
    backlog: "backlog", unplayed: "backlog", todo: "backlog", "to do": "backlog",
    dropped: "abandoned", "gave up": "abandoned",
  };
  if (aliases[t]) return aliases[t];
  throw `Progress: “${s}” isn't recognised`;
}

export function conditionFromCsv(s: string): string | null {
  const t = s.trim().toLowerCase();
  if (!t) return null;
  const c = CONDITIONS.find((x) => x.value === t || x.label.toLowerCase() === t);
  if (!c) throw `Condition: use ${CONDITIONS.map((x) => x.label).join(", ")}`;
  return c.value;
}

export function moneyText(minor: number | null, currency: string) {
  return minor === null ? "" : formatMoney(minor, currency);
}
