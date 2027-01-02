import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function slugify(s: string): string {
  return (
    s
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/&/g, " and ")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 80) || "item"
  );
}

/** Title for sorting: ignores a leading "The", "A" or "An". */
export function sortTitleFor(title: string): string {
  return title
    .trim()
    .replace(/^(the|a|an)\s+/i, "")
    .toLowerCase();
}

export function pluralise(n: number, one: string, many = `${one}s`): string {
  return `${n.toLocaleString("en-GB")} ${n === 1 ? one : many}`;
}

export function formatHours(hours: number): string {
  if (hours <= 0) return "0h";
  if (hours < 1) return `${Math.round(hours * 60)}m`;
  return hours >= 100 ? `${Math.round(hours)}h` : `${Math.round(hours * 10) / 10}h`;
}

export function initials(title: string): string {
  const words = title.replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).filter(Boolean);
  const meaningful = words.filter((w) => !/^(the|a|an|of|and)$/i.test(w));
  const pick = (meaningful.length ? meaningful : words).slice(0, 2);
  return pick.map((w) => w[0]!.toUpperCase()).join("") || "?";
}

export function relativeDay(date: Date): string {
  const today = new Date();
  const start = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((start(today) - start(date)) / 86400000);
  if (days === 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days > 1 && days < 7) return `${days} days ago`;
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: today.getFullYear() === date.getFullYear() ? undefined : "numeric" });
}

export function toDateInput(d: Date | string | null | undefined): string {
  if (!d) return "";
  const date = typeof d === "string" ? new Date(d) : d;
  if (Number.isNaN(date.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** For a name inside a sentence: "Film or TV series" → "film or TV series" (words in capitals, like TV or DVD, stay). */
export function inSentence(name: string): string {
  return name.replace(/\b([A-Z])([a-z]*)\b/g, (_w, first: string, rest: string) => first.toLowerCase() + rest);
}

/** An aspect ratio as CSS writes it, as a number: "3 / 4" → 0.75 */
export function ratioValue(r: string): number {
  const [w, h] = r.split("/").map((n) => Number(n.trim()));
  return w > 0 && h > 0 ? w / h : 0.75;
}
