import { BarChart3 } from "lucide-react";
import { dailySeries, dayOfWeek, monthlySeries, tally, weeklyStreaks } from "home-design";
import { getLibrary, getRecentActivity, getWishlist } from "@/lib/collection";
import { getCategories } from "@/lib/categories";
import { isEditor } from "@/lib/auth";
import { db } from "@/lib/db";
import { isOwned, matchesOwnership } from "@/lib/library-filter";
import { EmptyState, PageTitle } from "@/components/ui";
import { ActivityNav } from "@/components/activity/activity-nav";
import { StatsDashboard, type ShelfStats } from "@/components/stats/stats-dashboard";
import { formatMoney } from "@/lib/fields";
import { getWeekStart } from "@/lib/preferences";

export const metadata = { title: "Stats" };

export default async function StatsPage() {
  const editor = await isEditor();
  const [works, categories, wishlist, recent, weekStartsOn] = await Promise.all([getLibrary({ includePrivate: editor }), getCategories(), getWishlist(), getRecentActivity(40), getWeekStart()]);
  const visible = new Set(categories.map((c) => c.id));
  // Items included in another's edition are counted as part of it (their play is already in its hours)
  // Also only Everything's categories, matching the library's Everything view
  const all = works.filter((w) => visible.has(w.categoryId) && w.partOf.length === 0 && categories.some((c) => c.id === w.categoryId && c.inEverything));
  if (all.length === 0) {
    return (
      <div>
        <PageTitle title="Stats" />
        <ActivityNav />
        <EmptyState icon={BarChart3} title="Nothing to count yet">
          Add a few things and come back.
        </EmptyState>
      </div>
    );
  }

  const now = new Date();
  const yearStart = new Date(now.getFullYear(), 0, 1);
  const ids = new Set(all.map((w) => w.id));
  const byId = new Map(all.map((w) => [w.id, w]));
  const catById = new Map(categories.map((c) => [c.id, c]));
  const prisma = await db();
  const [activities, copyRows] = await Promise.all([
    prisma.activity.findMany({ select: { workId: true, date: true, minutes: true, completed: true } }),
    prisma.copy.findMany({ where: { state: "owned" }, select: { price: true, acquiredOn: true, createdAt: true, edition: { select: { workId: true } } } }),
  ]);
  const acts = activities.filter((a) => ids.has(a.workId));
  const mine = copyRows.filter((c) => ids.has(c.edition.workId));
  const gotOn = (c: (typeof mine)[number]) => c.acquiredOn ?? c.createdAt;

  const owned = all.filter(isOwned);
  const copies = all.flatMap((w) => w.copies);
  const thisYear = acts.filter((a) => a.date >= yearStart);
  const currency = process.env.SHELFWISE_CURRENCY?.trim().toUpperCase() || "GBP";
  const priced = mine.filter((c) => c.price !== null);
  const years = new Map<string, number>();
  for (const c of priced) years.set(String(gotOn(c).getFullYear()), (years.get(String(gotOn(c).getFullYear())) ?? 0) + (c.price ?? 0));
  const catInfo = (id: string) => {
    const c = catById.get(id)!;
    return { name: c.name, slug: c.slug, color: c.color };
  };

  const stats: ShelfStats = {
    year: now.getFullYear(),
    editor,
    owned: owned.length,
    copies: copies.length,
    wishlist: wishlist.filter((w) => visible.has(w.work.categoryId)).length,
    seen: all.filter((w) => matchesOwnership(w, "seen") && w.lastActivity).length,
    finished: all.filter((w) => w.status === "finished").length,
    finishedThisYear: new Set(thisYear.filter((a) => a.completed).map((a) => a.workId)).size,
    hours: all.reduce((s, w) => s + w.hours, 0),
    sessionsThisYear: thisYear.length,
    itemsThisYear: new Set(thisYear.map((a) => a.workId)).size,
    addedThisYear: mine.filter((c) => gotOn(c) >= yearStart).length,
    weekStartsOn,
    streak: weeklyStreaks(acts.map((a) => ({ date: a.date })), now, weekStartsOn),
    spent: editor && priced.length ? formatMoney(priced.reduce((s, c) => s + (c.price ?? 0), 0), currency) : null,
    activity: monthlySeries(acts.map((a) => ({ date: a.date, weight: a.minutes ?? 0 })), 24, now),
    added: monthlySeries(mine.map((c) => ({ date: gotOn(c) })), 24, now),
    daily: dailySeries(acts.map((a) => ({ date: a.date })), now, weekStartsOn),
    weekdays: dayOfWeek(acts.map((a) => ({ date: a.date })), weekStartsOn),
    byCategory: categories
      .map((c) => ({ ...catInfo(c.id), count: owned.filter((w) => w.categoryId === c.id).length }))
      .filter((x) => x.count > 0)
      .sort((a, b) => b.count - a.count),
    progress: categories
      .filter((c) => c.hasStatus)
      .map((c) => {
        const tracked = all.filter((w) => w.categoryId === c.id && w.status && w.status !== "not-interested");
        return { ...catInfo(c.id), count: 0, done: tracked.filter((w) => w.status === "finished").length, total: tracked.length };
      })
      .filter((x) => x.total > 0),
    stores: tally(copies.map((c) => c.storefront)),
    formats: tally(copies.map((c) => c.format)),
    platforms: tally(copies.map((c) => c.platform)),
    spending: editor
      ? [...years]
          .sort((a, b) => b[0].localeCompare(a[0]))
          .slice(0, 8)
          .map(([label, v]) => ({ label, count: v, text: formatMoney(v, currency) }))
      : [],
    mostTime: all
      .filter((w) => w.hours > 0)
      .sort((a, b) => b.hours - a.hours)
      .slice(0, 8)
      .map((w) => {
        const c = catById.get(w.categoryId);
        return { id: w.id, slug: w.slug, title: w.title, hours: w.hours, cover: w.cover, color: c?.color ?? "slate", icon: c?.icon ?? null, shape: c?.coverShape ?? null };
      }),
    recent: recent
      .filter((a) => byId.has(a.work.id))
      .slice(0, 12)
      .map((a) => {
        const w = byId.get(a.work.id)!;
        const c = catById.get(w.categoryId);
        return { id: a.id, date: a.date, title: w.title, slug: w.slug, where: a.where, category: c?.singular ?? c?.name ?? "", color: c?.color ?? "slate", minutes: a.minutes };
      }),
  };

  return (
    <div>
      <PageTitle title="Stats" description="Your collection in numbers." />
      <ActivityNav />
      <StatsDashboard s={stats} />
    </div>
  );
}
