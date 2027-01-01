import Link from "next/link";
import { Heart, HandHelping, Star } from "lucide-react";
import { Cover } from "./cover";
import { StatusIcon } from "@/components/ui";
import type { CategoryInfo } from "@/lib/types";
import type { LibraryWork } from "@/lib/collection";
import { categoryStyle } from "@/lib/palette";
import { cn } from "@/lib/utils";

/** Short marks for where a copy is owned: "Steam", "GOG", "PS5 disc"… */
export function ownershipMarks(copies: LibraryWork["copies"]): string[] {
  const marks = copies.map((c) => {
    if (c.storefront && c.storefront !== "Retail") return c.storefront;
    const parts = [c.platform, c.format].filter(Boolean);
    return parts.join(" ") || c.editionName || "Copy";
  });
  return Array.from(new Set(marks));
}

export function CoverTile({ work, category, showCategory }: { work: LibraryWork; category: CategoryInfo | undefined; showCategory?: boolean }) {
  const owned = work.copies.length > 0 || work.ownedVia.length > 0;
  const marks = ownershipMarks(work.copies);
  const onLoan = work.copies.some((c) => c.onLoanTo);
  return (
    <Link href={`/items/${work.slug}`} className="group block focus:outline-none" style={categoryStyle(category?.color)}>
      <div className="cover-lift relative rounded-lg">
        <Cover
          src={work.cover}
          title={work.title}
          color={category?.color ?? "slate"}
          icon={category?.icon}
          shape={category?.coverShape}
          muted={!owned}
        />
        <div className="absolute left-1.5 top-1.5 flex gap-1">
          {work.status && work.status !== "backlog" && (
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-black/55 backdrop-blur-sm [&_svg]:h-3.5 [&_svg]:w-3.5">
              <StatusIcon status={work.status} className="!text-white" />
            </span>
          )}
          {work.favourite && (
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-black/55 text-amber-300 backdrop-blur-sm" title="Favourite">
              <Star className="h-3.5 w-3.5 fill-current" />
            </span>
          )}
        </div>
        <div className="absolute right-1.5 top-1.5 flex flex-col items-end gap-1">
          {work.copies.length > 1 && (
            <span className="tabular rounded-full bg-black/65 px-1.5 py-0.5 text-[11px] font-bold text-white backdrop-blur-sm" title={`Owned ${work.copies.length} times`}>
              ×{work.copies.length}
            </span>
          )}
          {onLoan && (
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-amber-500/90 text-white" title="On loan">
              <HandHelping className="h-3.5 w-3.5" />
            </span>
          )}
        </div>
        {!owned && (
          <div className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-1 rounded-b-lg bg-gradient-to-t from-black/80 to-transparent px-2 pb-1.5 pt-6 text-[11px] font-semibold uppercase tracking-wider text-white">
            {work.wanted ? (
              <>
                <Heart className="h-3 w-3 fill-current text-pink-300" /> Wanted
              </>
            ) : (
              "Not owned"
            )}
          </div>
        )}
      </div>
      <div className="mt-2 px-0.5">
        <p className="line-clamp-2 text-[13px] font-medium leading-snug text-fg group-hover:text-accent">{work.title}</p>
        <div className="mt-0.5 flex items-center gap-1.5 text-xs text-fg-3">
          {showCategory && <span className="cat-dot h-1.5 w-1.5 shrink-0 rounded-full" />}
          {work.year && <span className="tabular">{work.year}</span>}
          {marks.length > 0 && (
            <span className={cn("truncate", work.year && "before:mr-1.5 before:content-['·']")} title={marks.join(", ")}>
              {marks.slice(0, 2).join(", ")}
              {marks.length > 2 && ` +${marks.length - 2}`}
            </span>
          )}
          {!marks.length && work.ownedVia.length > 0 && (
            <span className={cn("truncate", work.year && "before:mr-1.5 before:content-['·']")} title={`Included in ${work.ownedVia.join(", ")}`}>
              In {work.ownedVia[0]}
            </span>
          )}
        </div>
      </div>
    </Link>
  );
}

export function CoverGrid({ children, dense }: { children: React.ReactNode; dense?: boolean }) {
  return (
    <div
      className={cn(
        "grid gap-x-4 gap-y-6",
        dense
          ? "grid-cols-[repeat(auto-fill,minmax(110px,1fr))]"
          : "grid-cols-[repeat(auto-fill,minmax(132px,1fr))] sm:grid-cols-[repeat(auto-fill,minmax(150px,1fr))]",
      )}
    >
      {children}
    </div>
  );
}
