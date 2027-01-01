"use client";
import Link from "next/link";
import { Heart, Plus } from "lucide-react";
import type { SeriesView } from "@/lib/collection";
import { useApp } from "@/components/app-context";
import { useEditor } from "@/components/auth/editor-context";
import { useApi } from "@/components/use-api";
import { Cover } from "@/components/covers/cover";
import { StatusIcon } from "@/components/ui";
import { categoryStyle } from "@/lib/palette";
import { coverRatio, statusLabel } from "@/lib/kinds";
import { cn } from "@/lib/utils";

/**
 * A series as a shelf: covers in order, each showing progress. Things you
 * don't own are faded with a dashed outline and a one-click "Add to wishlist".
 */
export function SeriesShelf({ series, size = "md" }: { series: SeriesView; size?: "sm" | "md" }) {
  const { categories } = useApp();
  const editor = useEditor();
  const { call } = useApi();
  const w = size === "sm" ? "w-24" : "w-32 sm:w-36";

  return (
    <div className="shelf-scroll -mx-1 flex gap-3 overflow-x-auto px-1 pb-3 pt-1">
      {series.entries.map((e, i) => {
        const c = categories.find((x) => x.id === e.work.categoryId);
        const missing = !e.work.owned;
        return (
          <div key={e.id} className={cn("shrink-0", w)} style={categoryStyle(c?.color)}>
            <Link href={`/items/${e.work.slug}`} className="group block">
              <div className={cn("cover-lift relative rounded-lg", missing && "outline-2 outline-dashed outline-offset-2 outline-line-strong")}>
                <Cover src={e.work.cover} title={e.work.title} color={c?.color ?? "slate"} icon={c?.icon} shape={c?.coverShape} muted={missing} />
                <span className="tabular absolute left-1.5 top-1.5 flex h-6 min-w-6 items-center justify-center rounded-full bg-black/65 px-1.5 text-[11px] font-bold text-white">
                  {i + 1}
                </span>
                {e.work.status && e.work.status !== "backlog" && (
                  <span className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-black/55 [&_svg]:h-3.5 [&_svg]:w-3.5" title={statusLabel(e.work.status, c?.verb)}>
                    <StatusIcon status={e.work.status} className="!text-white" />
                  </span>
                )}
                {missing && (
                  <span className="absolute inset-x-0 bottom-0 rounded-b-lg bg-gradient-to-t from-black/85 to-transparent px-2 pb-1.5 pt-6 text-center text-[11px] font-semibold uppercase tracking-wider text-white">
                    {e.work.wanted ? "Wanted" : "Missing"}
                  </span>
                )}
              </div>
              <p className="mt-2 line-clamp-2 text-[13px] font-medium leading-snug group-hover:text-accent">
                {e.label && <span className="text-fg-3">{e.label} · </span>}
                {e.work.title}
              </p>
              {e.work.year && <p className="tabular text-xs text-fg-3">{e.work.year}</p>}
            </Link>
            {missing && !e.work.wanted && editor && (
              <button
                type="button"
                onClick={() => call("/api/wishlist", "POST", { workId: e.work.id })}
                className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-semibold text-accent hover:bg-accent hover:text-accent-fg"
              >
                <Heart className="h-3 w-3" /> Add to wishlist
              </button>
            )}
          </div>
        );
      })}
      {editor && size === "md" && (
        <Link
          href={`/items/new?series=${series.id}&want=1`}
          className={cn("flex shrink-0 flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed border-line-strong text-xs font-medium text-fg-3 hover:border-accent hover:text-accent", w)}
          style={{ aspectRatio: coverRatio(categories.find((x) => x.id === series.entries[series.entries.length - 1]?.work.categoryId)?.coverShape ?? "portrait") }}
        >
          <Plus className="h-5 w-5" /> Add next
        </Link>
      )}
    </div>
  );
}
