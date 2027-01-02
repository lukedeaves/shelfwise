import Link from "next/link";
import { Heart } from "lucide-react";
import { getSeriesGaps, getWishlist } from "@/lib/collection";
import { getCategories } from "@/lib/categories";
import { isEditor } from "@/lib/auth";
import { EmptyState, LinkButton, PageTitle } from "@/components/ui";
import { GapCard, WishlistCard } from "@/components/wishlist/wishlist-card";
import { formatMoney } from "@/lib/fields";
import { categoryStyle } from "@/lib/palette";
import { CategoryIcon } from "@/lib/icons";
import { cn } from "@/lib/utils";

export const metadata = { title: "Wishlist" };

export default async function WishlistPage({ searchParams }: { searchParams: Promise<{ cat?: string }> }) {
  const { cat } = await searchParams;
  const [all, gaps, categories, editor] = await Promise.all([getWishlist(), getSeriesGaps(), getCategories(), isEditor()]);
  const visible = new Set(categories.map((c) => c.id));
  const items = all.filter((w) => visible.has(w.work.categoryId));
  const category = categories.find((c) => c.slug === cat);
  // Everything leaves out categories switched out of it (furniture and the like), as in the library
  const everything = new Set(categories.filter((c) => c.inEverything).map((c) => c.id));
  const shown = category ? items.filter((w) => w.work.categoryId === category.id) : items.filter((w) => everything.has(w.work.categoryId));
  const budget = shown.reduce((s, w) => s + (w.maxPrice ?? 0), 0);
  const currency = process.env.SHELFWISE_CURRENCY?.trim().toUpperCase() || "GBP";
  const usedCats = categories.filter((c) => items.some((w) => w.work.categoryId === c.id));
  const shownGaps = gaps.filter((g) => visible.has(g.work.categoryId) && (category ? g.work.categoryId === category.id : everything.has(g.work.categoryId)));

  return (
    <div>
      <PageTitle
        title="Wishlist"
        description={
          items.length
            ? `${shown.length} thing${shown.length === 1 ? "" : "s"} you'd like${budget ? ` · up to ${formatMoney(budget, currency)} if you bought them all at your limit` : ""}`
            : "Things you'd like to own one day."
        }
        actions={
          editor ? (
            <LinkButton href="/items/new?want=1" variant="primary">
              <Heart /> Add a wish
            </LinkButton>
          ) : undefined
        }
      />

      {(usedCats.length > 1 || usedCats.some((c) => !c.inEverything)) && (
        <nav className="mb-5 flex flex-wrap gap-2" aria-label="Categories">
          <Link href="/wishlist" className={cn("flex h-10 items-center rounded-xl border px-3.5 text-sm font-medium", !category ? "border-fg bg-fg text-page" : "border-line bg-surface text-fg-2 hover:border-line-strong hover:text-fg")}>
            Everything
          </Link>
          {usedCats.map((c) => (
            <Link
              key={c.id}
              href={`/wishlist?cat=${c.slug}`}
              style={categoryStyle(c.color)}
              className={cn("flex h-10 items-center gap-2 rounded-xl border px-3.5 text-sm font-medium", c.id === category?.id ? "cat-tag border-transparent" : "border-line bg-surface text-fg-2 hover:border-line-strong hover:text-fg")}
            >
              <CategoryIcon name={c.icon} className="cat-fg h-4 w-4" /> {c.name}
            </Link>
          ))}
        </nav>
      )}

      {shown.length === 0 ? (
        <EmptyState icon={Heart} title="Nothing on the wishlist">
          {editor ? "Choose “I want it” when adding something, use “Want” on an item's page, or fill a gap in a series." : "Nothing is wanted right now."}
        </EmptyState>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {shown.map((w) => (
            <WishlistCard key={w.id} item={w} />
          ))}
        </ul>
      )}

      {shownGaps.length > 0 && (
        <section className="mt-10">
          <h2 className="font-display text-xl font-semibold">Gaps in your series</h2>
          <p className="mb-3 text-sm text-fg-2">In a series you&apos;re collecting, but not owned or wanted yet.</p>
          <ul className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
            {shownGaps.map((g) => (
              <GapCard key={g.work.id} gap={g} />
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
