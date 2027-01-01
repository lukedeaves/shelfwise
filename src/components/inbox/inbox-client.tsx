"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, EyeOff, Link2, Loader2, Plus, RefreshCw, Undo2 } from "lucide-react";
import type { InboxGame } from "@/lib/steam-inbox";
import { useApi } from "@/components/use-api";
import { Modal } from "@/components/modal";
import { Button, ErrorText, Tag } from "@/components/ui";
import { WorkPicker } from "@/components/forms/work-picker";
import { formatHours, relativeDay } from "@/lib/utils";

export function SyncNowButton({ label = "Sync now" }: { label?: string }) {
  const { call, busy, error } = useApi();
  const [result, setResult] = useState<string | null>(null);
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button
        variant="primary"
        disabled={busy}
        onClick={async () => {
          setResult(null);
          const r = await call<{ total: number; added: number; updated: number; missing: number }>("/api/steam/sync", "POST");
          if (r) setResult(`${r.total} games on Steam · ${r.added} new · ${r.updated} updated${r.missing ? ` · ${r.missing} no longer listed` : ""}`);
        }}
      >
        {busy ? <Loader2 className="animate-spin" /> : <RefreshCw />} {busy ? "Syncing…" : label}
      </Button>
      {result && <span className="text-sm text-good">{result}</span>}
      {error && <span className="text-sm text-bad">{error}</span>}
    </div>
  );
}

export function BulkActions({ suggested, unsuggested }: { suggested: number; unsuggested: number }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function run(action: "accept" | "create", total: number) {
    const verb = action === "accept" ? `Match ${total} game${total === 1 ? "" : "s"} to their suggestions?` : `Add ${total} game${total === 1 ? "" : "s"} as new items? Covers are fetched from Steam, so this can take a minute.`;
    if (!confirm(verb)) return;
    setBusy(action);
    setError(null);
    let done = 0;
    for (;;) {
      const res = await fetch("/api/steam/inbox/bulk", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? "Something went wrong");
        break;
      }
      done += data.done;
      setProgress(`${done} of ${total}`);
      if (data.remaining <= 0 || data.done === 0) break;
    }
    setBusy(null);
    setProgress("");
    router.refresh();
  }

  if (!suggested && !unsuggested) return null;
  return (
    <div className="flex flex-wrap items-center gap-2">
      {suggested > 0 && (
        <Button disabled={busy !== null} onClick={() => run("accept", suggested)}>
          {busy === "accept" ? <Loader2 className="animate-spin" /> : <Check />} Accept all {suggested} suggestions
        </Button>
      )}
      {unsuggested > 0 && (
        <Button disabled={busy !== null} onClick={() => run("create", unsuggested)}>
          {busy === "create" ? <Loader2 className="animate-spin" /> : <Plus />} Add {unsuggested} unmatched as new
        </Button>
      )}
      {progress && <span className="tabular text-sm text-fg-2">{progress}</span>}
      {error && <ErrorText>{error}</ErrorText>}
    </div>
  );
}

export function InboxRow({ game }: { game: InboxGame }) {
  const { call, busy, error } = useApi();
  const [picking, setPicking] = useState(false);
  const act = (body: Record<string, unknown>) => call(`/api/steam/inbox/${game.appId}`, "POST", body);
  return (
    <li className="flex flex-wrap items-center gap-3 px-4 py-3">
      <img
        src={`/api/lookup/image?provider=steam-store&url=${encodeURIComponent(`https://shared.cloudflare.steamstatic.com/store_item_assets/steam/apps/${game.appId}/capsule_184x69.jpg`)}`}
        alt=""
        loading="lazy"
        className="h-[34px] w-[92px] shrink-0 rounded bg-surface-3 object-cover"
        onError={(e) => (e.currentTarget.style.visibility = "hidden")}
      />
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">{game.name}</p>
        <p className="tabular text-xs text-fg-3">
          {game.minutes > 0 ? `${formatHours(game.minutes / 60)} played` : "Never played"}
          {game.lastPlayedAt && ` · last ${relativeDay(new Date(game.lastPlayedAt)).toLowerCase()}`}
          {game.missing && " · no longer in your Steam library"}
        </p>
        {game.suggestion && game.status === "pending" && (
          <p className="mt-1 text-xs">
            <span className="text-fg-3">Looks like </span>
            <Link href={`/items/${game.suggestion.slug}`} className="font-medium text-accent hover:underline">
              {game.suggestion.title}
              {game.suggestion.editionName && ` (${game.suggestion.editionName})`}
            </Link>
            {game.suggestion.score < 1 && <Tag className="ml-1.5">{Math.round(game.suggestion.score * 100)}% alike</Tag>}
          </p>
        )}
        {error && <p className="mt-1 text-xs text-bad">{error}</p>}
      </div>
      {game.status === "ignored" ? (
        <Button size="sm" disabled={busy} onClick={() => act({ action: "restore" })}>
          <Undo2 /> Back to inbox
        </Button>
      ) : (
        <div className="flex flex-wrap gap-1.5">
          {game.suggestion && (
            <Button size="sm" variant="primary" disabled={busy} onClick={() => act({ action: "match", workId: game.suggestion!.workId, editionId: game.suggestion!.editionId })}>
              <Check /> That&apos;s it
            </Button>
          )}
          <Button size="sm" disabled={busy} onClick={() => setPicking(true)}>
            <Link2 /> Match…
          </Button>
          <Button size="sm" variant={game.suggestion ? "secondary" : "primary"} disabled={busy} onClick={() => act({ action: "create" })}>
            {busy ? <Loader2 className="animate-spin" /> : <Plus />} Add as new
          </Button>
          <Button size="sm" variant="ghost" disabled={busy} onClick={() => act({ action: "ignore" })} title="Tools, soundtracks, betas… things you don't want to keep track of">
            <EyeOff /> Ignore
          </Button>
        </div>
      )}
      <Modal open={picking} onClose={() => setPicking(false)} title={`Which item is “${game.name}”?`}>
        <WorkPicker
          autoFocus
          onPick={async (w) => {
            if (await act({ action: "match", workId: w.id })) setPicking(false);
          }}
        />
        <p className="mt-3 text-xs text-fg-3">It becomes a Steam copy of the item you pick. Change its edition afterwards on the item&apos;s page.</p>
      </Modal>
    </li>
  );
}
