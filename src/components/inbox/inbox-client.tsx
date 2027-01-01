"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, CheckCircle2, EyeOff, FileSpreadsheet, Link2, Loader2, Plus, RefreshCw, Sparkles, Trash2, Undo2, X } from "lucide-react";
import type { InboxEntry, InboxSource } from "@/lib/inbox";
import { useApi } from "@/components/use-api";
import { Modal } from "home-design";
import { Button, ErrorText, Tag } from "@/components/ui";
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
    let done = 0;
    const skip: string[] = [];
    const problems: string[] = [];
    for (;;) {
      const res = await fetch("/api/inbox/bulk", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, from, skip }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? "Something went wrong");
        break;
      }
      done += data.done;
      for (const f of data.failed ?? []) {
        skip.push(f.key);
        problems.push(`${f.title}: ${f.error}`);
      }
      setProgress(`${done} of ${total}`);
      if (data.remaining <= 0 || (data.done === 0 && !(data.failed ?? []).length)) break;
    }
    if (problems.length) setError(`${problems.length} couldn't be done and ${problems.length === 1 ? "is" : "are"} still in the Inbox. ${problems.slice(0, 3).join("; ")}${problems.length > 3 ? "…" : ""}`);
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

export function InboxRow({ entry }: { entry: InboxEntry }) {
  const { call, busy, error } = useApi();
  const [picking, setPicking] = useState(false);
  const url = entry.from === "steam" ? `/api/steam/inbox/${entry.appId}` : `/api/inbox/import/${entry.id}`;
  const act = (body: Record<string, unknown>) => call(url, "POST", body);
  const s = entry.suggestion;
  return (
    <li className="flex flex-wrap items-center gap-3 px-4 py-3">
      {entry.from === "steam" ? (
        <img
          src={`/api/lookup/image?provider=steam-store&url=${encodeURIComponent(`https://shared.cloudflare.steamstatic.com/store_item_assets/steam/apps/${entry.appId}/capsule_184x69.jpg`)}`}
          alt=""
          loading="lazy"
          className="h-[34px] w-[92px] shrink-0 rounded bg-surface-3 object-cover"
          onError={(e) => (e.currentTarget.style.visibility = "hidden")}
        />
      ) : (
        <span className="flex h-[34px] w-[92px] shrink-0 items-center justify-center rounded bg-surface-2 text-fg-3" title="From an imported spreadsheet">
          <FileSpreadsheet className="h-4 w-4" />
        </span>
      )}
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">{entry.title}</p>
        <p className="tabular truncate text-xs text-fg-3">{detail(entry)}</p>
        {s && entry.status === "pending" && (
          <p className="mt-1 inline-flex max-w-full items-center gap-1.5 rounded-lg bg-accent-soft px-2 py-0.5 text-xs">
            <Sparkles className="h-3 w-3 shrink-0 text-accent" />
            <span className="shrink-0 whitespace-nowrap text-fg-2">Looks like</span>
            <Link href={`/items/${s.slug}`} className="truncate font-medium text-accent hover:underline">
              {s.title}
              {s.editionName && ` (${s.editionName})`}
            </Link>
            {s.score < 1 && <Tag className="shrink-0 whitespace-nowrap">{Math.round(s.score * 100)}% alike</Tag>}
          </p>
        )}
        {error && <p className="mt-1 text-xs text-bad">{error}</p>}
      </div>
      {entry.status === "ignored" ? (
        <div className="flex flex-wrap gap-1.5">
          <Button size="sm" disabled={busy} onClick={() => act({ action: "restore" })}>
            <Undo2 /> Back to the Inbox
          </Button>
          {entry.from === "import" && (
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => confirm(`Remove “${entry.title}” for good?`) && call(url, "DELETE")}>
              <Trash2 /> Remove
            </Button>
          )}
        </div>
      ) : (
        <div className="flex flex-wrap gap-1.5">
          {s && (
            <Button size="sm" variant="primary" disabled={busy} onClick={() => act({ action: "match", workId: s.workId, editionId: s.editionId })}>
              <Check /> That&apos;s it
            </Button>
          )}
          <Button size="sm" disabled={busy} onClick={() => setPicking(true)}>
            <Link2 /> Match…
          </Button>
          <Button size="sm" variant={s ? "secondary" : "primary"} disabled={busy} onClick={() => act({ action: "create" })}>
            {busy ? <Loader2 className="animate-spin" /> : <Plus />} Add as new
          </Button>
          <Button size="sm" variant="ghost" disabled={busy} onClick={() => act({ action: "ignore" })} title="Things you don't want to keep track of">
            <EyeOff /> Ignore
          </Button>
        </div>
      )}
      <Modal open={picking} onClose={() => setPicking(false)} title={`Which item is “${entry.title}”?`}>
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
      </Modal>
    </li>
  );
}
