"use client";
import { useState } from "react";
import { CheckCircle2, XCircle } from "lucide-react";
import { Button } from "@/components/ui";

const SAMPLES: Record<string, string> = { tmdb: "Alien", "steam-store": "Portal 2", igdb: "Portal 2", musicbrainz: "Abbey Road", openlibrary: "Dune" };

/** Runs a real search and opens the first result, to show a lookup source works (or why it doesn't). */
export function ProviderTest({ id }: { id: string }) {
  const [state, setState] = useState<{ busy?: boolean; ok?: string; error?: string }>({});
  const q = SAMPLES[id] ?? "test";
  const run = async () => {
    setState({ busy: true });
    try {
      const res = await fetch(`/api/lookup/search?provider=${encodeURIComponent(id)}&q=${encodeURIComponent(q)}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return setState({ error: data.error ?? `It failed (${res.status})` });
      const first = data.results?.[0];
      if (!first) return setState({ error: `Searching for “${q}” found nothing` });
      const dres = await fetch("/api/lookup/details", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ provider: id, id: first.id, withCover: false }) });
      const d = await dres.json().catch(() => ({}));
      if (!dres.ok) return setState({ error: d.error ?? `Searching worked, but opening a result failed (${dres.status})` });
      setState({ ok: `Working: “${q}” found ${data.results.length} results, the first being ${first.title}${first.year ? ` (${first.year})` : ""}.` });
    } catch {
      setState({ error: "Couldn't reach Shelfwise" });
    }
  };
  return (
    <div className="mt-1.5 space-y-1.5">
      <Button size="sm" variant="ghost" onClick={run} disabled={state.busy} className="-ml-2.5">
        {state.busy ? "Testing…" : "Test"}
      </Button>
      {state.ok && (
        <p role="status" className="flex items-start gap-1.5 text-xs text-good">
          <CheckCircle2 className="mt-px h-3.5 w-3.5 shrink-0" /> {state.ok}
        </p>
      )}
      {state.error && (
        <p role="status" className="flex items-start gap-1.5 text-xs text-bad">
          <XCircle className="mt-px h-3.5 w-3.5 shrink-0" /> {state.error}
        </p>
      )}
    </div>
  );
}
