"use client";
import { useState } from "react";
import Link from "next/link";
import { Disc, HandHelping, MapPin, Pencil, Plus, RotateCcw, Trash2, Undo2, PackagePlus, X, Cloud } from "lucide-react";
import type { WorkDetail } from "@/lib/collection";
import type { CategoryInfo } from "@/lib/types";
import { activeFields } from "@/lib/types";
import { useApp } from "@/components/app-context";
import { useEditor } from "@/components/auth/editor-context";
import { useApi } from "@/components/use-api";
import { Modal } from "home-design";
import { Button, Card, Checkbox, EmptyState, ErrorText, FormField, IconButton, Input, Select, Tag } from "@/components/ui";
import { CopyFields, copyPayload, emptyCopy, type CopyDraft } from "@/components/forms/copy-fields";
import { FieldGrid } from "@/components/forms/field-input";
import { WorkPicker } from "@/components/forms/work-picker";
import { Cover } from "@/components/covers/cover";
import { CONDITIONS, COPY_STATES } from "@/lib/kinds";
import { formatFieldValue, formatMoney, type Attributes } from "@/lib/fields";
import { cn, formatHours, relativeDay, toDateInput } from "@/lib/utils";

type Edition = WorkDetail["editions"][number];
type Copy = Edition["copies"][number];

export function CopiesSection({ work, category }: { work: WorkDetail; category: CategoryInfo }) {
  const editor = useEditor();
  const [copyModal, setCopyModal] = useState<{ editionId: string; copy?: Copy } | null>(null);
  const [editionModal, setEditionModal] = useState<{ edition?: Edition } | null>(null);
  const [loanCopy, setLoanCopy] = useState<Copy | null>(null);
  const [contentsForId, setContentsFor] = useState<string | null>(null);
  const contentsFor = work.editions.find((e) => e.id === contentsForId) ?? null;
  const { call } = useApi();

  const owned = work.editions.flatMap((e) => e.copies).filter((c) => c.state === "owned").length;
  const showEditions = category.hasEditions;
  const visibleEditions = work.editions.filter((e) => !e.isDefault || e.copies.length > 0 || e.contents.length > 0 || !showEditions);

  return (
    <Card
      id="copies"
      title={owned > 0 ? `Owned ${owned === 1 ? "once" : owned === 2 ? "twice" : `${owned} times`}` : "Your copies"}
      subtitle={showEditions ? "Grouped by edition" : undefined}
      actions={
        editor && (
          <>
            {showEditions && (
              <Button size="sm" variant="ghost" onClick={() => setEditionModal({})}>
                <Plus /> Edition
              </Button>
            )}
            <Button size="sm" onClick={() => setCopyModal({ editionId: work.editions[0]?.id ?? "" })}>
              <PackagePlus /> Add a copy
            </Button>
          </>
        )
      }
      bodyClassName="p-0"
    >
      {/* Part of another item (included in its edition): always shown, since it's left out of the library */}
      {work.includedIn.some((i) => i.work.id !== work.id) && (
        <div className={cn("border-b border-line px-4 py-2.5 text-sm", work.includedIn.some((i) => i.owned) ? "bg-good-soft/50" : "bg-surface-2")}>
          {work.includedIn
            .filter((i) => i.work.id !== work.id)
            .map((i) => (
              <p key={i.work.id + i.editionName}>
                {i.owned ? "Owned as part of" : "Part of"}{" "}
                <Link className="font-medium underline-offset-2 hover:underline" href={`/items/${i.work.slug}`}>
                  {i.work.title}
                  {!i.editionIsDefault && ` (${i.editionName})`}
                </Link>
                {!i.owned && <span className="text-fg-3"> · not owned yet</span>}
              </p>
            ))}
          <p className="mt-0.5 text-xs text-fg-3">It&apos;s kept with that item rather than listed in the library on its own, and its play counts there.</p>
        </div>
      )}

      {visibleEditions.length === 0 || (owned === 0 && visibleEditions.every((e) => e.copies.length === 0 && e.contents.length === 0 && e.isDefault)) ? (
        <div className="p-4">
          {work.includedIn.some((i) => i.owned) ? (
            <EmptyState title="No copies of its own">{editor ? "You own it through the edition above. Add a copy here only if you also have it separately." : "Owned through the edition above."}</EmptyState>
          ) : (
            <EmptyState title="You don't own this yet">{editor ? "Add a copy when you get it, or put it on your wishlist." : "Nothing recorded."}</EmptyState>
          )}
        </div>
      ) : (
        <div className="divide-y divide-line">
          {visibleEditions.map((e) => (
            <div key={e.id} className="px-4 py-3">
              {showEditions && (
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <h3 className="font-medium">{e.isDefault ? "Standard edition" : e.name}</h3>
                  {e.releaseDate && <span className="text-xs text-fg-3">{e.releaseDate}</span>}
                  {e.isbn && <span className="tabular text-xs text-fg-3">ISBN {e.isbn}</span>}
                  <EditionFields edition={e} category={category} />
                  {editor && (
                    <span className="ml-auto flex items-center">
                      <IconButton label="Add a copy of this edition" onClick={() => setCopyModal({ editionId: e.id })}>
                        <Plus />
                      </IconButton>
                      <IconButton label="What this edition includes" onClick={() => setContentsFor(e.id)}>
                        <PackagePlus />
                      </IconButton>
                      <IconButton label="Edit edition" onClick={() => setEditionModal({ edition: e })}>
                        <Pencil />
                      </IconButton>
                      {work.editions.length > 1 && (
                        <IconButton
                          label="Delete edition"
                          onClick={async () => {
                            if (confirm(`Delete the ${e.isDefault ? "standard" : e.name} edition${e.copies.length ? ` and its ${e.copies.length} cop${e.copies.length === 1 ? "y" : "ies"}` : ""}?`))
                              await call(`/api/editions/${e.id}`, "DELETE");
                          }}
                        >
                          <Trash2 />
                        </IconButton>
                      )}
                    </span>
                  )}
                </div>
              )}
              {e.contents.length > 0 && (
                <div className="mb-2 flex flex-wrap items-center gap-1.5 text-xs text-fg-2">
                  <span className="text-fg-3">Includes</span>
                  {e.contents.map((c) => (
                    <Link key={c.id} href={`/items/${c.work.slug}`} className="rounded-full bg-surface-2 px-2 py-0.5 hover:text-accent">
                      {c.work.title}
                    </Link>
                  ))}
                </div>
              )}
              {e.copies.length === 0 ? (
                <p className="text-xs text-fg-3">No copies of this edition.</p>
              ) : (
                <ul className="space-y-1.5">
                  {e.copies.map((c) => (
                    <CopyRow key={c.id} copy={c} category={category} onEdit={() => setCopyModal({ editionId: e.id, copy: c })} onLend={() => setLoanCopy(c)} />
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>
      )}

      {copyModal && <CopyModal work={work} category={category} editionId={copyModal.editionId} copy={copyModal.copy} onClose={() => setCopyModal(null)} />}
      {editionModal && <EditionModal workId={work.id} category={category} edition={editionModal.edition} onClose={() => setEditionModal(null)} />}
      {loanCopy && <LoanModal copy={loanCopy} onClose={() => setLoanCopy(null)} />}
      {contentsFor && <ContentsModal edition={contentsFor} workId={work.id} onClose={() => setContentsFor(null)} />}
    </Card>
  );
}

function EditionFields({ edition, category }: { edition: Edition; category: CategoryInfo }) {
  const { currency } = useApp();
  const shown = activeFields(category, "edition")
    .map((d) => [d.label, formatFieldValue(d, edition.attributes[d.key], currency)] as const)
    .filter(([, v]) => v);
  if (!shown.length) return null;
  return <span className="text-xs text-fg-3">{shown.map(([l, v]) => `${l}: ${v}`).join(" · ")}</span>;
}

function CopyRow({ copy, category, onEdit, onLend }: { copy: Copy; category: CategoryInfo; onEdit: () => void; onLend: () => void }) {
  const editor = useEditor();
  const { currency } = useApp();
  const { call } = useApi();
  const openLoan = copy.loans.find((l) => !l.returnedOn);
  const gone = copy.state !== "owned";
  // Digital if the format says so, or if it came from an online store and no format was given
  const digital = copy.formatPhysical === false || (copy.formatPhysical === null && Boolean(copy.storefront) && copy.storefront !== "Retail");
  const extra = activeFields(category, "copy")
    .map((d) => [d.label, formatFieldValue(d, copy.attributes[d.key], currency)] as const)
    .filter(([, v]) => v);

  return (
    <li className={`group flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-line bg-surface-2/40 px-3 py-2 ${gone ? "opacity-60" : ""}`}>
      <span className="flex items-center gap-2 font-medium">
        {digital ? <Cloud className="h-4 w-4 text-fg-3" /> : <Disc className="h-4 w-4 text-fg-3" />}
        {[copy.storefront, copy.platform, copy.format].filter(Boolean).join(" · ") || "Copy"}
      </span>
      {copy.location && (
        <span className="flex items-center gap-1 text-xs text-fg-2">
          <MapPin className="h-3 w-3" /> {copy.location}
        </span>
      )}
      {copy.condition && <Tag>{CONDITIONS.find((c) => c.value === copy.condition)?.label}</Tag>}
      {gone && <Tag tone="warn">{COPY_STATES.find((s) => s.value === copy.state)?.label}</Tag>}
      {openLoan && (
        <Tag tone="warn" title={`Lent ${relativeDay(new Date(openLoan.lentOn))}`}>
          <HandHelping /> With {openLoan.borrower}
        </Tag>
      )}
      {copy.missingFromSource && <Tag tone="bad" title="Steam no longer lists this game in your library">Not in Steam library</Tag>}
      {copy.syncedMinutes ? <span className="tabular text-xs text-fg-3">{formatHours(copy.syncedMinutes / 60)} on Steam</span> : null}
      {copy.externalSource === "steam" && copy.externalId && (
        <a
          href={`https://store.steampowered.com/app/${encodeURIComponent(copy.externalId)}`}
          target="_blank"
          rel="noreferrer"
          className="tabular text-xs text-fg-3 underline-offset-2 hover:text-accent hover:underline"
          title="The Steam game this copy is linked to (opens its store page)"
        >
          Steam ID {copy.externalId}
        </a>
      )}
      <span className="text-xs text-fg-3">
        {[copy.acquiredOn ? `Got ${new Date(copy.acquiredOn).toLocaleDateString("en-GB", { month: "short", year: "numeric" })}` : null, copy.price !== null ? formatMoney(copy.price, currency) : null, copy.source]
          .filter(Boolean)
          .join(" · ")}
      </span>
      {extra.length > 0 && <span className="text-xs text-fg-3">{extra.map(([l, v]) => `${l}: ${v}`).join(" · ")}</span>}
      {copy.notes && <span className="w-full text-xs text-fg-2">{copy.notes}</span>}
      {copy.photos.length > 0 && (
        <span className="flex w-full gap-1.5">
          {copy.photos.map((p) => (
            <a key={p} href={p} target="_blank" rel="noreferrer" className="block h-12 w-12 overflow-hidden rounded border border-line">
              <img src={p} alt="" className="h-full w-full object-cover" loading="lazy" />
            </a>
          ))}
        </span>
      )}
      {editor && (
        <span className="ml-auto flex items-center opacity-70 transition-opacity group-hover:opacity-100">
          {!digital &&
            !gone &&
            (openLoan ? (
              <IconButton label={`Mark returned by ${openLoan.borrower}`} onClick={() => call(`/api/loans/${openLoan.id}`, "PATCH", {})}>
                <Undo2 />
              </IconButton>
            ) : (
              <IconButton label="Lend it to someone" onClick={onLend}>
                <HandHelping />
              </IconButton>
            ))}
          <IconButton label="Edit copy" onClick={onEdit}>
            <Pencil />
          </IconButton>
          <IconButton
            label="Delete copy"
            onClick={async () => {
              if (confirm("Delete this copy? If you sold or gave it away, edit it instead to keep the record.")) await call(`/api/copies/${copy.id}`, "DELETE");
            }}
          >
            <Trash2 />
          </IconButton>
        </span>
      )}
    </li>
  );
}

function CopyModal({ work, category, editionId, copy, onClose }: { work: WorkDetail; category: CategoryInfo; editionId: string; copy?: Copy; onClose: () => void }) {
  const { call, busy, error } = useApi();
  const [edition, setEdition] = useState(editionId);
  const [fulfil, setFulfil] = useState(true);
  const [draft, setDraft] = useState<CopyDraft>(
    copy
      ? {
          formatId: copy.formatId ?? "",
          platformId: copy.platformId ?? "",
          storefrontId: copy.storefrontId ?? "",
          locationId: copy.locationId ?? "",
          condition: copy.condition ?? "",
          state: copy.state,
          acquiredOn: toDateInput(copy.acquiredOn),
          price: copy.price,
          source: copy.source ?? "",
          notes: copy.notes ?? "",
          photos: copy.photos,
          attributes: copy.attributes,
        }
      : emptyCopy(),
  );
  const openWishes = work.wishlist.length;

  async function save() {
    const body = { ...copyPayload(draft), editionId: edition };
    const ok = copy ? await call(`/api/copies/${copy.id}`, "PATCH", body) : await call(`/api/editions/${edition}/copies`, "POST", { ...body, fulfilWishlist: fulfil });
    if (ok) onClose();
  }

  return (
    <Modal
      open
      onClose={onClose}
      wide
      title={copy ? "Edit copy" : `Add a copy of ${work.title}`}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={save} disabled={busy}>
            {busy ? "Saving…" : copy ? "Save" : "Add copy"}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {category.hasEditions && work.editions.length > 1 && (
          <FormField label="Edition" htmlFor="copy-edition">
            <Select id="copy-edition" value={edition} onChange={(e) => setEdition(e.target.value)}>
              {work.editions.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.isDefault ? "Standard edition" : e.name}
                </option>
              ))}
            </Select>
          </FormField>
        )}
        <CopyFields value={draft} onChange={setDraft} category={category} showState={Boolean(copy)} />
        {!copy && openWishes > 0 && <Checkbox checked={fulfil} onChange={setFulfil} label="Tick off the matching wishlist entry" description="Only entries this copy satisfies are ticked off." />}
        <ErrorText>{error}</ErrorText>
      </div>
    </Modal>
  );
}

function EditionModal({ workId, category, edition, onClose }: { workId: string; category: CategoryInfo; edition?: Edition; onClose: () => void }) {
  const { call, busy, error } = useApi();
  const [d, setD] = useState({
    name: edition ? (edition.isDefault ? "" : edition.name) : "",
    releaseDate: edition?.releaseDate ?? "",
    isbn: edition?.isbn ?? "",
    attributes: (edition?.attributes ?? {}) as Attributes,
  });
  async function save() {
    const body = { ...d, name: d.name.trim() || "Standard" };
    const ok = edition ? await call(`/api/editions/${edition.id}`, "PATCH", body) : await call(`/api/works/${workId}/editions`, "POST", body);
    if (ok) onClose();
  }
  return (
    <Modal
      open
      onClose={onClose}
      title={edition ? "Edit edition" : "Add an edition"}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={save} disabled={busy || (!edition && !d.name.trim())}>
            {busy ? "Saving…" : "Save"}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <FormField label="Name" htmlFor="ed-name" hint={edition?.isDefault ? "Leave blank to keep it the standard edition" : undefined}>
          <Input id="ed-name" value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} placeholder="Gold Edition, 4K steelbook, 2nd edition…" autoFocus />
        </FormField>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Released" htmlFor="ed-date">
            <Input id="ed-date" value={d.releaseDate} onChange={(e) => setD({ ...d, releaseDate: e.target.value })} placeholder="2004" />
          </FormField>
          {category.key === "book" && (
            <FormField label="ISBN" htmlFor="ed-code">
              <Input id="ed-code" inputMode="numeric" value={d.isbn} onChange={(e) => setD({ ...d, isbn: e.target.value })} />
            </FormField>
          )}
        </div>
        <FieldGrid fields={activeFields(category, "edition")} values={d.attributes} idPrefix="ed" onChange={(k, v) => setD({ ...d, attributes: { ...d.attributes, [k]: v } })} />
        <ErrorText>{error}</ErrorText>
      </div>
    </Modal>
  );
}

function LoanModal({ copy, onClose }: { copy: Copy; onClose: () => void }) {
  const { call, busy, error } = useApi();
  const [d, setD] = useState({ borrower: "", lentOn: toDateInput(new Date()), dueOn: "", note: "" });
  const past = copy.loans.filter((l) => l.returnedOn);
  return (
    <Modal
      open
      onClose={onClose}
      title="Lend it"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            disabled={busy || !d.borrower.trim()}
            onClick={async () => {
              if (await call("/api/loans", "POST", { copyId: copy.id, ...d, dueOn: d.dueOn || null })) onClose();
            }}
          >
            Lend
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <FormField label="Who to" htmlFor="loan-who">
          <Input id="loan-who" value={d.borrower} onChange={(e) => setD({ ...d, borrower: e.target.value })} autoFocus />
        </FormField>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Lent on" htmlFor="loan-on">
            <Input id="loan-on" type="date" value={d.lentOn} onChange={(e) => setD({ ...d, lentOn: e.target.value })} />
          </FormField>
          <FormField label="Due back" htmlFor="loan-due">
            <Input id="loan-due" type="date" value={d.dueOn} onChange={(e) => setD({ ...d, dueOn: e.target.value })} />
          </FormField>
        </div>
        <FormField label="Note" htmlFor="loan-note">
          <Input id="loan-note" value={d.note} onChange={(e) => setD({ ...d, note: e.target.value })} />
        </FormField>
        {past.length > 0 && (
          <div>
            <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-fg-3">Lent before</p>
            <ul className="space-y-1 text-xs text-fg-2">
              {past.map((l) => (
                <li key={l.id} className="flex items-center gap-2">
                  <RotateCcw className="h-3 w-3" /> {l.borrower}, {new Date(l.lentOn).toLocaleDateString("en-GB")} to {new Date(l.returnedOn!).toLocaleDateString("en-GB")}
                </li>
              ))}
            </ul>
          </div>
        )}
        <ErrorText>{error}</ErrorText>
      </div>
    </Modal>
  );
}

function ContentsModal({ edition, workId, onClose }: { edition: Edition; workId: string; onClose: () => void }) {
  const { call, error } = useApi();
  const { categories } = useApp();
  return (
    <Modal open onClose={onClose} title={`What ${edition.isDefault ? "this" : `the ${edition.name}`} includes`}>
      <div className="space-y-4">
        <p className="text-sm text-fg-2">
          Add anything else that comes in this edition, such as an expansion in a Gold Edition or the films in a box set. If you own this edition, they count as owned too.
        </p>
        {edition.contents.length > 0 && (
          <ul className="space-y-1.5">
            {edition.contents.map((c) => {
              const cat = categories.find((x) => x.id === c.work.categoryId);
              return (
                <li key={c.id} className="flex items-center gap-3 rounded-lg border border-line p-2">
                  <div className="w-8">
                    <Cover src={c.work.cover} title={c.work.title} color={cat?.color ?? "slate"} icon={cat?.icon} shape={cat?.coverShape} rounded="rounded" />
                  </div>
                  <span className="flex-1 text-sm font-medium">{c.work.title}</span>
                  <IconButton label="Remove" onClick={() => call(`/api/editions/${edition.id}/contents`, "DELETE", { workId: c.work.id })}>
                    <X />
                  </IconButton>
                </li>
              );
            })}
          </ul>
        )}
        <WorkPicker exclude={workId} placeholder="Find the expansion, film…" onPick={(w) => call(`/api/editions/${edition.id}/contents`, "POST", { workId: w.id })} autoFocus />
        <ErrorText>{error}</ErrorText>
      </div>
    </Modal>
  );
}
