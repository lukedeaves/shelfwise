import { weeklyStreaks } from "home-design";
import { getWeekStart } from "@/lib/preferences";
import { Activity, CalendarDays, CheckCircle2, Clock, Flame } from "lucide-react";
import { getOpenLoans, getRecentActivity } from "@/lib/collection";
import { getCategories } from "@/lib/categories";
import { isEditor } from "@/lib/auth";
import { EmptyState, PageTitle, Stat } from "@/components/ui";
import { ActivityList, LoanList, QuickLog } from "@/components/activity/activity-client";
import { ActivityNav } from "@/components/activity/activity-nav";
import { formatHours } from "@/lib/utils";

export const metadata = { title: "Activity" };

export default async function ActivityPage() {
  const [entries, loans, categories, editor, weekStartsOn] = await Promise.all([getRecentActivity(), getOpenLoans(), getCategories(), isEditor(), getWeekStart()]);
  const visible = new Set(categories.map((c) => c.id));
  const list = entries.filter((e) => visible.has(e.work.categoryId));
  const now = new Date();
  const thisMonth = list.filter((e) => {
    const d = new Date(e.date);
    return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
  });
  const finishedThisYear = new Set(list.filter((e) => e.completed && new Date(e.date).getFullYear() === now.getFullYear()).map((e) => e.work.id)).size;
  const monthMinutes = thisMonth.reduce((s, e) => s + (e.minutes ?? 0), 0);

  // Weeks in a row with something logged, counted the same way as Stats (weeks start as set in Settings → General)
  const streak = weeklyStreaks(list.map((e) => ({ date: e.date })), new Date(), weekStartsOn).current;

  return (
    <div>
      <PageTitle title="Activity" description="What you've played, watched, read and listened to, and what's out on loan." actions={editor ? <QuickLog /> : undefined} />
      <ActivityNav />
      <div className="mb-8 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat icon={CalendarDays} label="This month" value={thisMonth.length} hint={thisMonth.length === 1 ? "entry" : "entries"} />
        <Stat icon={Clock} label="Time this month" value={formatHours(monthMinutes / 60)} />
        <Stat icon={CheckCircle2} label={`Finished in ${now.getFullYear()}`} value={finishedThisYear} />
        <Stat icon={Flame} label="Weeks in a row" value={streak} hint="with something logged" />
      </div>
      {loans.length > 0 && (
        <section className="mb-10">
          <h2 className="mb-3 font-display text-xl font-semibold">On loan</h2>
          <LoanList loans={loans} />
        </section>
      )}
      {list.length === 0 ? (
        <EmptyState icon={Activity} title="Nothing logged yet">
          {editor ? "Use “Log something”, or the log button on any item's page." : "No activity has been logged."}
        </EmptyState>
      ) : (
        <ActivityList entries={list} />
      )}
    </div>
  );
}
