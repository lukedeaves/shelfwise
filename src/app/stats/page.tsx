import Link from "next/link";
import { BarChart3, CheckCircle2, Clock, Heart, Package, Wallet } from "lucide-react";
import { getLibrary, getWishlist } from "@/lib/collection";
import { getCategories } from "@/lib/categories";
import { isEditor } from "@/lib/auth";
import { db } from "@/lib/db";
import { isOwned } from "@/lib/library-filter";
import { Card, EmptyState, PageTitle, Stat } from "@/components/ui";
import { ActivityNav } from "@/components/activity/activity-nav";
import { Cover } from "@/components/covers/cover";
import { formatMoney } from "@/lib/fields";
import { categoryStyle } from "@/lib/palette";
import { CategoryIcon } from "@/lib/icons";
import { formatHours } from "@/lib/utils";

export const metadata = { title: "Stats" };

type Bar = { label: React.ReactNode; value: number; text?: string; href?: string; style?: React.CSSProperties; dotClass?: string };

/** A labelled horizontal bar list: one series, values printed, hover shows the exact figure. */
function Bars({ rows, empty = "Nothing yet." }: { rows: Bar[]; empty?: string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  if (rows.length === 0) return <p className="text-sm text-fg-3">{empty}</p>;
  return (
    <ul className="space-y-2">
      {rows.map((r, i) => {
        const inner = (
          <>
            <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
              <span className="flex min-w-0 items-center gap-1.5 truncate">{r.label}</span>
              <span className="tabular shrink-0 text-fg-2">{r.text ?? r.value.toLocaleString("en-GB")}</span>
            </div>
            <div className="h-2 rounded-full bg-surface-3">
              <div className={`h-full rounded-full ${r.dotClass ?? "bg-accent"}`} style={{ width: `${Math.max(2, (r.value / max) * 100)}%` }} />
            </div>
          </>
        );
        return (
          <li key={i} style={r.style} title={`${typeof r.label === "string" ? r.label : ""} ${r.text ?? r.value}`.trim()}>
            {r.href ? (
              <Link href={r.href} className="block rounded-md hover:text-accent">
                {inner}
              </Link>
            ) : (
              inner
            )}
          </li>
        );
      })}
    </ul>
  );
}

function tally(values: (string | null | undefined)[]): [string, number][] {
  const m = new Map<string, number>();
  for (const v of values) if (v) m.set(v, (m.get(v) ?? 0) + 1);
  return Array.from(m).sort((a, b) => b[1] - a[1]);
}

export default async function StatsPage() {
  const editor = await isEditor();
  const [works, categories, wishlist] = await Promise.all([getLibrary({ includePrivate: editor }), getCategories(), getWishlist()]);
  const visible = new Set(categories.map((c) => c.id));
  const all = works.filter((w) => visible.has(w.categoryId));
  if (all.length === 0) {
    return (
      <div>
        <PageTitle title="Stats" />
        <ActivityNav />
        <EmptyState icon={BarChart3} title="Nothing to count yet">Add a few things and come back.</EmptyState>
      </div>
    );
  }
  const owned = all.filter(isOwned);
  const copies = all.flatMap((w) => w.copies);
  const hours = all.reduce((s, w) => s + w.hours, 0);
  const finished = all.filter((w) => w.status === "finished").length;
  const catById = new Map(categories.map((c) => [c.id, c]));

  // Spending (signed-in only): prices live on copies
  let spent = 0;
  let byYear: [string, number][] = [];
  if (editor) {
    const prisma = await db();
    const rows = await prisma.copy.findMany({ where: { price: { not: null } }, select: { price: true, acquiredOn: true, createdAt: true } });
    spent = rows.reduce((s, r) => s + (r.price ?? 0), 0);
    const years = new Map<string, number>();
    for (const r of rows) {
      const y = String((r.acquiredOn ?? r.createdAt).getFullYear());
      years.set(y, (years.get(y) ?? 0) + (r.price ?? 0));
    }
    byYear = Array.from(years).sort((a, b) => b[0].localeCompare(a[0])).slice(0, 8);
  }
  const currency = process.env.SHELFWISE_CURRENCY?.trim().toUpperCase() || "GBP";

  const byCategory = categories
    .map((c) => ({ c, n: owned.filter((w) => w.categoryId === c.id).length }))
    .filter((x) => x.n > 0)
    .sort((a, b) => b.n - a.n);
  const stores = tally(copies.map((c) => c.storefront));
  const platforms = tally(copies.map((c) => c.platform));
  const formats = tally(copies.map((c) => c.format));
  const mostPlayed = all.filter((w) => w.hours > 0).sort((a, b) => b.hours - a.hours).slice(0, 8);
  const progressCats = categories.filter((c) => c.hasStatus);

  return (
    <div>
      <PageTitle title="Stats" description="Your collection in numbers." />
      <ActivityNav />
      <div className="mb-8 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Stat icon={Package} label="Owned" value={owned.length.toLocaleString("en-GB")} hint={`${copies.length.toLocaleString("en-GB")} copies`} />
        <Stat icon={Heart} label="Wishlist" value={wishlist.filter((w) => visible.has(w.work.categoryId)).length} />
        <Stat icon={CheckCircle2} label="Finished" value={finished} />
        <Stat icon={Clock} label="Time logged" value={formatHours(hours)} />
        {editor && <Stat icon={Wallet} label="Spent" value={formatMoney(spent, currency)} hint="where you recorded a price" />}
        <Stat icon={BarChart3} label="Categories" value={byCategory.length} />
      </div>

      <div className="grid gap-6 lg:grid-cols-2 xl:grid-cols-3">
        <Card title="Owned by category">
          <Bars
            rows={byCategory.map(({ c, n }) => ({
              label: (
                <>
                  <CategoryIcon name={c.icon} className="cat-fg h-3.5 w-3.5 shrink-0" /> {c.name}
                </>
              ),
              value: n,
              href: `/?cat=${c.slug}&own=owned`,
              style: categoryStyle(c.color),
              dotClass: "cat-dot",
            }))}
          />
        </Card>
        <Card title="Where your copies came from" subtitle="Stores">
          <Bars rows={stores.slice(0, 10).map(([name, n]) => ({ label: name, value: n }))} empty="No stores recorded yet." />
        </Card>
        <Card title="Formats">
          <Bars rows={formats.slice(0, 10).map(([name, n]) => ({ label: name, value: n }))} empty="No formats recorded yet." />
        </Card>
        {platforms.length > 0 && (
          <Card title="Platforms">
            <Bars rows={platforms.slice(0, 10).map(([name, n]) => ({ label: name, value: n }))} />
          </Card>
        )}
        {progressCats.length > 0 && (
          <Card title="Progress" subtitle="Finished, out of everything with a status">
            <Bars
              rows={progressCats
                .map((c) => {
                  const mine = all.filter((w) => w.categoryId === c.id && w.status && w.status !== "not-interested");
                  const done = mine.filter((w) => w.status === "finished").length;
                  return { c, done, total: mine.length };
                })
                .filter((x) => x.total > 0)
                .map(({ c, done, total }) => ({
                  label: c.name,
                  value: Math.round((done / total) * 100),
                  text: `${done} of ${total}`,
                  href: `/?cat=${c.slug}&status=backlog`,
                  style: categoryStyle(c.color),
                  dotClass: "cat-dot",
                }))}
            />
          </Card>
        )}
        {mostPlayed.length > 0 && (
          <Card title="Most time spent">
            <ul className="space-y-2">
              {mostPlayed.map((w) => {
                const c = catById.get(w.categoryId);
                return (
                  <li key={w.id}>
                    <Link href={`/items/${w.slug}`} className="flex items-center gap-3 hover:text-accent">
                      <div className="w-8 shrink-0">
                        <Cover src={w.cover} title={w.title} color={c?.color ?? "slate"} icon={c?.icon} shape={c?.coverShape} rounded="rounded" />
                      </div>
                      <span className="min-w-0 flex-1 truncate text-sm font-medium">{w.title}</span>
                      <span className="tabular text-sm text-fg-2">{formatHours(w.hours)}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </Card>
        )}
        {editor && byYear.length > 0 && (
          <Card title="Spending by year" subtitle="By the date you got each copy">
            <Bars rows={byYear.map(([y, v]) => ({ label: y, value: v, text: formatMoney(v, currency) }))} />
          </Card>
        )}
      </div>
    </div>
  );
}
