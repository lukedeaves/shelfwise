"use client";

import Link from "next/link";
import {
  Award,
  BarChart3,
  CalendarDays,
  CheckCircle2,
  Clock,
  Eye,
  Flame,
  Heart,
  History,
  Layers,
  Package,
  PackagePlus,
  PieChart,
  Sparkles,
  Store,
  Tag,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { BarList, Donut, EmptyHint, Heatmap, HeroStat, Leaderboard, MonthlyPanel, Panel, StatChip, Timeline, type BarRow, type DayPoint, type MonthPoint } from "home-design";
import { Cover } from "@/components/covers/cover";
import { categoryStyle } from "@/lib/palette";
import { formatHours } from "@/lib/utils";

type Named = { label: string; count: number };
type CatCount = { name: string; slug: string; color: string; count: number };

export interface ShelfStats {
  year: number;
  editor: boolean;
  weekStartsOn: number;
  owned: number;
  copies: number;
  wishlist: number;
  seen: number;
  finished: number;
  finishedThisYear: number;
  hours: number;
  sessionsThisYear: number;
  itemsThisYear: number;
  addedThisYear: number;
  streak: { current: number; longest: number };
  spent: string | null;
  activity: MonthPoint[];
  added: MonthPoint[];
  daily: DayPoint[];
  weekdays: Named[];
  byCategory: CatCount[];
  progress: (CatCount & { done: number; total: number })[];
  stores: Named[];
  formats: Named[];
  platforms: Named[];
  spending: { label: string; count: number; text: string }[];
  mostTime: { id: string; slug: string; title: string; hours: number; cover: string | null; color: string; icon: string | null; shape: string | null }[];
  recent: { id: string; date: string; title: string; slug: string; where: string | null; category: string; color: string; minutes: number | null }[];
}

const SESSIONS: [string, string] = ["session", "sessions"];
const COPIES: [string, string] = ["copy", "copies"];
const rows = (list: Named[]): BarRow[] => list.slice(0, 10).map((x) => ({ label: x.label, count: x.count }));

/** Shelfwise's stats, built from home-design's stats kit (shared with Love Cooking). */
export function StatsDashboard({ s }: { s: ShelfStats }) {
  const hasActivity = s.activity.some((m) => m.count > 0) || s.daily.some((d) => d.count > 0);
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <HeroStat icon={Package} label="Owned" value={s.owned} spark={s.added.slice(-12).map((m) => m.count)} sub={`${s.copies.toLocaleString("en-GB")} cop${s.copies === 1 ? "y" : "ies"}`} href="/?own=owned" />
        <HeroStat icon={TrendingUp} tone="good" label={`Activity in ${s.year}`} value={s.sessionsThisYear} spark={s.activity.slice(-12).map((m) => m.count)} sub={`${s.itemsThisYear} different thing${s.itemsThisYear === 1 ? "" : "s"}`} href="/activity" />
        <HeroStat icon={CheckCircle2} tone="info" label="Finished" value={s.finished} sub={`${s.finishedThisYear} in ${s.year}`} href="/?status=finished&own=everything" />
        <HeroStat icon={Clock} tone="warn" label="Time logged" value={formatHours(s.hours)} sub="from your log and Steam" />
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatChip icon={Heart} label="On the wishlist" value={s.wishlist} href="/wishlist" />
        <StatChip icon={Eye} label="Seen, not owned" value={s.seen} href="/?own=seen" />
        <StatChip icon={PackagePlus} label={`Added in ${s.year}`} value={s.addedThisYear} />
        <StatChip icon={Layers} label="Copies" value={s.copies.toLocaleString("en-GB")} />
        <StatChip icon={Flame} label="Weeks in a row" value={s.streak.current} />
        <StatChip icon={Sparkles} label="Best run (weeks)" value={s.streak.longest} />
        <StatChip icon={BarChart3} label="Categories" value={s.byCategory.length} />
        {s.spent !== null ? <StatChip icon={Wallet} label="Spent (where recorded)" value={s.spent} /> : <StatChip icon={Store} label="Stores" value={s.stores.length} />}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <MonthlyPanel className="lg:col-span-2" icon={BarChart3} title="Activity per month" data={s.activity} unit={SESSIONS} total={(m) => (m.total ? `${formatHours(m.total / 60)} logged` : null)} />
        <Panel icon={Award} title="Most time spent">
          {s.mostTime.length === 0 ? (
            <EmptyHint>Log time, or sync Steam, to fill this in.</EmptyHint>
          ) : (
            <Leaderboard
              rows={s.mostTime.map((w) => ({
                key: w.id,
                title: w.title,
                href: `/items/${w.slug}`,
                count: w.hours,
                value: formatHours(w.hours),
                leading: (
                  <div className="w-7 shrink-0">
                    <Cover src={w.cover} title={w.title} color={w.color} icon={w.icon ?? undefined} shape={(w.shape ?? undefined) as never} rounded="rounded" />
                  </div>
                ),
              }))}
            />
          )}
        </Panel>
      </div>

      <Panel icon={CalendarDays} title="Activity over the last year">
        {hasActivity ? <Heatmap data={s.daily} unit={SESSIONS} weekStartsOn={s.weekStartsOn} /> : <EmptyHint>Your calendar fills in as you log what you play, watch, read and listen to.</EmptyHint>}
      </Panel>

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel icon={PieChart} title="Owned by category">
          <Donut centre="owned" data={s.byCategory.map((c) => ({ label: c.name, count: c.count, color: "var(--cat)", style: categoryStyle(c.color), href: `/?cat=${c.slug}&own=owned` }))} />
        </Panel>
        <Panel icon={CalendarDays} title="When you're active" subtitle="Sessions on each day of the week">
          {hasActivity ? <BarList layout="inline" data={s.weekdays.map((d) => ({ label: d.label, count: d.count, color: "var(--good)" }))} /> : <EmptyHint>Patterns appear once you&apos;ve logged some activity.</EmptyHint>}
        </Panel>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <MonthlyPanel className="lg:col-span-2" icon={PackagePlus} title="Collection growth" data={s.added} unit={COPIES} />
        {s.progress.length > 0 && (
          <Panel icon={CheckCircle2} title="Progress" subtitle="Finished, out of everything with a status">
            <BarList
              data={s.progress.map((c) => ({ label: c.name, count: Math.round((c.done / c.total) * 100), text: `${c.done} of ${c.total}`, href: `/?cat=${c.slug}&status=backlog`, color: "var(--cat)", style: categoryStyle(c.color) }))}
            />
          </Panel>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-2 xl:grid-cols-3">
        <Panel icon={Store} title="Stores" subtitle="Where your copies came from">
          <BarList data={rows(s.stores)} empty="No stores recorded yet." />
        </Panel>
        <Panel icon={Tag} title="Formats">
          <BarList data={rows(s.formats)} empty="No formats recorded yet." />
        </Panel>
        {s.platforms.length > 0 && (
          <Panel icon={Layers} title="Platforms">
            <BarList data={rows(s.platforms)} />
          </Panel>
        )}
        {s.spending.length > 0 && (
          <Panel icon={Wallet} title="Spending by year" subtitle="By the date you got each copy">
            <BarList data={s.spending} />
          </Panel>
        )}
      </div>

      <Panel icon={History} title="Recent activity" action={<Link href="/activity" className="text-sm font-medium text-accent hover:underline">All activity</Link>}>
        {s.recent.length === 0 ? (
          <EmptyHint>Nothing logged yet.</EmptyHint>
        ) : (
          <Timeline
            rows={s.recent.map((a) => ({
              key: a.id,
              date: a.date,
              title: a.title,
              href: `/items/${a.slug}`,
              tag: a.category,
              tagStyle: categoryStyle(a.color),
              right: [a.where, a.minutes ? formatHours(a.minutes / 60) : null].filter(Boolean).join(" · ") || undefined,
            }))}
          />
        )}
      </Panel>
    </div>
  );
}
