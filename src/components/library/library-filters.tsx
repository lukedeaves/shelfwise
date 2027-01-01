"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { LayoutGrid, List, Search, SlidersHorizontal, Star, Table2, X } from "lucide-react";
import { useApp } from "@/components/app-context";
import { libraryHref, type LibraryQuery } from "@/lib/library-filter";
import { forCategory } from "@/lib/types";
import { PLAY_STATUSES, statusLabel } from "@/lib/kinds";
import { isFilterable } from "@/lib/fields";
import { cn } from "@/lib/utils";

const selectClass =
  "h-8 rounded-full border border-line bg-surface pl-3 pr-7 text-xs font-medium text-fg-2 hover:border-line-strong focus:border-accent focus:outline-none data-[active=true]:border-accent data-[active=true]:bg-accent-soft data-[active=true]:text-accent";

/** One row of filters above the library. Every change updates the URL, so filtered views can be bookmarked. */
export function LibraryFilters({ query, autoFocus }: { query: LibraryQuery; autoFocus?: boolean }) {
  const router = useRouter();
  const { categories, lists } = useApp();
  const [pending, startTransition] = useTransition();
  const [q, setQ] = useState(query.q);
  const [open, setOpen] = useState(false);
  const cat = categories.find((c) => c.slug === query.cat);

  // Keep the box in step when the search changes elsewhere (e.g. the header search)
  useEffect(() => {
    queueMicrotask(() => setQ(query.q));
  }, [query.q]);

  const go = (changes: Partial<Record<string, string | null>>) =>
    startTransition(() => router.replace(libraryHref(query, changes), { scroll: false }));

  // Lists narrowed to the chosen category (or everything in use across categories)
  const listFor = (list: { id: string; name: string; categories: string[] }[]) =>
    cat ? forCategory(list, cat.id) : list.filter((e) => e.categories.length > 0);
  const platforms = listFor(lists.platforms);
  const storefronts = listFor(lists.storefronts);
  const formats = listFor(lists.formats);
  const showStatus = cat ? cat.hasStatus : categories.some((c) => c.hasStatus);
  const fieldFilters = cat ? cat.fields.filter(isFilterable) : [];

  const activeCount =
    [query.status, query.own !== "all" ? query.own : "", query.platform, query.storefront, query.format, query.location, query.loan ? "1" : "", query.fav ? "1" : ""].filter(Boolean).length +
    Object.keys(query.fields).length;
  const active =
    query.status || query.own !== "all" || query.platform || query.storefront || query.format || query.location || query.loan || query.fav || Object.keys(query.fields).length > 0;

  return (
    <div className={cn("mb-6 flex flex-wrap items-center gap-2 transition-opacity", pending && "opacity-60")}>
      <form
        className="relative w-full sm:w-56"
        onSubmit={(e) => {
          e.preventDefault();
          go({ q: q.trim() || null });
        }}
      >
        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-fg-3" />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onBlur={() => q.trim() !== query.q && go({ q: q.trim() || null })}
          placeholder={cat ? `Search ${cat.name.toLowerCase()}…` : "Search…"}
          autoFocus={autoFocus}
          aria-label="Search the library"
          className="h-8 w-full rounded-full border border-line bg-surface pl-8 pr-3 text-xs placeholder:text-fg-3 focus:border-accent focus:outline-none"
        />
      </form>

      {/* On phones the filters fold away behind this button */}
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className={cn(
          "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-medium md:hidden",
          activeCount ? "border-accent bg-accent-soft text-accent" : "border-line bg-surface text-fg-2",
        )}
      >
        <SlidersHorizontal className="h-3.5 w-3.5" /> Filters{activeCount ? ` (${activeCount})` : ""}
      </button>

      <div className={cn("w-full flex-wrap items-center gap-2 md:contents", open ? "flex" : "hidden")}>
      <select aria-label="Ownership" className={selectClass} data-active={query.own !== "all"} value={query.own} onChange={(e) => go({ own: e.target.value === "all" ? null : e.target.value })}>
        <option value="all">Owned and wanted</option>
        <option value="owned">Owned</option>
        <option value="wanted">On wishlist</option>
        <option value="not-owned">Not owned</option>
      </select>

      {showStatus && (
        <select aria-label="Progress" className={selectClass} data-active={Boolean(query.status)} value={query.status} onChange={(e) => go({ status: e.target.value || null })}>
          <option value="">Any progress</option>
          {PLAY_STATUSES.map((s) => (
            <option key={s.value} value={s.value}>
              {statusLabel(s.value, cat?.verb)}
            </option>
          ))}
          <option value="none">No status</option>
        </select>
      )}

      {platforms.length > 0 && (
        <select aria-label="Platform" className={selectClass} data-active={Boolean(query.platform)} value={query.platform} onChange={(e) => go({ platform: e.target.value || null })}>
          <option value="">Any platform</option>
          {platforms.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      )}
      {storefronts.length > 0 && (
        <select aria-label="Storefront" className={selectClass} data-active={Boolean(query.storefront)} value={query.storefront} onChange={(e) => go({ storefront: e.target.value || null })}>
          <option value="">Any store</option>
          {storefronts.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      )}
      {formats.length > 0 && (
        <select aria-label="Format" className={selectClass} data-active={Boolean(query.format)} value={query.format} onChange={(e) => go({ format: e.target.value || null })}>
          <option value="">Any format</option>
          {formats.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      )}
      {lists.locations.length > 0 && (
        <select aria-label="Location" className={selectClass} data-active={Boolean(query.location)} value={query.location} onChange={(e) => go({ location: e.target.value || null })}>
          <option value="">Anywhere</option>
          {lists.locations.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      )}

      {fieldFilters.map((def) => {
        const value = query.fields[def.key] ?? "";
        const set = (v: string) => go({ [`f.${def.key}`]: v || null });
        if (def.type === "boolean") {
          return (
            <select key={def.key} aria-label={def.label} className={selectClass} data-active={Boolean(value)} value={value} onChange={(e) => set(e.target.value)}>
              <option value="">{def.label}: any</option>
              <option value="yes">{def.label}: yes</option>
              <option value="no">{def.label}: no</option>
            </select>
          );
        }
        if (def.type === "tags") {
          return <TagFilter key={def.key} label={def.label} value={value} onChange={set} />;
        }
        return (
          <select key={def.key} aria-label={def.label} className={selectClass} data-active={Boolean(value)} value={value} onChange={(e) => set(e.target.value)}>
            <option value="">Any {def.label.toLowerCase()}</option>
            {def.options.map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </select>
        );
      })}

      <button
        type="button"
        onClick={() => go({ fav: query.fav ? null : "1" })}
        className={cn(
          "inline-flex h-8 items-center gap-1 rounded-full border px-3 text-xs font-medium",
          query.fav ? "border-accent bg-accent-soft text-accent" : "border-line bg-surface text-fg-2 hover:border-line-strong",
        )}
        aria-pressed={query.fav}
      >
        <Star className={cn("h-3.5 w-3.5", query.fav && "fill-current")} /> Favourites
      </button>
      <button
        type="button"
        onClick={() => go({ loan: query.loan ? null : "1" })}
        className={cn(
          "inline-flex h-8 items-center rounded-full border px-3 text-xs font-medium",
          query.loan ? "border-accent bg-accent-soft text-accent" : "border-line bg-surface text-fg-2 hover:border-line-strong",
        )}
        aria-pressed={query.loan}
      >
        On loan
      </button>

      </div>

      {active && (
        <button
          type="button"
          onClick={() => router.replace(libraryHref(query, { status: null, own: null, platform: null, storefront: null, format: null, location: null, loan: null, fav: null, cat: query.cat || null }))}
          className="inline-flex h-8 items-center gap-1 rounded-full px-2.5 text-xs font-medium text-fg-3 hover:text-fg"
        >
          <X className="h-3.5 w-3.5" /> Clear
        </button>
      )}

      <div className="ml-auto flex items-center gap-2">
        <select aria-label="Sort" className={selectClass} value={query.sort} onChange={(e) => go({ sort: e.target.value === "title" ? null : e.target.value })}>
          <option value="title">A–Z</option>
          <option value="added">Recently added</option>
          <option value="played">Recently active</option>
          <option value="year">Newest release</option>
          <option value="rating">Highest rated</option>
          <option value="hours">Most hours</option>
        </select>
        <div className="flex rounded-full border border-line bg-surface p-0.5">
          {(
            [
              ["grid", LayoutGrid, "Covers"],
              ["table", Table2, "Table"],
              ["list", List, "List: every copy"],
            ] as const
          ).map(([v, Icon, label]) => (
            <button
              key={v}
              type="button"
              title={label}
              aria-label={label}
              aria-pressed={query.view === v}
              onClick={() => go({ view: v === "grid" ? null : v })}
              className={cn("flex h-7 w-7 items-center justify-center rounded-full", query.view === v ? "bg-accent-soft text-accent" : "text-fg-3 hover:text-fg")}
            >
              <Icon className="h-3.5 w-3.5" />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function TagFilter({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const [text, setText] = useState(value);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onChange(text.trim());
      }}
    >
      <input
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => text.trim() !== value && onChange(text.trim())}
        placeholder={label}
        aria-label={`${label} tag`}
        data-active={Boolean(value)}
        className="h-8 w-28 rounded-full border border-line bg-surface px-3 text-xs placeholder:text-fg-3 focus:border-accent focus:outline-none data-[active=true]:border-accent data-[active=true]:bg-accent-soft"
      />
    </form>
  );
}
