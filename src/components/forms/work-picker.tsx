"use client";
import { useEffect, useState } from "react";
import { Search } from "lucide-react";
import type { WorkRef } from "@/lib/collection";
import { useApp } from "@/components/app-context";
import { Cover } from "@/components/covers/cover";
import { Input } from "@/components/ui";

/** Search your collection and pick an item. */
export function WorkPicker({ onPick, exclude, placeholder = "Search your collection…", autoFocus }: { onPick: (w: WorkRef) => void; exclude?: string; placeholder?: string; autoFocus?: boolean }) {
  const { categories } = useApp();
  const [q, setQ] = useState("");
  const [results, setResults] = useState<WorkRef[]>([]);

  useEffect(() => {
    const term = q.trim();
    const controller = new AbortController();
    const t = setTimeout(() => {
      if (!term) return setResults([]);
      fetch(`/api/works/search?q=${encodeURIComponent(term)}${exclude ? `&exclude=${exclude}` : ""}`, { signal: controller.signal })
        .then((r) => r.json())
        .then((d) => setResults(d.results ?? []))
        .catch(() => {});
    }, 200);
    return () => {
      clearTimeout(t);
      controller.abort();
    };
  }, [q, exclude]);

  return (
    <div>
      <div className="relative">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-3" />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={placeholder} className="pl-8" autoFocus={autoFocus} />
      </div>
      {results.length > 0 && (
        <ul className="mt-2 max-h-72 divide-y divide-line overflow-y-auto rounded-lg border border-line">
          {results.map((w) => {
            const c = categories.find((x) => x.id === w.categoryId);
            return (
              <li key={w.id}>
                <button type="button" onClick={() => onPick(w)} className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-surface-2">
                  <div className="w-8 shrink-0">
                    <Cover src={w.cover} title={w.title} color={c?.color ?? "slate"} icon={c?.icon} shape={c?.coverShape} rounded="rounded" />
                  </div>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium">{w.title}</span>
                    <span className="block text-xs text-fg-3">{[c?.singular, w.year].filter(Boolean).join(" · ")}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {q.trim() && results.length === 0 && <p className="mt-2 text-xs text-fg-3">Nothing in your collection matches yet.</p>}
    </div>
  );
}
