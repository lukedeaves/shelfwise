"use client";
import { useEffect, useState } from "react";
import { Download } from "lucide-react";
import { Button } from "@/components/ui";
import { useApi } from "@/components/use-api";
import { cn } from "@/lib/utils";

/** "Fill in from Steam": missing developer, publisher, genres, year, description, cover and release dates. */
export function SteamFillButton({ workId }: { workId: string }) {
  const { call, busy, error } = useApi();
  const [message, setMessage] = useState<string | null>(null);
  useEffect(() => {
    if (!message) return;
    const t = setTimeout(() => setMessage(null), 6000);
    return () => clearTimeout(t);
  }, [message]);
  const shown = busy ? null : (error ?? message);
  return (
    <span className="relative">
      <Button
        className="rounded-full bg-surface/80 backdrop-blur"
        disabled={busy}
        title="Fill in whatever is missing from the Steam store. Nothing you've typed is changed."
        onClick={async () => {
          setMessage(null);
          const r = await call<{ filled: string[] }>(`/api/works/${workId}/steam-details`, "POST");
          if (r) setMessage(r.filled.length ? `Filled in ${joinList(r.filled)}.` : "Nothing was missing that Steam has.");
        }}
      >
        <Download /> {busy ? "Asking Steam…" : "Fill in from Steam"}
      </Button>
      {shown && (
        <span role="status" className={cn("absolute left-0 top-full z-20 mt-2 w-max max-w-72 rounded-lg border px-3 py-2 text-sm shadow-lift", error ? "border-bad/30 bg-bad-soft text-bad" : "border-line bg-surface text-fg")}>
          {shown}
        </span>
      )}
    </span>
  );
}

const joinList = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);
