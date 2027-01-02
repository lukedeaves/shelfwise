import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { Clock, Trophy, CalendarClock, Package, Heart } from "lucide-react";
import { getWorkDetail } from "@/lib/collection";
import { isEditor } from "@/lib/auth";
import { getCategories } from "@/lib/categories";
import { activeFields } from "@/lib/types";
import { formatFieldValue } from "@/lib/fields";
import { categoryStyle, paletteOf } from "@/lib/palette";
import { CategoryIcon } from "@/lib/icons";
import { Cover } from "@/components/covers/cover";
import { Backdrop } from "home-design";
import { StatusBadge, Card, Tag } from "@/components/ui";
import { CopiesSection } from "@/components/item/copies-section";
import { AddOnsPanel } from "@/components/item/add-ons-panel";
import { ActivitySection, ItemQuickControls, RelatedPanel, SeriesPanel, WishlistPanel } from "@/components/item/item-panels";
import { formatHours, relativeDay } from "@/lib/utils";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const w = await getWorkDetail((await params).slug);
  return { title: w?.title ?? "Not found" };
}

export default async function ItemPage({ params }: Props) {
  const { slug } = await params;
  const editor = await isEditor();
  const [work, categories] = await Promise.all([getWorkDetail(slug, { includePrivate: editor }), getCategories({ includeArchived: true })]);
  if (!work) notFound();
  const category = categories.find((c) => c.id === work.categoryId);
  if (!category) notFound();
  const currency = process.env.SHELFWISE_CURRENCY?.trim().toUpperCase() || "GBP";

  const facts = activeFields(category, "work")
    .map((d) => ({ def: d, text: formatFieldValue(d, work.attributes[d.key], currency) }))
    .filter((f) => f.text);
  const shortFacts = facts.filter((f) => f.def.type !== "longtext");
  const longFacts = facts.filter((f) => f.def.type === "longtext");
  const owned = work.editions.flatMap((e) => e.copies).filter((c) => c.state === "owned").length;
  const ownedVia = work.includedIn.filter((i) => i.owned);

  return (
    <div style={categoryStyle(category.color)}>
      {/* Header with the blurred cover behind it */}
      <section className="relative isolate -mx-4 -mt-6 mb-8 px-4 pb-8 pt-8 sm:-mx-6 sm:-mt-8 sm:px-6 sm:pt-12">
        <Backdrop src={work.cover} fallbackColor={paletteOf(category.color).strong} />
        <div className="flex flex-col gap-6 sm:flex-row sm:items-end">
          <div className="mx-auto w-44 shrink-0 sm:mx-0 sm:w-56">
            <div className="shadow-lift rounded-xl">
              <Cover src={work.cover} title={work.title} color={category.color} icon={category.icon} shape={category.coverShape} rounded="rounded-xl" priority />
            </div>
          </div>
          <div className="min-w-0 flex-1">
            <Link href={`/?cat=${category.slug}`} className="cat-fg mb-2 inline-flex items-center gap-1.5 text-sm font-semibold hover:underline">
              <CategoryIcon name={category.icon} className="h-4 w-4" /> {category.singular}
            </Link>
            <h1 className="font-display text-4xl font-semibold leading-tight tracking-tight sm:text-5xl">{work.title}</h1>
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-fg-2">
              {work.year && <span className="tabular font-medium">{work.year}</span>}
              {category.hasStatus && <StatusBadge status={work.status} verb={category.verb} />}
              <span className="flex items-center gap-1.5">
                {owned > 0 || ownedVia.length > 0 ? (
                  <>
                    <Package className="h-4 w-4" /> {owned > 0 ? `Owned ×${owned}` : `In ${ownedVia[0].work.title}`}
                  </>
                ) : work.wishlist.length > 0 ? (
                  <span className="flex items-center gap-1.5 text-accent">
                    <Heart className="h-4 w-4 fill-current" /> On your wishlist
                  </span>
                ) : (
                  <span className="text-fg-3">Not owned</span>
                )}
              </span>
              {category.tracksHours && work.hours > 0 && (
                <span
                  className="tabular flex items-center gap-1.5"
                  title={work.includedPlay.length ? `Includes ${work.includedPlay.map((p) => `${formatHours(p.hours)} in ${p.title}`).join(", ")}` : undefined}
                >
                  <Clock className="h-4 w-4" /> {formatHours(work.hours)} {category.verb}
                  {work.includedPlay.length > 0 && <span className="text-fg-3">(incl. {work.includedPlay.length === 1 ? work.includedPlay[0].title : `${work.includedPlay.length} included items`})</span>}
                </span>
              )}
              {work.achievementsTotal ? (
                <span className="tabular flex items-center gap-1.5">
                  <Trophy className="h-4 w-4" /> {work.achievementsDone ?? 0}/{work.achievementsTotal}
                </span>
              ) : null}
              {work.lastActivity && (
                <span className="flex items-center gap-1.5">
                  <CalendarClock className="h-4 w-4" /> Last {category.verb} {relativeDay(new Date(work.lastActivity)).toLowerCase()}
                </span>
              )}
            </div>
            {shortFacts.length > 0 && (
              <dl className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm">
                {shortFacts.map((f) => (
                  <div key={f.def.key} className="min-w-0">
                    <dt className="text-[11px] font-semibold uppercase tracking-wider text-fg-3">{f.def.label}</dt>
                    <dd className="max-w-xs truncate text-fg" title={f.text}>
                      {f.text}
                    </dd>
                  </div>
                ))}
              </dl>
            )}
            <div className="mt-5">
              <ItemQuickControls work={work} category={category} />
            </div>
          </div>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-6">
          <CopiesSection work={work} category={category} />
          <AddOnsPanel work={work} categoryKey={category.key} />
          {(work.description || work.notes || longFacts.length > 0) && (
            <Card title="About">
              <div className="space-y-4 text-sm leading-relaxed">
                {work.description && <p className="whitespace-pre-line text-fg-2">{work.description}</p>}
                {longFacts.map((f) => (
                  <div key={f.def.key}>
                    <h3 className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-fg-3">{f.def.label}</h3>
                    <p className="whitespace-pre-line text-fg-2">{f.text}</p>
                  </div>
                ))}
                {work.notes && (
                  <div className="rounded-lg bg-surface-2 p-3">
                    <h3 className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-fg-3">Your notes</h3>
                    <p className="whitespace-pre-line">{work.notes}</p>
                  </div>
                )}
              </div>
            </Card>
          )}
          <ActivitySection work={work} category={category} />
        </div>
        <aside className="space-y-6">
          <WishlistPanel work={work} category={category} />
          <SeriesPanel work={work} category={category} />
          <RelatedPanel work={work} />
          {category.archived && (
            <Tag tone="warn">This category is archived</Tag>
          )}
        </aside>
      </div>
    </div>
  );
}
