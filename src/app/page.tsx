import Link from "next/link";
import { Library, PackageOpen, Plus } from "lucide-react";
import { getLibrary, type LibraryWork } from "@/lib/collection";
import { getCategories, getLists } from "@/lib/categories";
import { applyQuery, isOwned, libraryHref, matchesOwnership, parseQuery, type SearchParams } from "@/lib/library-filter";
import { CoverGrid, CoverTile, ownershipMarks } from "@/components/covers/cover-tile";
import { Cover } from "@/components/covers/cover";
import { LibraryFilters } from "@/components/library/library-filters";
import { BacklogPicker } from "@/components/library/backlog-picker";
import { EmptyState, LinkButton, PageTitle, StatusBadge } from "@/components/ui";
import { isEditor } from "@/lib/auth";
import { CategoryIcon } from "@/lib/icons";
import { categoryStyle } from "@/lib/palette";
import type { CategoryInfo } from "@/lib/types";
import { cn, formatHours, pluralise, relativeDay } from "@/lib/utils";

const PAGE_SIZE = 200;

export default async function LibraryPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const query = parseQuery(sp);
  const editor = await isEditor();
  const [library, categories, lists] = await Promise.all([getLibrary({ includePrivate: editor }), getCategories(), getLists()]);
  // Items that are part of another (included in its edition) only show when searching
  const works = query.q ? library : library.filter((w) => w.partOf.length === 0);
  const everything = new Set(categories.filter((c) => c.inEverything).map((c) => c.id));
  // Everything in a category that's shown (archived ones aren't); counts on the chips use this
  const shelved = works.filter((w) => categories.some((c) => c.id === w.categoryId));
  // The library as the header counts it: Everything's categories, or all of them when one is chosen or searching
  const visible = query.cat || query.q ? shelved : shelved.filter((w) => everything.has(w.categoryId));
  const results = applyQuery(works, query, categories, lists);
  const cat = categories.find((c) => c.slug === query.cat);
  const catById = new Map(categories.map((c) => [c.id, c]));
  // Drawn a page at a time: a Steam library can run to thousands of items, and drawing
  // them all makes the page many megabytes. Changing a filter starts again from the top.
  const limit = Math.max(PAGE_SIZE, Math.floor(Number(Array.isArray(sp.show) ? sp.show[0] : sp.show) || 0));
  const page = results.slice(0, limit);

  const ownedCount = visible.filter(isOwned).length;
  // What the library shows before any filter: owned and wanted (seen-only things are one choice away)
  const inScope = visible.filter((w) => matchesOwnership(w, query.own));
  const seenCount = visible.filter((w) => matchesOwnership(w, "seen")).length;
  const copyCount = visible.reduce((s, w) => s + w.copies.length, 0);
  const unfiltered =
    !query.q && !query.status && query.own === "all" && !query.platform && !query.storefront && !query.format && !query.location && !query.loan && !query.fav && !Object.keys(query.fields).length;
  // On the go includes things you don't own (a library book, a film series at the cinema)
  const inProgress = unfiltered && query.view === "grid" ? applyQuery(works, { ...query, own: "everything" }, categories, lists).filter((w) => w.status === "playing").slice(0, 12) : [];

  return (
    <div>
      <PageTitle
        actions={
          shelved.length > 0 ? (
            <>
              <BacklogPicker categorySlug={query.cat} />
              {editor && (
                <LinkButton href="/items/new" variant="primary">
                  <Plus /> Add
                </LinkButton>
              )}
            </>
          ) : undefined
        }
        title={cat ? cat.name : query.q ? `“${query.q}”` : "Library"}
        description={
          shelved.length === 0
            ? "Everything you own, and everything you'd like to."
            : `${pluralise(ownedCount, "thing")} owned across ${pluralise(copyCount, "copy", "copies")}${
                seenCount && query.own === "all" ? ` · ${seenCount.toLocaleString("en-GB")} more seen but not owned` : ""
              }${results.length !== visible.length && results.length !== inScope.length ? ` · showing ${results.length.toLocaleString("en-GB")}` : ""}`
        }
      />

      {shelved.length > 0 && <CategorySwitcher categories={categories} works={shelved.filter((w) => matchesOwnership(w, query.own))} everything={everything} query={query} />}

      {shelved.length === 0 ? (
        <EmptyState
          icon={PackageOpen}
          title="Your collection is empty"
          action={
            editor ? (
              <LinkButton href="/items/new" variant="primary">
                <Plus /> Add your first item
              </LinkButton>
            ) : undefined
          }
        >
          {editor
            ? "Add a game, film, album or book, or make your own category in Settings. You can also import a CSV from Settings → Data."
            : "Nothing has been added yet."}
        </EmptyState>
      ) : (
        <>
          <LibraryFilters query={query} />

          {inProgress.length > 0 && (
            <section className="mb-10">
              <h2 className="mb-3 font-display text-xl font-semibold">Currently on the go</h2>
              <div className="grid gap-3 sm:grid-cols-[repeat(auto-fill,minmax(18rem,1fr))]">
                {inProgress.map((w) => {
                  const c = catById.get(w.categoryId);
                  return (
                    <Link
                      key={w.id}
                      href={`/items/${w.slug}`}
                      className="group flex min-w-0 items-center gap-3 rounded-xl border border-line bg-surface p-2.5 shadow-card transition-colors hover:border-line-strong"
                      style={categoryStyle(c?.color)}
                    >
                      <div className="w-14 shrink-0">
                        <Cover src={w.cover} title={w.title} color={c?.color ?? "slate"} icon={c?.icon} shape={c?.coverShape} rounded="rounded-md" />
                      </div>
                      <div className="min-w-0">
                        <p className="truncate font-medium group-hover:text-accent">{w.title}</p>
                        <p className="cat-fg text-xs font-medium">{c?.singular}</p>
                        <p className="tabular text-xs text-fg-3">
                          {[w.hours > 0 ? formatHours(w.hours) : null, w.lastActivity ? relativeDay(new Date(w.lastActivity)) : null].filter(Boolean).join(" · ") ||
                            "Not logged yet"}
                        </p>
                      </div>
                    </Link>
                  );
                })}
              </div>
            </section>
          )}

          {results.length === 0 ? (
            <EmptyState icon={Library} title="Nothing matches" action={<LinkButton href={libraryHref(query, { q: null, status: null, own: null, platform: null, storefront: null, format: null, location: null, loan: null, fav: null })}>Clear filters</LinkButton>}>
              Try a different search or fewer filters.
            </EmptyState>
          ) : query.view === "table" ? (
            <WorkTable works={page} catById={catById} />
          ) : query.view === "list" ? (
            <CopyTable works={page} catById={catById} />
          ) : (
            <CoverGrid>
              {page.map((w) => (
                <CoverTile key={w.id} work={w} category={catById.get(w.categoryId)} showCategory={!cat} />
              ))}
            </CoverGrid>
          )}

          {results.length > page.length && (
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3 text-sm">
              <span className="tabular text-fg-3">
                Showing {page.length.toLocaleString("en-GB")} of {results.length.toLocaleString("en-GB")}
              </span>
              <LinkButton href={libraryHref(query, { show: String(limit + PAGE_SIZE) })} scroll={false}>
                Show {Math.min(PAGE_SIZE, results.length - page.length).toLocaleString("en-GB")} more
              </LinkButton>
              {results.length - page.length > PAGE_SIZE && (
                <LinkButton href={libraryHref(query, { show: String(results.length) })} scroll={false} variant="ghost">
                  Show all
                </LinkButton>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}

function CategorySwitcher({ categories, works, everything, query }: { categories: CategoryInfo[]; works: LibraryWork[]; everything: Set<string>; query: ReturnType<typeof parseQuery> }) {
  const counts = new Map<string, number>();
  works.forEach((w) => counts.set(w.categoryId, (counts.get(w.categoryId) ?? 0) + 1));
  const shown = categories.filter((c) => (counts.get(c.id) ?? 0) > 0 || c.slug === query.cat);
  return (
    <nav className="mb-5 flex flex-wrap gap-2" aria-label="Categories">
      <Link
        href={libraryHref(query, { cat: null })}
        className={cn(
          "flex h-10 shrink-0 items-center gap-2 rounded-xl border px-3.5 text-sm font-medium transition-colors",
          !query.cat ? "border-fg bg-fg text-page" : "border-line bg-surface text-fg-2 hover:border-line-strong hover:text-fg",
        )}
      >
        <Library className="h-4 w-4" /> Everything
        <span className="tabular text-xs opacity-60">{works.filter((w) => everything.has(w.categoryId)).length}</span>
      </Link>
      {shown.map((c) => {
        const active = c.slug === query.cat;
        return (
          <Link
            key={c.id}
            href={libraryHref(query, { cat: c.slug })}
            style={categoryStyle(c.color)}
            className={cn(
              "flex h-10 shrink-0 items-center gap-2 rounded-xl border px-3.5 text-sm font-medium transition-colors",
              active ? "cat-tag cat-border" : "border-line bg-surface text-fg-2 hover:border-line-strong hover:text-fg",
            )}
          >
            <CategoryIcon name={c.icon} className="cat-fg h-4 w-4" />
            {c.name}
            <span className="tabular text-xs opacity-60">{counts.get(c.id) ?? 0}</span>
          </Link>
        );
      })}
    </nav>
  );
}

const th = "bg-surface-2 px-3 py-2 text-left text-[11px] font-semibold uppercase tracking-wider text-fg-3";
const td = "px-3 py-2 align-middle";

function WorkTable({ works, catById }: { works: LibraryWork[]; catById: Map<string, CategoryInfo> }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-line bg-surface shadow-card">
      <table className="w-full min-w-[760px] text-[13px]">
        <thead>
          <tr>
            <th className={th}>Title</th>
            <th className={th}>Category</th>
            <th className={cn(th, "text-right")}>Year</th>
            <th className={th}>Progress</th>
            <th className={th}>Owned</th>
            <th className={cn(th, "text-right")}>Hours</th>
            <th className={th}>Last active</th>
          </tr>
        </thead>
        <tbody>
          {works.map((w) => {
            const c = catById.get(w.categoryId);
            const marks = ownershipMarks(w.copies);
            return (
              <tr key={w.id} className="border-t border-line hover:bg-surface-2/60" style={categoryStyle(c?.color)}>
                <td className={td}>
                  <Link href={`/items/${w.slug}`} className="flex items-center gap-2.5 font-medium hover:text-accent">
                    <div className="w-7 shrink-0">
                      <Cover src={w.cover} title={w.title} color={c?.color ?? "slate"} icon={c?.icon} shape={c?.coverShape} rounded="rounded" />
                    </div>
                    {w.title}
                  </Link>
                </td>
                <td className={td}>
                  <span className="inline-flex items-center gap-1.5 text-fg-2">
                    <span className="cat-dot h-2 w-2 rounded-full" />
                    {c?.singular}
                  </span>
                </td>
                <td className={cn(td, "tabular text-right text-fg-2")}>{w.year ?? ""}</td>
                <td className={td}>
                  <StatusBadge status={w.status} verb={c?.verb} />
                </td>
                <td className={cn(td, "text-fg-2")}>
                  {marks.length ? marks.join(", ") : w.ownedVia.length ? `In ${w.ownedVia[0]}` : w.wanted ? <span className="text-accent">Wanted</span> : <span className="text-fg-3">No</span>}
                </td>
                <td className={cn(td, "tabular text-right text-fg-2")}>{w.hours > 0 ? formatHours(w.hours) : ""}</td>
                <td className={cn(td, "text-fg-2")}>{w.lastActivity ? relativeDay(new Date(w.lastActivity)) : ""}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function CopyTable({ works, catById }: { works: LibraryWork[]; catById: Map<string, CategoryInfo> }) {
  const rows = works.flatMap((w) => w.copies.map((c) => ({ w, c })));
  if (rows.length === 0) {
    return <EmptyState icon={Library} title="No owned copies match">Wishlist items have no copies yet.</EmptyState>;
  }
  return (
    <div className="overflow-x-auto rounded-xl border border-line bg-surface shadow-card">
      <table className="w-full min-w-[760px] text-[13px]">
        <thead>
          <tr>
            <th className={th}>Title</th>
            <th className={th}>Edition</th>
            <th className={th}>Store</th>
            <th className={th}>Platform</th>
            <th className={th}>Format</th>
            <th className={th}>Location</th>
            <th className={th}>On loan</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ w, c }) => {
            const cat = catById.get(w.categoryId);
            return (
              <tr key={c.id} className="border-t border-line hover:bg-surface-2/60" style={categoryStyle(cat?.color)}>
                <td className={td}>
                  <Link href={`/items/${w.slug}`} className="inline-flex items-center gap-2 font-medium hover:text-accent">
                    <span className="cat-dot h-2 w-2 shrink-0 rounded-full" />
                    {w.title}
                  </Link>
                </td>
                <td className={cn(td, "text-fg-2")}>{c.editionName === "Standard" ? "" : c.editionName}</td>
                <td className={cn(td, "text-fg-2")}>{c.storefront ?? ""}</td>
                <td className={cn(td, "text-fg-2")}>{c.platform ?? ""}</td>
                <td className={cn(td, "text-fg-2")}>{c.format ?? ""}</td>
                <td className={cn(td, "text-fg-2")}>{c.location ?? ""}</td>
                <td className={cn(td, "text-fg-2")}>{c.onLoanTo ?? ""}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
