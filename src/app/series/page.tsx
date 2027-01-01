import Link from "next/link";
import { Layers } from "lucide-react";
import { getAllSeries } from "@/lib/collection";
import { getCategories } from "@/lib/categories";
import { isEditor } from "@/lib/auth";
import { EmptyState, PageTitle } from "@/components/ui";
import { SeriesShelf } from "@/components/series/series-shelf";
import { NewSeriesButton } from "@/components/series/series-editor";

export const metadata = { title: "Series" };

export default async function SeriesPage() {
  const [all, categories, editor] = await Promise.all([getAllSeries(), getCategories(), isEditor()]);
  const visible = new Set(categories.map((c) => c.id));
  const series = all.map((s) => ({ ...s, entries: s.entries.filter((e) => visible.has(e.work.categoryId)) }));
  return (
    <div>
      <PageTitle
        title="Series"
        description="Franchises in play or watch order. Faded covers are the gaps you don't own yet."
        actions={editor ? <NewSeriesButton /> : undefined}
      />
      {series.length === 0 ? (
        <EmptyState icon={Layers} title="No series yet">
          {editor ? "Make one here, or use “Add to series” on any item's page." : "Nothing has been grouped into a series yet."}
        </EmptyState>
      ) : (
        <div className="space-y-10">
          {series.map((s) => {
            const owned = s.entries.filter((e) => e.work.owned).length;
            const done = s.entries.filter((e) => e.work.status === "finished").length;
            return (
              <section key={s.id}>
                <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                  <Link href={`/series/${s.slug}`} className="font-display text-2xl font-semibold hover:text-accent">
                    {s.name}
                  </Link>
                  <p className="tabular text-sm text-fg-3">
                    Own {owned} of {s.entries.length}
                    {done > 0 && ` · ${done} finished`}
                  </p>
                </div>
                <ProgressBar owned={owned} total={s.entries.length} />
                {s.entries.length === 0 ? <p className="text-sm text-fg-3">Empty. Open it to add items.</p> : <SeriesShelf series={s} size="sm" />}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}

function ProgressBar({ owned, total }: { owned: number; total: number }) {
  if (total === 0) return null;
  return (
    <div className="mb-3 h-1.5 overflow-hidden rounded-full bg-surface-3" role="progressbar" aria-valuenow={owned} aria-valuemax={total} aria-label="How much of the series you own">
      <div className="h-full rounded-full bg-accent" style={{ width: `${(owned / total) * 100}%` }} />
    </div>
  );
}
