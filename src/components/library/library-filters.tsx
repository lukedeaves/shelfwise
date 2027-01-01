"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { LayoutGrid, List, Search, SlidersHorizontal, Star, Table2, X } from "lucide-react";
import { useApp } from "@/components/app-context";
import { libraryHref, type LibraryQuery } from "@/lib/library-filter";
import { forCategory } from "@/lib/types";
import { PLAY_STATUSES, statusLabel } from "@/lib/kinds";
import { isFilterable } from "@/lib/fields";
import { cn } from "@/lib/utils";
import { Dropdown, FilterToggle, ListControls, SortSelect, ViewToggle, filterChipClass } from "home-design";

/** One row of filters above the library. Every change updates the URL, so filtered views can be bookmarked. */
export function LibraryFilters({ query }: { query: LibraryQuery }) {
  const router = useRouter();
  const { categories, lists } = useApp();
  const [pending, startTransition] = useTransition();
  const [open, setOpen] = useState(false);
  const cat = categories.find((c) => c.slug === query.cat);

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
  const opts = (any: string, list: { id: string; name: string }[]) => [{ value: "", label: any }, ...list.map((x) => ({ value: x.id, label: x.name }))];

  const activeCount =
    [query.status, query.own !== "all" ? query.own : "", query.platform, query.storefront, query.format, query.location, query.loan ? "1" : "", query.fav ? "1" : ""].filter(Boolean).length +
    Object.keys(query.fields).length;
  const active = activeCount > 0 || Boolean(query.q);

  return (
    <div className={cn("mb-6 flex flex-wrap items-center gap-2 transition-opacity", pending && "opacity-60")}>
      {/* The header search fills this in; shown here so it's clear the list is searched, and easy to clear */}
      {query.q && (
        <button type="button" onClick={() => go({ q: null })} className={filterChipClass(true)} aria-label={`Clear the search for ${query.q}`}>
          <Search /> “{query.q}” <X />
        </button>
      )}

      {/* On phones the filters fold away behind this button */}
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className={cn(filterChipClass(activeCount > 0), "md:hidden")}>
        <SlidersHorizontal /> Filters{activeCount ? ` (${activeCount})` : ""}
      </button>

      <div className={cn("w-full flex-wrap items-center gap-2 md:contents", open ? "flex" : "hidden")}>
        <Dropdown
          label="Ownership"
          value={query.own}
          onChange={(v) => go({ own: v === "all" ? null : v })}
          options={[
            { value: "all", label: "Owned and wanted" },
            { value: "owned", label: "Owned" },
            { value: "wanted", label: "On wishlist" },
            { value: "seen", label: "Seen, not owned" },
            { value: "everything", label: "Everything" },
          ]}
        />
        {showStatus && (
          <Dropdown
            label="Progress"
            value={query.status}
            onChange={(v) => go({ status: v || null })}
            options={[{ value: "", label: "Any progress" }, ...PLAY_STATUSES.map((s) => ({ value: s.value as string, label: statusLabel(s.value, cat?.verb) })), { value: "none", label: "No status" }]}
          />
        )}
        {platforms.length > 0 && <Dropdown label="Platform" value={query.platform} onChange={(v) => go({ platform: v || null })} options={opts("Any platform", platforms)} />}
        {storefronts.length > 0 && <Dropdown label="Store" value={query.storefront} onChange={(v) => go({ storefront: v || null })} options={opts("Any store", storefronts)} />}
        {formats.length > 0 && <Dropdown label="Format" value={query.format} onChange={(v) => go({ format: v || null })} options={opts("Any format", formats)} />}
        {lists.locations.length > 0 && <Dropdown label="Location" value={query.location} onChange={(v) => go({ location: v || null })} options={opts("Anywhere", lists.locations)} />}

        {fieldFilters.map((def) => {
          const value = query.fields[def.key] ?? "";
          const set = (v: string) => go({ [`f.${def.key}`]: v || null });
          if (def.type === "boolean") {
            return (
              <Dropdown
                key={def.key}
                label={def.label}
                value={value}
                onChange={set}
                options={[
                  { value: "", label: `${def.label}: any` },
                  { value: "yes", label: `${def.label}: yes` },
                  { value: "no", label: `${def.label}: no` },
                ]}
              />
            );
          }
          if (def.type === "tags") return <TagFilter key={def.key} label={def.label} value={value} onChange={set} />;
          return <Dropdown key={def.key} label={def.label} value={value} onChange={set} options={[{ value: "", label: `Any ${def.label.toLowerCase()}` }, ...def.options.map((o) => ({ value: o.id, label: o.label }))]} />;
        })}

        <FilterToggle active={query.fav} onClick={() => go({ fav: query.fav ? null : "1" })}>
          <Star className={cn(query.fav && "fill-current")} /> Favourites
        </FilterToggle>
        <FilterToggle active={query.loan} onClick={() => go({ loan: query.loan ? null : "1" })}>
          On loan
        </FilterToggle>
      </div>

      {active && (
        <button
          type="button"
          onClick={() => router.replace(libraryHref(query, { q: null, status: null, own: null, platform: null, storefront: null, format: null, location: null, loan: null, fav: null, cat: query.cat || null }))}
          className="inline-flex h-9 items-center gap-1 rounded-xl px-2.5 text-sm font-medium text-fg-3 hover:text-fg"
        >
          <X className="h-4 w-4" /> Clear
        </button>
      )}

      <ListControls>
        <SortSelect
          value={query.sort}
          onChange={(v) => go({ sort: v === "title" ? null : v })}
          options={[
            { value: "title", label: "A–Z" },
            { value: "added", label: "Recently added" },
            { value: "played", label: "Recently active" },
            { value: "year", label: "Newest release" },
            { value: "rating", label: "Highest rated" },
            { value: "hours", label: "Most hours" },
          ]}
        />
        <ViewToggle
          value={query.view}
          onChange={(v) => go({ view: v === "grid" ? null : v })}
          options={[
            { value: "grid", label: "Covers", icon: <LayoutGrid /> },
            { value: "table", label: "Table", icon: <Table2 /> },
            { value: "list", label: "List: every copy", icon: <List /> },
          ]}
        />
      </ListControls>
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
        className="h-9 w-32 rounded-xl border border-line bg-surface px-3 text-sm placeholder:text-fg-3 focus:border-accent focus:outline-none data-[active=true]:border-accent data-[active=true]:bg-accent-soft"
      />
    </form>
  );
}
