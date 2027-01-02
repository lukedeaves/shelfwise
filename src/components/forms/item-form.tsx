"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import Link from "next/link";
import type { WorkRef } from "@/lib/collection";
import { Heart, Package, Eye, Star } from "lucide-react";
import { useApp } from "@/components/app-context";
import { useApi } from "@/components/use-api";
import { Button, Card, Checkbox, ErrorText, FormField, Input, Select, Textarea } from "@/components/ui";
import { FieldGrid, MoneyInput } from "./field-input";
import { CoverInput } from "./photo-input";
import { CopyFields, copyPayload, emptyCopy, type CopyDraft } from "./copy-fields";
import { LookupPanel, type LookupResult } from "./lookup-panel";
import { activeFields, forCategory, type CategoryInfo } from "@/lib/types";
import { PLAY_STATUSES, coverRatio, placesFor, seenPhrase, statusLabel } from "@/lib/kinds";
import { CategoryIcon } from "@/lib/icons";
import { categoryStyle } from "@/lib/palette";
import type { Attributes } from "@/lib/fields";
import { cn, inSentence, toDateInput } from "@/lib/utils";

export interface ItemDraft {
  id?: string;
  categoryId: string;
  title: string;
  year: string;
  description: string;
  cover: string | null;
  attributes: Attributes;
  status: string;
  rating: number | null;
  favourite: boolean;
  notes: string;
  hoursOffset: string;
  achievementsDone: string;
  achievementsTotal: string;
}

type Ownership = "own" | "want" | "seen";

export function ItemForm({
  mode,
  initial,
  context,
}: {
  mode: "new" | "edit";
  initial: ItemDraft;
  /** Extra details when adding from elsewhere, e.g. filling a gap in a series. */
  context?: { seriesId?: string; seriesName?: string; seriesPosition?: number; relation?: { type: string; toId: string; toTitle: string }; ownership?: Ownership };
}) {
  const router = useRouter();
  const { categories, lists, currency } = useApp();
  const { call, busy, error } = useApi();
  const [draft, setDraft] = useState<ItemDraft>(initial);
  const [ownership, setOwnership] = useState<Ownership>(context?.ownership ?? "own");
  const [editionName, setEditionName] = useState("");
  const [edition, setEdition] = useState({ releaseDate: "", barcode: "", isbn: "", catalogueNumber: "", attributes: {} as Attributes });
  const [copy, setCopy] = useState<CopyDraft>(emptyCopy());
  const [wish, setWish] = useState({ priority: 2, maxPrice: null as number | null, note: "", platformId: "", storefrontId: "", formatId: "" });
  const [seen, setSeen] = useState({ date: toDateInput(new Date()), place: "", completed: true });
  const [addAnother, setAddAnother] = useState(false);

  const category: CategoryInfo | undefined = categories.find((c) => c.id === draft.categoryId);

  // Warn before adding something that's already catalogued
  const [similar, setSimilar] = useState<WorkRef[]>([]);
  useEffect(() => {
    if (mode !== "new") return;
    const term = draft.title.trim();
    const controller = new AbortController();
    const t = setTimeout(() => {
      if (term.length < 3) return setSimilar([]);
      fetch(`/api/works/search?q=${encodeURIComponent(term)}`, { signal: controller.signal })
        .then((r) => r.json())
        .then((d) => setSimilar(((d.results ?? []) as WorkRef[]).filter((w) => w.categoryId === draft.categoryId).slice(0, 3)))
        .catch(() => {});
    }, 350);
    return () => {
      clearTimeout(t);
      controller.abort();
    };
  }, [draft.title, draft.categoryId, mode]);
  const set = <K extends keyof ItemDraft>(k: K, v: ItemDraft[K]) => setDraft((d) => ({ ...d, [k]: v }));

  function applyLookup(r: LookupResult) {
    setDraft((d) => ({
      ...d,
      title: r.title || d.title,
      year: r.year ? String(r.year) : d.year,
      description: r.description ?? d.description,
      cover: r.cover ?? d.cover,
      attributes: { ...d.attributes, ...stripEmpty(r.attributes) },
    }));
    if (r.edition) {
      if (r.edition.name && category?.hasEditions) setEditionName(r.edition.name);
      setEdition((e) => ({
        releaseDate: r.edition?.releaseDate ?? e.releaseDate,
        barcode: r.edition?.barcode ?? e.barcode,
        isbn: r.edition?.isbn ?? e.isbn,
        catalogueNumber: r.edition?.catalogueNumber ?? e.catalogueNumber,
        attributes: { ...e.attributes, ...stripEmpty(r.edition?.attributes ?? {}) },
      }));
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!category) return;
    const work = {
      categoryId: draft.categoryId,
      title: draft.title,
      year: draft.year || null,
      description: draft.description || null,
      cover: draft.cover,
      attributes: draft.attributes,
      status: category.hasStatus ? draft.status || null : null,
      rating: draft.rating,
      favourite: draft.favourite,
      notes: draft.notes || null,
      ...(category.tracksHours
        ? { hoursOffset: draft.hoursOffset || 0, achievementsDone: draft.achievementsDone || null, achievementsTotal: draft.achievementsTotal || null }
        : {}),
    };
    if (mode === "edit" && draft.id) {
      const res = await call<{ slug: string }>(`/api/works/${draft.id}`, "PATCH", work, { refresh: false });
      if (res) {
        router.push(`/items/${res.slug}`);
        router.refresh();
      }
      return;
    }
    const res = await call<{ slug: string }>(
      "/api/works",
      "POST",
      {
        ...work,
        edition: {
          name: category.hasEditions ? editionName || null : null,
          releaseDate: edition.releaseDate || null,
          barcode: edition.barcode || null,
          isbn: edition.isbn || null,
          catalogueNumber: edition.catalogueNumber || null,
          attributes: edition.attributes,
        },
        copy: ownership === "own" ? copyPayload(copy) : null,
        wishlist:
          ownership === "want"
            ? {
                priority: wish.priority,
                maxPrice: wish.maxPrice,
                note: wish.note || null,
                platformId: wish.platformId || null,
                storefrontId: wish.storefrontId || null,
                formatId: wish.formatId || null,
                editionId: editionName ? "new" : null,
              }
            : null,
        seen: ownership === "seen" && category.hasActivity ? { date: seen.date, place: seen.place || null, completed: category.hasStatus && seen.completed } : null,
        seriesId: context?.seriesId,
        seriesPosition: context?.seriesPosition,
        relation: context?.relation ? { type: context.relation.type, toId: context.relation.toId } : undefined,
      },
      { refresh: false },
    );
    if (!res) return;
    if (addAnother) {
      // Keep the category and where-it's-owned; clear the rest for the next one
      setDraft({ ...initial, categoryId: draft.categoryId });
      setEditionName("");
      setEdition({ releaseDate: "", barcode: "", isbn: "", catalogueNumber: "", attributes: {} });
      setCopy((c) => ({ ...emptyCopy(), storefrontId: c.storefrontId, platformId: c.platformId, formatId: c.formatId, locationId: c.locationId }));
      window.scrollTo({ top: 0, behavior: "smooth" });
      router.refresh();
      return;
    }
    router.push(`/items/${res.slug}`);
    router.refresh();
  }

  const workFields = category ? activeFields(category, "work") : [];
  const editionFields = category ? activeFields(category, "edition") : [];

  return (
    <form onSubmit={submit} className="space-y-6">
      {/* Category */}
      <Card title={mode === "new" ? "What is it?" : "Category"}>
        <div className="flex flex-wrap gap-2">
          {categories.map((c) => {
            const on = c.id === draft.categoryId;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => set("categoryId", c.id)}
                style={categoryStyle(c.color)}
                aria-pressed={on}
                className={cn(
                  "flex h-10 items-center gap-2 rounded-xl border px-3.5 text-sm font-medium transition-colors",
                  on ? "cat-tag cat-border" : "border-line bg-surface text-fg-2 hover:border-line-strong hover:text-fg",
                )}
              >
                <CategoryIcon name={c.icon} className="cat-fg h-4 w-4" />
                {c.singular}
              </button>
            );
          })}
        </div>
        {mode === "edit" && draft.categoryId !== initial.categoryId && (
          <p className="mt-3 text-xs text-fg-3">Moving it keeps everything you&apos;ve entered. Fields the new category doesn&apos;t have are hidden, not deleted.</p>
        )}
      </Card>

      {category && (
        <>
          {mode === "new" && <LookupPanel key={category.id} categoryKey={category.key} initialQuery={draft.title} onApply={applyLookup} />}

          <Card title="Details">
            <div className="grid gap-6 md:grid-cols-[200px_1fr]">
              <div className="mx-auto w-40 md:w-full">
                <CoverInput value={draft.cover} onChange={(v) => set("cover", v)} aspect={coverRatio(category.coverShape)} />
              </div>
              <div className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-[1fr_120px]">
                  <FormField label={<>Title <span className="text-accent">*</span></>} htmlFor="title">
                    <Input id="title" required value={draft.title} onChange={(e) => set("title", e.target.value)} autoFocus={mode === "new"} />
                  </FormField>
                  <FormField label="Year" htmlFor="year">
                    <Input id="year" type="number" inputMode="numeric" min={0} max={3000} value={draft.year} onChange={(e) => set("year", e.target.value)} />
                  </FormField>
                </div>
                {similar.length > 0 && (
                  <div className="rounded-lg bg-warn-soft px-3 py-2 text-sm">
                    <p className="font-medium text-warn">Already in your collection?</p>
                    <ul className="mt-1 space-y-0.5">
                      {similar.map((w) => (
                        <li key={w.id}>
                          <Link href={`/items/${w.slug}#copies`} className="underline-offset-2 hover:underline">
                            {w.title}
                            {w.year ? ` (${w.year})` : ""}
                          </Link>
                          <span className="text-fg-3"> · {w.owned ? "owned" : w.wanted ? "on your wishlist" : "not owned"}. To record another copy or edition, add it on that page.</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                <FieldGrid fields={workFields} values={draft.attributes} idPrefix="work" onChange={(k, v) => set("attributes", { ...draft.attributes, [k]: v })} />
                <FormField label="Description" htmlFor="description">
                  <Textarea id="description" rows={3} value={draft.description} onChange={(e) => set("description", e.target.value)} />
                </FormField>
              </div>
            </div>
          </Card>

          {mode === "new" && (
            <Card title="Do you own it?">
              <div className="mb-5 grid gap-2 sm:grid-cols-3">
                <Choice icon={Package} active={ownership === "own"} onClick={() => setOwnership("own")} title="I own it" text="Record where and how you own it." />
                <Choice icon={Heart} active={ownership === "want"} onClick={() => setOwnership("want")} title="I want it" text="Add it to your wishlist." />
                {category.hasActivity ? (
                  <Choice icon={Eye} active={ownership === "seen"} onClick={() => setOwnership("seen")} title={seenPhrase(category.verb)} text={`${category.verb[0].toUpperCase()}${category.verb.slice(1)} it somewhere, but don't own it.`} />
                ) : (
                  <Choice icon={Eye} active={ownership === "seen"} onClick={() => setOwnership("seen")} title="Just a record" text="Neither owned nor wanted." />
                )}
              </div>

              {ownership === "seen" && category.hasActivity && (
                <div className="grid gap-4 sm:grid-cols-3">
                  <FormField label={`When ${category.verb}`} htmlFor="seen-date">
                    <Input id="seen-date" type="date" value={seen.date} onChange={(e) => setSeen({ ...seen, date: e.target.value })} />
                  </FormField>
                  <FormField label="Where" htmlFor="seen-place">
                    <Select id="seen-place" value={seen.place} onChange={(e) => setSeen({ ...seen, place: e.target.value })}>
                      <option value="">Not recorded</option>
                      {placesFor(category.key).map((p) => (
                        <option key={p.value} value={p.value}>
                          {p.label}
                        </option>
                      ))}
                    </Select>
                  </FormField>
                  {category.hasStatus && (
                    <div className="flex items-end pb-2">
                      <Checkbox checked={seen.completed} onChange={(v) => setSeen({ ...seen, completed: v })} label="Finished it" />
                    </div>
                  )}
                </div>
              )}

              {ownership !== "seen" && category.hasEditions && (
                <div className="mb-5 space-y-4 rounded-xl border border-line p-4">
                  <FormField label="Edition" htmlFor="edition-name" hint="Leave blank for the standard release">
                    <Input id="edition-name" value={editionName} onChange={(e) => setEditionName(e.target.value)} placeholder={EDITION_HINT[category.key ?? ""] ?? "e.g. Deluxe edition"} />
                  </FormField>
                  <div className="grid gap-4 sm:grid-cols-3">
                    <FormField label="Released" htmlFor="edition-date">
                      <Input id="edition-date" value={edition.releaseDate} onChange={(e) => setEdition({ ...edition, releaseDate: e.target.value })} placeholder="2004 or 2004-09-22" />
                    </FormField>
                    <FormField label={category.key === "book" ? "ISBN" : "Barcode"} htmlFor="edition-code">
                      <Input
                        id="edition-code"
                        inputMode="numeric"
                        value={category.key === "book" ? edition.isbn : edition.barcode}
                        onChange={(e) => setEdition(category.key === "book" ? { ...edition, isbn: e.target.value } : { ...edition, barcode: e.target.value })}
                      />
                    </FormField>
                    <FormField label="Catalogue no." htmlFor="edition-cat">
                      <Input id="edition-cat" value={edition.catalogueNumber} onChange={(e) => setEdition({ ...edition, catalogueNumber: e.target.value })} />
                    </FormField>
                  </div>
                  <FieldGrid fields={editionFields} values={edition.attributes} idPrefix="edition" onChange={(k, v) => setEdition({ ...edition, attributes: { ...edition.attributes, [k]: v } })} />
                </div>
              )}

              {ownership === "own" && <CopyFields value={copy} onChange={setCopy} category={category} />}

              {ownership === "want" && (
                <div className="grid gap-4 sm:grid-cols-3">
                  <FormField label="Priority" htmlFor="wish-priority">
                    <Select id="wish-priority" value={wish.priority} onChange={(e) => setWish({ ...wish, priority: Number(e.target.value) })}>
                      <option value={1}>High</option>
                      <option value={2}>Medium</option>
                      <option value={3}>Low</option>
                    </Select>
                  </FormField>
                  <FormField label="Would pay up to" htmlFor="wish-max">
                    <MoneyInput id="wish-max" value={wish.maxPrice} onChange={(v) => setWish({ ...wish, maxPrice: v })} currency={currency} />
                  </FormField>
                  {forCategory(lists.storefronts, category.id).length > 0 && (
                    <FormField label="From" htmlFor="wish-store">
                      <Select id="wish-store" value={wish.storefrontId} onChange={(e) => setWish({ ...wish, storefrontId: e.target.value })}>
                        <option value="">Anywhere</option>
                        {forCategory(lists.storefronts, category.id).map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </Select>
                    </FormField>
                  )}
                  {forCategory(lists.platforms, category.id).length > 0 && (
                    <FormField label="On" htmlFor="wish-platform">
                      <Select id="wish-platform" value={wish.platformId} onChange={(e) => setWish({ ...wish, platformId: e.target.value })}>
                        <option value="">Any platform</option>
                        {forCategory(lists.platforms, category.id).map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </Select>
                    </FormField>
                  )}
                  {forCategory(lists.formats, category.id).length > 0 && (
                    <FormField label="Format" htmlFor="wish-format">
                      <Select id="wish-format" value={wish.formatId} onChange={(e) => setWish({ ...wish, formatId: e.target.value })}>
                        <option value="">Any format</option>
                        {forCategory(lists.formats, category.id).map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </Select>
                    </FormField>
                  )}
                  <FormField label="Note" htmlFor="wish-note" className="sm:col-span-3">
                    <Input id="wish-note" value={wish.note} onChange={(e) => setWish({ ...wish, note: e.target.value })} placeholder="Wait for a sale, the steelbook…" />
                  </FormField>
                </div>
              )}
            </Card>
          )}

          <Card title={category.hasStatus ? "Progress and notes" : "Notes"}>
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-3">
                {category.hasStatus && (
                  <FormField label="Progress" htmlFor="status">
                    <Select id="status" value={draft.status} onChange={(e) => set("status", e.target.value)}>
                      <option value="">No status</option>
                      {PLAY_STATUSES.map((s) => (
                        <option key={s.value} value={s.value}>
                          {statusLabel(s.value, category.verb)}
                        </option>
                      ))}
                    </Select>
                  </FormField>
                )}
                <FormField label="Your rating">
                  <Stars value={draft.rating} onChange={(v) => set("rating", v)} />
                </FormField>
                <div className="flex items-end pb-2">
                  <Checkbox checked={draft.favourite} onChange={(v) => set("favourite", v)} label="Favourite" />
                </div>
              </div>
              {category.tracksHours && (
                <div className="grid gap-4 sm:grid-cols-3">
                  <FormField label="Hours before this app" htmlFor="hours" hint="Added to logged time">
                    <Input id="hours" type="number" min={0} step="0.5" value={draft.hoursOffset} onChange={(e) => set("hoursOffset", e.target.value)} />
                  </FormField>
                  <FormField label="Achievements done" htmlFor="ach-done">
                    <Input id="ach-done" type="number" min={0} value={draft.achievementsDone} onChange={(e) => set("achievementsDone", e.target.value)} />
                  </FormField>
                  <FormField label="Achievements total" htmlFor="ach-total">
                    <Input id="ach-total" type="number" min={0} value={draft.achievementsTotal} onChange={(e) => set("achievementsTotal", e.target.value)} />
                  </FormField>
                </div>
              )}
              <FormField label="Your notes" htmlFor="notes">
                <Textarea id="notes" rows={3} value={draft.notes} onChange={(e) => set("notes", e.target.value)} />
              </FormField>
            </div>
          </Card>

          {context?.seriesName && <p className="text-sm text-fg-2">It will be added to the series “{context.seriesName}”.</p>}
          {context?.relation && <p className="text-sm text-fg-2">It will be linked to “{context.relation.toTitle}”.</p>}

          <ErrorText>{error}</ErrorText>
          <div className="sticky bottom-0 -mx-4 flex flex-wrap items-center justify-end gap-3 border-t border-line bg-[var(--glass)] px-4 py-3 backdrop-blur-xl sm:mx-0 sm:rounded-xl sm:border">
            {mode === "new" && <Checkbox checked={addAnother} onChange={setAddAnother} label="Add another after this" />}
            <Button onClick={() => router.back()}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={busy || !draft.title.trim()}>
              {busy ? "Saving…" : mode === "new" ? `Add ${inSentence(category.singular)}` : "Save changes"}
            </Button>
          </div>
        </>
      )}
    </form>
  );
}

const EDITION_HINT: Record<string, string> = {
  "video-game": "e.g. Gold Edition, Game of the Year",
  "film-tv": "e.g. 4K steelbook, Director's cut",
  music: "e.g. 2011 remaster, Deluxe",
  book: "e.g. First edition hardback",
  "board-game": "e.g. 2nd edition",
};

function stripEmpty(a: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(a).filter(([, v]) => v !== undefined && v !== null && v !== "" && !(Array.isArray(v) && v.length === 0)));
}

function Choice({ icon: Icon, active, onClick, title, text }: { icon: typeof Heart; active: boolean; onClick: () => void; title: string; text: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "flex items-start gap-3 rounded-xl border p-3 text-left transition-colors",
        active ? "border-accent bg-accent-soft" : "border-line hover:border-line-strong",
      )}
    >
      <Icon className={cn("mt-0.5 h-5 w-5 shrink-0", active ? "text-accent" : "text-fg-3")} />
      <span>
        <span className="block text-sm font-semibold">{title}</span>
        <span className="block text-xs text-fg-3">{text}</span>
      </span>
    </button>
  );
}

export function Stars({ value, onChange, size = "md" }: { value: number | null; onChange?: (v: number | null) => void; size?: "sm" | "md" }) {
  const [hover, setHover] = useState<number | null>(null);
  const shown = hover ?? value ?? 0;
  return (
    <div className="flex h-9 items-center gap-0.5" onMouseLeave={() => setHover(null)}>
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          disabled={!onChange}
          aria-label={`${n} star${n === 1 ? "" : "s"}`}
          onMouseEnter={() => onChange && setHover(n)}
          onClick={() => onChange?.(value === n ? null : n)}
          className="p-0.5 disabled:cursor-default"
        >
          <Star className={cn(size === "sm" ? "h-4 w-4" : "h-5 w-5", n <= shown ? "fill-amber-400 text-amber-400" : "text-line-strong")} />
        </button>
      ))}
    </div>
  );
}
