"use client";
import { useState } from "react";
import { Globe, Loader2, Search } from "lucide-react";
import { useApp } from "@/components/app-context";
import { Button, Input } from "@/components/ui";
import { cn } from "@/lib/utils";

export interface LookupResult {
  title: string;
  year?: number;
  description?: string;
  cover: string | null;
  attributes: Record<string, unknown>;
  edition?: { name?: string; releaseDate?: string; barcode?: string; isbn?: string; catalogueNumber?: string; attributes?: Record<string, unknown> };
  sourceLabel?: string;
}

interface Candidate {
  id: string;
  title: string;
  year?: number;
  subtitle?: string;
  thumb?: string;
}

/** Search an online source and fill the form from the chosen result. Shown only for categories with a lookup switched on. */
export function LookupPanel({ categoryKey, initialQuery, onApply }: { categoryKey: string | null; initialQuery?: string; onApply: (r: LookupResult) => void }) {
  const { providers } = useApp();
  const available = providers.filter((p) => categoryKey && p.categoryKeys.includes(categoryKey));
  const [providerId, setProviderId] = useState(available[0]?.id ?? "");
  const [q, setQ] = useState(initialQuery ?? "");
  const [results, setResults] = useState<Candidate[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [applied, setApplied] = useState<string | null>(null);

  if (available.length === 0) return null;
  const provider = available.find((p) => p.id === providerId) ?? available[0];

  async function search() {
    if (!q.trim()) return;
    setBusy("search");
    setError(null);
    setResults(null);
    try {
      const res = await fetch(`/api/lookup/search?provider=${provider.id}&q=${encodeURIComponent(q.trim())}`);
      const data = await res.json();
      if (!res.ok) setError(data.error ?? "The lookup failed");
      else setResults(data.results ?? []);
    } catch {
      setError("Couldn't reach Shelfwise");
    }
    setBusy(null);
  }

  async function choose(c: Candidate) {
    setBusy(c.id);
    setError(null);
    try {
      const res = await fetch("/api/lookup/details", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider: provider.id, id: c.id }),
      });
      const data = await res.json();
      if (!res.ok) setError(data.error ?? "The lookup failed");
      else {
        onApply(data as LookupResult);
        setApplied(c.title);
        setResults(null);
      }
    } catch {
      setError("Couldn't reach Shelfwise");
    }
    setBusy(null);
  }

  return (
    <div className="rounded-xl border border-line bg-surface-2/60 p-3">
      {/* Not a <form>: this sits inside the item form, and Enter here must search, not save */}
      <div className="flex flex-wrap items-center gap-2">
        <Globe className="h-4 w-4 text-fg-3" />
        <span className="text-sm font-medium">Look it up</span>
        {available.length > 1 ? (
          <select value={provider.id} onChange={(e) => setProviderId(e.target.value)} className="h-8 rounded-lg border border-line-strong bg-surface px-2 text-xs" aria-label="Source">
            {available.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        ) : (
          <span className="text-xs text-fg-3">on {provider.name}</span>
        )}
        <div className="relative min-w-[12rem] flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-3" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                search();
              }
            }}
            placeholder={PLACEHOLDERS[provider.id] ?? "Title"}
            className="h-8 pl-8"
            aria-label={`Search ${provider.name}`}
          />
        </div>
        <Button size="sm" onClick={search} disabled={!q.trim() || busy !== null}>
          {busy === "search" ? <Loader2 className="animate-spin" /> : "Search"}
        </Button>
      </div>
      {applied && !results && <p className="mt-2 text-xs text-good">Filled in from {provider.name}: {applied}. Check it over before saving.</p>}
      {error && <p className="mt-2 text-xs text-bad">{error}</p>}
      {results && results.length === 0 && <p className="mt-2 text-xs text-fg-3">No matches. Try fewer words.</p>}
      {results && results.length > 0 && (
        <ul className="mt-3 grid max-h-80 gap-1 overflow-y-auto sm:grid-cols-2">
          {results.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                onClick={() => choose(c)}
                disabled={busy !== null}
                className={cn("flex w-full items-center gap-3 rounded-lg p-2 text-left hover:bg-surface disabled:opacity-60", busy === c.id && "bg-surface")}
              >
                <div className="flex h-14 w-10 shrink-0 items-center justify-center overflow-hidden rounded bg-surface-3">
                  {c.thumb ? (
                    <img src={`/api/lookup/image?provider=${provider.id}&url=${encodeURIComponent(c.thumb)}`} alt="" loading="lazy" className="h-full w-full object-cover" onError={(e) => (e.currentTarget.style.display = "none")} />
                  ) : null}
                  {busy === c.id && <Loader2 className="absolute h-4 w-4 animate-spin" />}
                </div>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium">{c.title}</span>
                  <span className="block truncate text-xs text-fg-3">{[c.year, c.subtitle].filter(Boolean).join(" · ")}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const PLACEHOLDERS: Record<string, string> = {
  musicbrainz: "Artist and album, or the barcode",
  openlibrary: "Title and author, or the ISBN",
  tmdb: "Film or TV series title",
  "steam-store": "Game title",
};
