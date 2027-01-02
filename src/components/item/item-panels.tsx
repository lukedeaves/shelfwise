"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Heart, Layers, Link2, Pencil, Play, Plus, ShoppingBag, Star, Trash2, X, CheckCircle2 } from "lucide-react";
import type { WorkDetail, WorkRef } from "@/lib/collection";
import type { CategoryInfo } from "@/lib/types";
import { forCategory } from "@/lib/types";
import { useApp } from "@/components/app-context";
import { useEditor } from "@/components/auth/editor-context";
import { useApi } from "@/components/use-api";
import { Modal } from "home-design";
import { Button, Card, Checkbox, ErrorText, FormField, IconButton, Input, Select, Textarea, buttonClass } from "@/components/ui";
import { MoneyInput } from "@/components/forms/field-input";
import { WorkPicker } from "@/components/forms/work-picker";
import { SteamFillButton } from "@/components/item/steam-fill";
import { CopyFields, copyPayload, emptyCopy, type CopyDraft } from "@/components/forms/copy-fields";
import { Cover } from "@/components/covers/cover";
import { PLAY_STATUSES, RELATION_TYPES, placesFor, statusLabel } from "@/lib/kinds";
import { formatMoney } from "@/lib/fields";
import { categoryStyle } from "@/lib/palette";
import { cn, formatHours, relativeDay, toDateInput } from "@/lib/utils";

// ─── Header controls: progress, favourite, rating, log ─────────────────────

export function ItemQuickControls({ work, category }: { work: WorkDetail; category: CategoryInfo }) {
  const editor = useEditor();
  const { call } = useApi();
  const [logOpen, setLogOpen] = useState(false);
  const [rating, setRating] = useState(work.rating);
  const [fav, setFav] = useState(work.favourite);
  const [hover, setHover] = useState<number | null>(null);

  return (
    <div className="flex flex-wrap items-center gap-2">
      {category.hasStatus &&
        (editor ? (
          <select
            aria-label="Progress"
            value={work.status ?? ""}
            onChange={(e) => call(`/api/works/${work.id}`, "PATCH", { status: e.target.value || null })}
            className="h-9 rounded-full border border-line-strong bg-surface/80 px-3 text-sm font-medium backdrop-blur"
          >
            <option value="">No status</option>
            {PLAY_STATUSES.map((s) => (
              <option key={s.value} value={s.value}>
                {statusLabel(s.value, category.verb)}
              </option>
            ))}
          </select>
        ) : null)}
      <div className="flex h-9 items-center rounded-full border border-line-strong bg-surface/80 px-2 backdrop-blur" onMouseLeave={() => setHover(null)}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            disabled={!editor}
            aria-label={`Rate ${n} of 5`}
            onMouseEnter={() => editor && setHover(n)}
            onClick={() => {
              const next = rating === n ? null : n;
              setRating(next);
              call(`/api/works/${work.id}`, "PATCH", { rating: next });
            }}
            className="p-0.5 disabled:cursor-default"
          >
            <Star className={cn("h-4 w-4", n <= (hover ?? rating ?? 0) ? "fill-amber-400 text-amber-400" : "text-line-strong")} />
          </button>
        ))}
      </div>
      {editor && (
        <button
          type="button"
          aria-pressed={fav}
          title={fav ? "Favourite (click to remove)" : "Mark as a favourite"}
          onClick={() => {
            const next = !fav;
            setFav(next);
            call(`/api/works/${work.id}`, "PATCH", { favourite: next });
          }}
          className={cn(
            "flex h-9 items-center gap-1.5 rounded-full border px-3 text-sm font-medium backdrop-blur",
            fav ? "border-amber-400 bg-amber-400/15 text-amber-600 dark:text-amber-300" : "border-line-strong bg-surface/80 text-fg-2",
          )}
        >
          <Heart className={cn("h-4 w-4", fav && "fill-current")} /> Favourite
        </button>
      )}
      {editor && category.hasActivity && (
        <Button variant="primary" onClick={() => setLogOpen(true)} className="rounded-full">
          <Play /> {logLabel(category.verb)}
        </Button>
      )}
      {editor && (
        <Link href={`/items/${work.slug}/edit`} className={buttonClass("secondary", "md", "rounded-full bg-surface/80 backdrop-blur")}>
          <Pencil /> Edit
        </Link>
      )}
      {editor && work.editions.some((e) => e.copies.some((c) => c.externalSource === "steam")) && (
        <SteamFillButton workId={work.id} pending={work.editions.some((e) => e.copies.some((c) => c.externalSource === "steam" && !c.detailsFetchedAt))} />
      )}
      {logOpen && <ActivityModal work={work} category={category} onClose={() => setLogOpen(false)} />}
    </div>
  );
}

/** "Log a session", "Log a watch", or "Log worn" for your own verbs. */
export function logLabel(verb: string): string {
  const known: Record<string, string> = { played: "Log a session", watched: "Log a watch", read: "Log a read", listened: "Log a listen" };
  return known[verb] ?? `Log ${verb}`;
}

// ─── Activity ──────────────────────────────────────────────────────────────

export function ActivitySection({ work, category }: { work: WorkDetail; category: CategoryInfo }) {
  const editor = useEditor();
  const { call } = useApi();
  const [open, setOpen] = useState(false);
  const [showAll, setShowAll] = useState(false);
  if (!category.hasActivity) return null;
  const list = showAll ? work.activities : work.activities.slice(0, 8);
  return (
    <Card
      title="Activity"
      subtitle={work.activities.length ? `${work.activities.length} logged` : undefined}
      actions={
        editor && (
          <Button size="sm" onClick={() => setOpen(true)}>
            <Plus /> Log
          </Button>
        )
      }
    >
      {work.activities.length === 0 ? (
        <p className="text-sm text-fg-3">Nothing logged yet.{editor ? ` Log each time you've ${category.verb} it to build a history.` : ""}</p>
      ) : (
        <ol className="relative space-y-3 border-l border-line pl-4">
          {list.map((a) => (
            <li key={a.id} className="group relative">
              <span className={cn("absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full border-2 border-surface", a.completed ? "bg-good" : "bg-accent")} />
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-sm">
                    <span className="font-medium">{relativeDay(new Date(a.date))}</span>
                    {a.minutes ? <span className="tabular text-fg-2"> · {formatHours(a.minutes / 60)}</span> : null}
                    {a.completed && (
                      <span className="ml-1.5 inline-flex items-center gap-1 text-xs font-medium text-good">
                        <CheckCircle2 className="h-3 w-3" /> Finished
                      </span>
                    )}
                  </p>
                  {a.where && <p className="text-xs text-fg-3">{a.where}</p>}
                  {a.note && <p className="mt-0.5 text-sm text-fg-2">{a.note}</p>}
                </div>
                {editor && (
                  <IconButton label="Delete this entry" className="opacity-0 group-hover:opacity-100" onClick={() => confirm("Delete this entry?") && call(`/api/activity/${a.id}`, "DELETE")}>
                    <Trash2 />
                  </IconButton>
                )}
              </div>
            </li>
          ))}
        </ol>
      )}
      {work.activities.length > 8 && (
        <button type="button" onClick={() => setShowAll(!showAll)} className="mt-3 text-xs font-medium text-accent hover:underline">
          {showAll ? "Show fewer" : `Show all ${work.activities.length}`}
        </button>
      )}
      {open && <ActivityModal work={work} category={category} onClose={() => setOpen(false)} />}
    </Card>
  );
}

export function ActivityModal({ work, category, onClose }: { work: Pick<WorkDetail, "id" | "title" | "editions">; category: CategoryInfo; onClose: () => void }) {
  const { call, busy, error } = useApi();
  const copies = work.editions.flatMap((e) =>
    e.copies
      .filter((c) => c.state === "owned")
      .map((c) => ({ id: c.id, label: [e.isDefault ? null : e.name, c.storefront, c.platform, c.format].filter(Boolean).join(" · ") || "Copy" })),
  );
  const places = placesFor(category.key);
  // "Where" is one choice: one of your copies, or somewhere else (cinema, streaming…)
  const [d, setD] = useState({ date: toDateInput(new Date()), hours: "", minutes: "", where: copies.length === 1 ? `copy:${copies[0].id}` : "", note: "", completed: false });
  const copyId = d.where.startsWith("copy:") ? d.where.slice(5) : null;
  const place = d.where && !copyId ? d.where : null;
  const total = (Number(d.hours) || 0) * 60 + (Number(d.minutes) || 0);
  return (
    <Modal
      open
      onClose={onClose}
      title={`Log: ${work.title}`}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            disabled={busy}
            onClick={async () => {
              if (await call("/api/activity", "POST", { workId: work.id, date: d.date, minutes: total || null, copyId, place, note: d.note || null, completed: d.completed })) onClose();
            }}
          >
            {busy ? "Saving…" : "Save"}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-3">
          <FormField label={`When ${category.verb}`} htmlFor="act-date">
            <Input id="act-date" type="date" value={d.date} onChange={(e) => setD({ ...d, date: e.target.value })} />
          </FormField>
          <FormField label="Hours" htmlFor="act-hours">
            <Input id="act-hours" type="number" min={0} inputMode="numeric" value={d.hours} onChange={(e) => setD({ ...d, hours: e.target.value })} />
          </FormField>
          <FormField label="Minutes" htmlFor="act-min">
            <Input id="act-min" type="number" min={0} max={59} inputMode="numeric" value={d.minutes} onChange={(e) => setD({ ...d, minutes: e.target.value })} />
          </FormField>
        </div>
        <FormField label="Where" htmlFor="act-where">
          <Select id="act-where" value={d.where} onChange={(e) => setD({ ...d, where: e.target.value })}>
            <option value="">Not recorded</option>
            {copies.length > 0 && (
              <optgroup label={copies.length === 1 ? "Your copy" : "Your copies"}>
                {copies.map((c) => (
                  <option key={c.id} value={`copy:${c.id}`}>
                    {c.label}
                  </option>
                ))}
              </optgroup>
            )}
            <optgroup label="Not your copy">
              {places.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
            </optgroup>
          </Select>
        </FormField>
        <FormField label="Note" htmlFor="act-note">
          <Textarea id="act-note" rows={2} value={d.note} onChange={(e) => setD({ ...d, note: e.target.value })} />
        </FormField>
        {category.hasStatus && <Checkbox checked={d.completed} onChange={(v) => setD({ ...d, completed: v })} label="Finished it" description="Marks it as finished." />}
        <ErrorText>{error}</ErrorText>
      </div>
    </Modal>
  );
}

// ─── Wishlist ──────────────────────────────────────────────────────────────

export function WishlistPanel({ work, category }: { work: WorkDetail; category: CategoryInfo }) {
  const editor = useEditor();
  const { call } = useApi();
  const { currency } = useApp();
  const [adding, setAdding] = useState(false);
  const [buying, setBuying] = useState<WorkDetail["wishlist"][number] | null>(null);
  if (!editor && work.wishlist.length === 0) return null;
  return (
    <Card
      title={
        <span className="flex items-center gap-1.5">
          <Heart className="h-4 w-4 text-accent" /> Wishlist
        </span>
      }
      actions={
        editor && (
          <Button size="sm" variant="ghost" onClick={() => setAdding(true)}>
            <Plus /> Want
          </Button>
        )
      }
    >
      {work.wishlist.length === 0 ? (
        <p className="text-sm text-fg-3">Want it on another platform, or a better edition? Add it here.</p>
      ) : (
        <ul className="space-y-2">
          {work.wishlist.map((w) => (
            <li key={w.id} className="rounded-lg border border-line p-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-medium">{[w.edition, w.storefront, w.platform, w.format].filter(Boolean).join(" · ") || "Any version"}</p>
                  <p className="text-xs text-fg-3">
                    {["High", "Medium", "Low"][w.priority - 1]} priority
                    {w.maxPrice !== null && ` · up to ${formatMoney(w.maxPrice, currency)}`}
                  </p>
                  {w.note && <p className="mt-0.5 text-xs text-fg-2">{w.note}</p>}
                </div>
                {editor && (
                  <IconButton label="Remove from wishlist" onClick={() => call(`/api/wishlist/${w.id}`, "DELETE")}>
                    <X />
                  </IconButton>
                )}
              </div>
              {editor && (
                <Button size="sm" variant="primary" className="mt-2" onClick={() => setBuying(w)}>
                  <ShoppingBag /> I bought it
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      {adding && <WishModal work={work} category={category} onClose={() => setAdding(false)} />}
      {buying && <BoughtModal wish={buying} work={work} category={category} onClose={() => setBuying(null)} />}
    </Card>
  );
}

function WishModal({ work, category, onClose }: { work: WorkDetail; category: CategoryInfo; onClose: () => void }) {
  const { lists, currency } = useApp();
  const { call, busy, error } = useApi();
  const [d, setD] = useState({ editionId: "", platformId: "", storefrontId: "", formatId: "", priority: 2, maxPrice: null as number | null, note: "" });
  const stores = forCategory(lists.storefronts, category.id);
  const platforms = forCategory(lists.platforms, category.id);
  const formats = forCategory(lists.formats, category.id);
  return (
    <Modal
      open
      onClose={onClose}
      title="Add to wishlist"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={busy} onClick={async () => (await call("/api/wishlist", "POST", { workId: work.id, ...d })) && onClose()}>
            Add
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        {category.hasEditions && work.editions.length > 0 && (
          <FormField label="Edition" htmlFor="w-ed">
            <Select id="w-ed" value={d.editionId} onChange={(e) => setD({ ...d, editionId: e.target.value })}>
              <option value="">Any edition</option>
              {work.editions.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.isDefault ? "Standard edition" : e.name}
                </option>
              ))}
            </Select>
          </FormField>
        )}
        {stores.length > 0 && (
          <FormField label="From" htmlFor="w-st">
            <Select id="w-st" value={d.storefrontId} onChange={(e) => setD({ ...d, storefrontId: e.target.value })}>
              <option value="">Anywhere</option>
              {stores.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          </FormField>
        )}
        {platforms.length > 0 && (
          <FormField label="On" htmlFor="w-pl">
            <Select id="w-pl" value={d.platformId} onChange={(e) => setD({ ...d, platformId: e.target.value })}>
              <option value="">Any platform</option>
              {platforms.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          </FormField>
        )}
        {formats.length > 0 && (
          <FormField label="Format" htmlFor="w-fm">
            <Select id="w-fm" value={d.formatId} onChange={(e) => setD({ ...d, formatId: e.target.value })}>
              <option value="">Any format</option>
              {formats.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          </FormField>
        )}
        <FormField label="Priority" htmlFor="w-pr">
          <Select id="w-pr" value={d.priority} onChange={(e) => setD({ ...d, priority: Number(e.target.value) })}>
            <option value={1}>High</option>
            <option value={2}>Medium</option>
            <option value={3}>Low</option>
          </Select>
        </FormField>
        <FormField label="Would pay up to" htmlFor="w-max">
          <MoneyInput id="w-max" value={d.maxPrice} onChange={(v) => setD({ ...d, maxPrice: v })} currency={currency} />
        </FormField>
        <FormField label="Note" htmlFor="w-note" className="sm:col-span-2">
          <Input id="w-note" value={d.note} onChange={(e) => setD({ ...d, note: e.target.value })} />
        </FormField>
        <div className="sm:col-span-2">
          <ErrorText>{error}</ErrorText>
        </div>
      </div>
    </Modal>
  );
}

export function BoughtModal({
  wish,
  work,
  category,
  onClose,
}: {
  wish: { id: string; platformId: string | null; storefrontId: string | null; formatId: string | null; editionId: string | null };
  work: { title: string; editions: { id: string; name: string; isDefault: boolean }[] };
  category: CategoryInfo;
  onClose: () => void;
}) {
  const { call, busy, error } = useApi();
  const [edition, setEdition] = useState(wish.editionId ?? work.editions[0]?.id ?? "");
  const [draft, setDraft] = useState<CopyDraft>({
    ...emptyCopy(),
    platformId: wish.platformId ?? "",
    storefrontId: wish.storefrontId ?? "",
    formatId: wish.formatId ?? "",
    acquiredOn: toDateInput(new Date()),
  });
  return (
    <Modal
      open
      onClose={onClose}
      wide
      title={`You bought ${work.title}`}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={busy} onClick={async () => (await call(`/api/wishlist/${wish.id}/bought`, "POST", { ...copyPayload(draft), editionId: edition || null })) && onClose()}>
            {busy ? "Saving…" : "Add to my copies"}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <p className="text-sm text-fg-2">It moves from your wishlist into your copies.</p>
        {category.hasEditions && work.editions.length > 1 && (
          <FormField label="Edition" htmlFor="b-ed">
            <Select id="b-ed" value={edition} onChange={(e) => setEdition(e.target.value)}>
              {work.editions.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.isDefault ? "Standard edition" : e.name}
                </option>
              ))}
            </Select>
          </FormField>
        )}
        <CopyFields value={draft} onChange={setDraft} category={category} compact />
        <ErrorText>{error}</ErrorText>
      </div>
    </Modal>
  );
}

// ─── Series ────────────────────────────────────────────────────────────────

export function SeriesPanel({ work, category }: { work: WorkDetail; category: CategoryInfo }) {
  const editor = useEditor();
  const { categories } = useApp();
  const [adding, setAdding] = useState(false);
  if (!category.hasSeries && work.series.length === 0) return null;
  if (!editor && work.series.length === 0) return null;
  return (
    <Card
      title={
        <span className="flex items-center gap-1.5">
          <Layers className="h-4 w-4 text-fg-3" /> Series
        </span>
      }
      actions={
        editor && (
          <Button size="sm" variant="ghost" onClick={() => setAdding(true)}>
            <Plus /> Add to series
          </Button>
        )
      }
    >
      {work.series.length === 0 ? (
        <p className="text-sm text-fg-3">Part of a franchise? Add it to a series to keep them in order and spot gaps.</p>
      ) : (
        <div className="space-y-5">
          {work.series.map((s) => {
            const index = s.entries.findIndex((e) => e.work.id === work.id);
            const prev = s.entries[index - 1];
            const next = s.entries[index + 1];
            return (
              <div key={s.id}>
                <div className="mb-2 flex items-baseline justify-between gap-2">
                  <Link href={`/series/${s.slug}`} className="font-display font-semibold hover:text-accent">
                    {s.name}
                  </Link>
                  <span className="tabular text-xs text-fg-3">
                    {index + 1} of {s.entries.length}
                  </span>
                </div>
                <div className="shelf-scroll -mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
                  {s.entries.map((e) => {
                    const c = categories.find((x) => x.id === e.work.categoryId);
                    const current = e.work.id === work.id;
                    return (
                      <Link
                        key={e.id}
                        href={`/items/${e.work.slug}`}
                        title={`${e.label ? `${e.label}: ` : ""}${e.work.title}${e.work.owned ? "" : " (not owned)"}`}
                        className={cn("w-12 shrink-0 rounded-md", current && "ring-2 ring-accent ring-offset-2 ring-offset-surface")}
                      >
                        <Cover src={e.work.cover} title={e.work.title} color={c?.color ?? "slate"} icon={c?.icon} shape={c?.coverShape} rounded="rounded-md" muted={!e.work.owned} />
                      </Link>
                    );
                  })}
                </div>
                <div className="mt-2 flex justify-between gap-2 text-xs">
                  {prev ? (
                    <Link href={`/items/${prev.work.slug}`} className="flex min-w-0 items-center gap-1 text-fg-2 hover:text-accent">
                      <ChevronLeft className="h-3.5 w-3.5 shrink-0" /> <span className="truncate">{prev.work.title}</span>
                    </Link>
                  ) : (
                    <span />
                  )}
                  {next && (
                    <Link href={`/items/${next.work.slug}`} className="flex min-w-0 items-center gap-1 text-right text-fg-2 hover:text-accent">
                      <span className="truncate">{next.work.title}</span> <ChevronRight className="h-3.5 w-3.5 shrink-0" />
                    </Link>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
      {adding && <AddToSeriesModal workId={work.id} onClose={() => setAdding(false)} />}
    </Card>
  );
}

function AddToSeriesModal({ workId, onClose }: { workId: string; onClose: () => void }) {
  const { call, busy, error } = useApi();
  const [series, setSeries] = useState<{ id: string; name: string; count: number }[] | null>(null);
  const [choice, setChoice] = useState("");
  const [newName, setNewName] = useState("");
  const [label, setLabel] = useState("");

  useEffect(() => {
    fetch("/api/series/list")
      .then((r) => r.json())
      .then((d) => setSeries(d.series ?? []))
      .catch(() => setSeries([]));
  }, []);

  async function save() {
    let id = choice;
    if (choice === "new") {
      const created = await call<{ id: string }>("/api/series", "POST", { name: newName }, { refresh: false });
      if (!created) return;
      id = created.id;
    }
    if (await call(`/api/series/${id}/entries`, "POST", { workId, label: label || null })) onClose();
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Add to a series"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={busy || !choice || (choice === "new" && !newName.trim())} onClick={save}>
            Add
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <FormField label="Series" htmlFor="s-choice">
          <Select id="s-choice" value={choice} onChange={(e) => setChoice(e.target.value)}>
            <option value="">Choose…</option>
            {(series ?? []).map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({s.count})
              </option>
            ))}
            <option value="new">+ New series…</option>
          </Select>
        </FormField>
        {choice === "new" && (
          <FormField label="New series name" htmlFor="s-new">
            <Input id="s-new" value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Total War, Alien films (release order)…" autoFocus />
          </FormField>
        )}
        <FormField label="Label (optional)" htmlFor="s-label" hint="Shown before the title">
          <Input id="s-label" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Episode IV, Book 2…" />
        </FormField>
        <p className="text-xs text-fg-3">It goes at the end; reorder it on the series page.</p>
        <ErrorText>{error}</ErrorText>
      </div>
    </Modal>
  );
}

// ─── Related ───────────────────────────────────────────────────────────────

export function RelatedPanel({ work }: { work: WorkDetail }) {
  const editor = useEditor();
  const { call } = useApi();
  const { categories } = useApp();
  const [adding, setAdding] = useState(false);
  if (!editor && work.relations.length === 0) return null;

  const groups = new Map<string, { id: string; work: WorkRef }[]>();
  for (const r of work.relations) {
    const t = RELATION_TYPES.find((x) => x.value === r.type);
    const heading = r.direction === "from" ? (t?.label ?? r.type) : (t?.inverse ?? r.type);
    groups.set(heading, [...(groups.get(heading) ?? []), { id: r.id, work: r.work }]);
  }

  return (
    <Card
      title={
        <span className="flex items-center gap-1.5">
          <Link2 className="h-4 w-4 text-fg-3" /> Related
        </span>
      }
      actions={
        editor && (
          <Button size="sm" variant="ghost" onClick={() => setAdding(true)}>
            <Plus /> Link
          </Button>
        )
      }
    >
      {work.relations.length === 0 ? (
        <p className="text-sm text-fg-3">Link remasters, remakes, spin-offs, soundtracks and the like. Sequels go in a series, and DLC and expansions under add-ons.</p>
      ) : (
        <div className="space-y-3">
          {Array.from(groups).map(([heading, items]) => (
            <div key={heading}>
              <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-fg-3">{heading}</p>
              <ul className="space-y-1.5">
                {items.map(({ id, work: w }) => {
                  const c = categories.find((x) => x.id === w.categoryId);
                  return (
                    <li key={id} className="group flex items-center gap-2.5" style={categoryStyle(c?.color)}>
                      <Link href={`/items/${w.slug}`} className="flex min-w-0 flex-1 items-center gap-2.5 hover:text-accent">
                        <div className="w-8 shrink-0">
                          <Cover src={w.cover} title={w.title} color={c?.color ?? "slate"} icon={c?.icon} shape={c?.coverShape} rounded="rounded" muted={!w.owned} />
                        </div>
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-medium">{w.title}</span>
                          <span className="block text-xs text-fg-3">{w.owned ? "Owned" : w.wanted ? "On wishlist" : "Not owned"}</span>
                        </span>
                      </Link>
                      {editor && (
                        <IconButton label="Remove link" className="opacity-0 group-hover:opacity-100" onClick={() => call(`/api/works/${work.id}/relations`, "DELETE", { relationId: id })}>
                          <X />
                        </IconButton>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      )}
      {adding && <RelationModal work={work} onClose={() => setAdding(false)} />}
    </Card>
  );
}

function RelationModal({ work, onClose }: { work: WorkDetail; onClose: () => void }) {
  const { call, error } = useApi();
  const { categories } = useApp();
  const [type, setType] = useState<string>(RELATION_TYPES[0].value);
  const [direction, setDirection] = useState<"to" | "from">("to");
  const t = RELATION_TYPES.find((x) => x.value === type)!;
  const category = categories.find((c) => c.id === work.categoryId);
  return (
    <Modal open onClose={onClose} title="Link to another item">
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Relationship" htmlFor="r-type">
            <Select id="r-type" value={type} onChange={(e) => setType(e.target.value)}>
              {RELATION_TYPES.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.inverse}
                </option>
              ))}
            </Select>
          </FormField>
          <FormField label="Direction" htmlFor="r-dir">
            <Select id="r-dir" value={direction} onChange={(e) => setDirection(e.target.value as "to" | "from")}>
              <option value="to">The other item is one of this item&apos;s {t.inverse.toLowerCase()}</option>
              <option value="from">
                This item is {t.label.toLowerCase().replace(/ (of|for|to)$/, "")} the other
              </option>
            </Select>
          </FormField>
        </div>
        <WorkPicker
          exclude={work.id}
          autoFocus
          onPick={async (w) => {
            const body = direction === "to" ? { type, fromId: w.id } : { type, toId: w.id };
            if (await call(`/api/works/${work.id}/relations`, "POST", body)) onClose();
          }}
        />
        {category && (
          <p className="text-xs text-fg-3">
            Not in your collection yet?{" "}
            <Link className="text-accent hover:underline" href={`/items/new?category=${category.slug}&relation=${type}&to=${work.id}&want=1`}>
              Add it as a new item
            </Link>{" "}
            and it will be linked.
          </p>
        )}
        <ErrorText>{error}</ErrorText>
      </div>
    </Modal>
  );
}

