"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, CheckCircle2, EyeOff, FileSpreadsheet, Link2, Loader2, Plus, RefreshCw, Search, Sparkles, Trash2, Undo2, X } from "lucide-react";
import type { InboxEntry, InboxSource } from "@/lib/inbox";
import { useApi } from "@/components/use-api";
import { Modal } from "home-design";
import { Button, ErrorText, IconButton, Input, Tag } from "@/components/ui";
import { WorkPicker } from "@/components/forms/work-picker";
import { cn, formatHours, relativeDay } from "@/lib/utils";

/**
 * Sync with Steam. The button stays put: what happened appears in a small
 * message box just below it, which closes itself after a few seconds.
 */
export function SyncNowButton({ label = "Sync now" }: { label?: string }) {
  const { call, busy, error } = useApi();
  const [result, setResult] = useState<string | null>(null);
  const message = result ?? error;
  useEffect(() => {
    if (!result) return;
    const t = setTimeout(() => setResult(null), 8000);
    return () => clearTimeout(t);
  }, [result]);
  return (
    <div className="relative">
      <Button
        variant="primary"
        disabled={busy}
        onClick={async () => {
          setResult(null);
          const r = await call<{ total: number; added: number; updated: number; missing: number }>("/api/steam/sync", "POST");
          if (r) setResult(`${r.total.toLocaleString("en-GB")} games on Steam · ${r.added} new · ${r.updated} updated${r.missing ? ` · ${r.missing} no longer listed` : ""}`);
        }}
      >
        {busy ? <Loader2 className="animate-spin" /> : <RefreshCw />} {busy ? "Syncing…" : label}
      </Button>
      {message && !busy && (
        <div
          role="status"
          className={cn(
            "absolute right-0 top-full z-30 mt-2 flex w-max max-w-[min(22rem,calc(100vw-2rem))] items-start gap-2 rounded-xl border bg-surface px-3 py-2 text-sm shadow-lg",
            result ? "border-good/40" : "border-bad/40",
          )}
        >
          {result ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-good" /> : <X className="mt-0.5 h-4 w-4 shrink-0 text-bad" />}
          <span className="min-w-0">{message}</span>
          {result && (
            <button type="button" aria-label="Close" onClick={() => setResult(null)} className="ml-1 text-fg-3 hover:text-fg">
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * Work through /api/inbox/bulk a batch at a time until it's done. Reports progress as
 * "12 of 40" and returns a message about anything that couldn't be done (or null).
 */
async function runBulk(body: Record<string, unknown>, total: number, onProgress: (p: string) => void): Promise<string | null> {
  let done = 0;
  const skip: string[] = [];
  const problems: string[] = [];
  for (;;) {
    const res = await fetch("/api/inbox/bulk", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...body, skip }) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return data.error ?? "Something went wrong";
    done += data.done;
    for (const f of data.failed ?? []) {
      skip.push(f.key);
      problems.push(`${f.title}: ${f.error}`);
    }
    onProgress(`${done} of ${total}`);
    if (data.remaining <= 0 || (data.done === 0 && !(data.failed ?? []).length)) break;
  }
  return problems.length ? `${problems.length} couldn't be done and ${problems.length === 1 ? "is" : "are"} still in the Inbox. ${problems.slice(0, 3).join("; ")}${problems.length > 3 ? "…" : ""}` : null;
}

export function BulkActions({ suggested, unsuggested, from }: { suggested: number; unsuggested: number; from: InboxSource | null }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function run(action: "accept" | "create", total: number) {
    const things = total === 1 ? "entry" : "entries";
    const verb = action === "accept" ? `Match ${total} ${things} to their suggestions?` : `Add ${total} ${things} as new items?${from !== "import" ? " Covers are fetched from Steam, so this can take a minute." : ""}`;
    if (!confirm(verb)) return;
    setBusy(action);
    setError(null);
    setError(await runBulk({ action, from }, total, setProgress));
    setBusy(null);
    setProgress("");
    router.refresh();
  }

  if (!suggested && !unsuggested) return null;
  return (
    <div className="flex flex-wrap items-center gap-2">
      {progress && <span className="tabular text-sm text-fg-2">{progress}</span>}
      {error && <ErrorText>{error}</ErrorText>}
      {suggested > 0 && (
        <Button disabled={busy !== null} onClick={() => run("accept", suggested)}>
          {busy === "accept" ? <Loader2 className="animate-spin" /> : <Check />} Accept {suggested === 1 ? "the suggestion" : `all ${suggested.toLocaleString("en-GB")} suggestions`}
        </Button>
      )}
      {unsuggested > 0 && (
        <Button disabled={busy !== null} onClick={() => run("create", unsuggested)}>
          {busy === "create" ? <Loader2 className="animate-spin" /> : <Plus />} Add {unsuggested.toLocaleString("en-GB")} without a suggestion as new
        </Button>
      )}
    </div>
  );
}

function detail(e: InboxEntry): string {
  if (e.from === "steam") {
    return [
      e.minutes > 0 ? `${formatHours(e.minutes / 60)} played` : "Never played",
      e.lastPlayedAt ? `last ${relativeDay(new Date(e.lastPlayedAt)).toLowerCase()}` : null,
      e.missing ? "no longer in your Steam library" : null,
    ]
      .filter(Boolean)
      .join(" · ");
  }
  return [
    e.categoryName,
    e.year,
    e.copies ? `${e.copies} cop${e.copies === 1 ? "y" : "ies"}` : null,
    e.wishes ? `${e.wishes} wish${e.wishes === 1 ? "" : "es"}` : null,
    e.source ? `from ${e.source}` : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

export type InboxSection = { key: string; title: string; hint: string; items: InboxEntry[] };

const th = "bg-surface-2 px-3 py-2 text-left text-[11px] font-semibold uppercase tracking-wider text-fg-3";
const td = "px-3 py-2 align-middle";

/** The Inbox as tables (like the library's table view), with search and ticking several at once. */
export function InboxBrowser({ sections, pending, from }: { sections: InboxSection[]; pending: boolean; from: InboxSource | null }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<string | null>(null);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState<string | null>(null);

  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const matches = (e: InboxEntry) => {
    const text = `${e.title} ${e.suggestion?.title ?? ""} ${e.categoryName} ${e.source ?? ""}`.toLowerCase();
    return words.every((w) => text.includes(w));
  };
  const shown = sections.map((s) => ({ ...s, items: s.items.filter(matches) }));
  const all = sections.flatMap((s) => s.items);
  // Only what's still listed counts as ticked (entries disappear as they're dealt with)
  const picked = all.filter((e) => selected.has(e.key));
  const withSuggestion = picked.filter((e) => e.suggestion);

  const toggle = (keys: string[], on: boolean) =>
    setSelected((prev) => {
      const next = new Set(prev);
      for (const k of keys) {
        if (on) next.add(k);
        else next.delete(k);
      }
      return next;
    });

  async function act(action: "accept" | "create" | "ignore" | "restore") {
    const entries = action === "accept" ? withSuggestion : picked;
    if (!entries.length) return;
    if (action === "create" && entries.length > 1 && !confirm(`Add ${entries.length} entries as new items?`)) return;
    setBusy(action);
    setError(null);
    setError(await runBulk({ action, from, keys: entries.map((e) => e.key) }, entries.length, setProgress));
    setBusy(null);
    setProgress("");
    setSelected(new Set());
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <div className="relative max-w-md">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-3" />
        <Input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search the Inbox…" aria-label="Search the Inbox" className="pl-9" />
      </div>

      {shown.every((s) => s.items.length === 0) && <p className="text-sm text-fg-3">Nothing in the Inbox matches “{q}”.</p>}

      {shown
        .filter((s) => s.items.length > 0)
        .map((s) => {
          const keys = s.items.map((e) => e.key);
          const allOn = keys.every((k) => selected.has(k));
          const someOn = !allOn && keys.some((k) => selected.has(k));
          return (
            <section key={s.key}>
              {pending && (
                <div className="mb-2">
                  <h2 className="font-display text-xl font-semibold">
                    {s.title} <span className="tabular text-base font-normal text-fg-3">{s.items.length.toLocaleString("en-GB")}</span>
                  </h2>
                  <p className="text-sm text-fg-2">{s.hint}</p>
                </div>
              )}
              <div className="overflow-x-auto rounded-xl border border-line bg-surface shadow-card">
                <table className="w-full min-w-[820px] text-[13px]">
                  <thead>
                    <tr>
                      <th className={cn(th, "w-10")}>
                        <input
                          type="checkbox"
                          className="h-4 w-4 accent-[var(--accent)]"
                          aria-label={`Select all ${s.items.length} shown`}
                          checked={allOn}
                          ref={(el) => {
                            if (el) el.indeterminate = someOn;
                          }}
                          onChange={() => toggle(keys, !allOn)}
                        />
                      </th>
                      <th className={th}>Title</th>
                      <th className={th}>From</th>
                      <th className={th}>Details</th>
                      {pending && <th className={th}>Suggested match</th>}
                      <th className={cn(th, "text-right")}>
                        <span className="sr-only">Actions</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {s.items.map((e) => (
                      <InboxTableRow key={e.key} entry={e} pending={pending} selected={selected.has(e.key)} onSelect={(on) => toggle([e.key], on)} />
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          );
        })}

      {picked.length > 0 && (
        <div className="sticky bottom-4 z-30 flex flex-wrap items-center gap-2 rounded-xl border border-line bg-surface/95 px-4 py-3 shadow-lift backdrop-blur">
          <span className="tabular mr-1 text-sm font-medium">{picked.length.toLocaleString("en-GB")} selected</span>
          {progress && <span className="tabular text-sm text-fg-2">{progress}</span>}
          {pending ? (
            <>
              {withSuggestion.length > 0 && (
                <Button size="sm" variant="primary" disabled={busy !== null} onClick={() => act("accept")}>
                  {busy === "accept" ? <Loader2 className="animate-spin" /> : <Check />} Accept {withSuggestion.length === picked.length ? "suggestions" : `${withSuggestion.length} suggestions`}
                </Button>
              )}
              <Button size="sm" disabled={busy !== null} onClick={() => act("create")}>
                {busy === "create" ? <Loader2 className="animate-spin" /> : <Plus />} Add as new
              </Button>
              <Button size="sm" variant="ghost" disabled={busy !== null} onClick={() => act("ignore")}>
                {busy === "ignore" ? <Loader2 className="animate-spin" /> : <EyeOff />} Ignore
              </Button>
            </>
          ) : (
            <Button size="sm" disabled={busy !== null} onClick={() => act("restore")}>
              {busy === "restore" ? <Loader2 className="animate-spin" /> : <Undo2 />} Back to the Inbox
            </Button>
          )}
          <Button size="sm" variant="ghost" disabled={busy !== null} onClick={() => setSelected(new Set())} className="ml-auto">
            <X /> Clear
          </Button>
          {error && (
            <div className="w-full">
              <ErrorText>{error}</ErrorText>
            </div>
          )}
        </div>
      )}
      {error && picked.length === 0 && <ErrorText>{error}</ErrorText>}
    </div>
  );
}

function InboxTableRow({ entry, pending, selected, onSelect }: { entry: InboxEntry; pending: boolean; selected: boolean; onSelect: (on: boolean) => void }) {
  const { call, busy, error } = useApi();
  const [picking, setPicking] = useState(false);
  const url = entry.from === "steam" ? `/api/steam/inbox/${entry.appId}` : `/api/inbox/import/${entry.id}`;
  const act = (body: Record<string, unknown>) => call(url, "POST", body);
  const s = entry.suggestion;
  return (
    <tr className={cn("border-t border-line hover:bg-surface-2/60", selected && "bg-accent-soft/40")}>
      <td className={td}>
        <input type="checkbox" className="h-4 w-4 accent-[var(--accent)]" aria-label={`Select ${entry.title}`} checked={selected} onChange={(e) => onSelect(e.target.checked)} />
      </td>
      <td className={td}>
        <div className="flex items-center gap-2.5">
          {entry.from === "steam" ? (
            <img
              src={`/api/lookup/image?provider=steam-store&url=${encodeURIComponent(`https://shared.cloudflare.steamstatic.com/store_item_assets/steam/apps/${entry.appId}/capsule_184x69.jpg`)}`}
              alt=""
              loading="lazy"
              className="h-[26px] w-[70px] shrink-0 rounded bg-surface-3 object-cover"
              onError={(e) => (e.currentTarget.style.visibility = "hidden")}
            />
          ) : (
            <span className="flex h-[26px] w-[70px] shrink-0 items-center justify-center rounded bg-surface-2 text-fg-3">
              <FileSpreadsheet className="h-4 w-4" />
            </span>
          )}
          <span className="font-medium">{entry.title}</span>
        </div>
        {error && <p className="mt-1 text-xs text-bad">{error}</p>}
      </td>
      <td className={cn(td, "whitespace-nowrap text-fg-2")}>{entry.from === "steam" ? "Steam" : `Spreadsheet · ${entry.categoryName}`}</td>
      <td className={cn(td, "tabular text-fg-2")}>{detail(entry)}</td>
      {pending && (
        <td className={td}>
          {s ? (
            <span className="inline-flex max-w-full items-center gap-1.5">
              <Sparkles className="h-3 w-3 shrink-0 text-accent" />
              <Link href={`/items/${s.slug}`} className="truncate font-medium text-accent hover:underline">
                {s.title}
                {s.editionName && ` (${s.editionName})`}
              </Link>
              {s.score < 1 && <Tag className="shrink-0 whitespace-nowrap">{Math.round(s.score * 100)}%</Tag>}
            </span>
          ) : (
            <span className="text-fg-3">None</span>
          )}
        </td>
      )}
      <td className={cn(td, "text-right")}>
        <div className="flex flex-nowrap justify-end gap-1">
          {entry.status === "ignored" ? (
            <>
              <Button size="sm" disabled={busy} onClick={() => act({ action: "restore" })}>
                <Undo2 /> Back to the Inbox
              </Button>
              {entry.from === "import" && (
                <IconButton label="Remove for good" disabled={busy} onClick={() => confirm(`Remove “${entry.title}” for good?`) && call(url, "DELETE")}>
                  <Trash2 />
                </IconButton>
              )}
            </>
          ) : (
            <>
              {s && (
                <Button size="sm" variant="primary" disabled={busy} onClick={() => act({ action: "match", workId: s.workId, editionId: s.editionId })}>
                  <Check /> That&apos;s it
                </Button>
              )}
              <Button size="sm" disabled={busy} onClick={() => setPicking(true)}>
                <Link2 /> Match…
              </Button>
              <Button size="sm" variant={s ? "secondary" : "primary"} disabled={busy} onClick={() => act({ action: "create" })}>
                {busy ? <Loader2 className="animate-spin" /> : <Plus />} Add
              </Button>
              <IconButton label="Ignore" disabled={busy} onClick={() => act({ action: "ignore" })}>
                <EyeOff />
              </IconButton>
            </>
          )}
        </div>
        <Modal open={picking} onClose={() => setPicking(false)} title={`Which item is “${entry.title}”?`}>
          <div className="text-left">
            <WorkPicker
              autoFocus
              onPick={async (w) => {
                if (await act({ action: "match", workId: w.id })) setPicking(false);
              }}
            />
            <p className="mt-3 text-xs text-fg-3">
              {entry.from === "steam"
                ? "It becomes a Steam copy of the item you pick. Change its edition afterwards on the item's page."
                : "Its copies and wishes are added to the item you pick, which must be in the same category."}
            </p>
          </div>
        </Modal>
      </td>
    </tr>
  );
}
