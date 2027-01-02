"use client";
import { useCallback, useEffect, useState } from "react";
import { Download, Square } from "lucide-react";
import { Button, ErrorText } from "@/components/ui";

export type Job = { running: boolean; total: number; done: number; filled: number; failed: number; error: string | null; finishedAt: string | null; pending: number };

const fetchJob = (init?: RequestInit) =>
  fetch("/api/steam/details", init)
    .then(async (res) => ({ ok: res.ok, data: await res.json().catch(() => ({})) }))
    .catch(() => null);

/**
 * Settings → Online sources: fill in developer, publisher, genres, year, description,
 * cover and edition release dates from the Steam store for every Steam game still to
 * be looked up, in the background.
 */
export function SteamDetailsFill({ initial }: { initial: Job }) {
  const [job, setJob] = useState<Job | null>(initial);
  const [problem, setProblem] = useState<string | null>(null);

  const apply = useCallback((r: { ok: boolean; data: Job & { error?: string } } | null) => {
    if (!r) setProblem("Couldn't reach Shelfwise. Check your connection.");
    else if (!r.ok) setProblem(r.data.error ?? "Couldn't check the progress");
    else {
      setProblem(null);
      setJob(r.data);
    }
  }, []);

  // While it runs, check every few seconds
  useEffect(() => {
    if (!job?.running) return;
    const t = setInterval(() => fetchJob().then(apply), 3000);
    return () => clearInterval(t);
  }, [job?.running, apply]);

  const act = (action: "start" | "stop") => fetchJob({ method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action }) }).then(apply);
  if (!job) return problem ? <ErrorText>{problem}</ErrorText> : null;
  const pct = job.total ? Math.round((job.done / job.total) * 100) : 0;
  const minutesLeft = Math.ceil(((job.total - job.done) * 1.6) / 60);

  return (
    <div className="space-y-2 rounded-lg border border-line p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-medium">Game details</p>
          <p className="text-xs text-fg-3">
            {job.running
              ? `Looking up ${job.done.toLocaleString("en-GB")} of ${job.total.toLocaleString("en-GB")} · about ${minutesLeft} min left`
              : job.pending
                ? `${job.pending.toLocaleString("en-GB")} ${job.pending === 1 ? "game hasn't" : "games haven't"} been looked up on the Steam store yet.`
                : "Every Steam game has been looked up."}
          </p>
        </div>
        {job.running ? (
          <Button size="sm" onClick={() => act("stop")}>
            <Square /> Stop
          </Button>
        ) : (
          job.pending > 0 && (
            <Button size="sm" onClick={() => act("start")}>
              <Download /> Fill in missing details
            </Button>
          )
        )}
      </div>
      {job.running && (
        <div className="h-1.5 overflow-hidden rounded-full bg-surface-3" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label="Looking up game details">
          <div className="h-full rounded-full bg-accent transition-[width] duration-500" style={{ width: `${pct}%` }} />
        </div>
      )}
      {!job.running && job.finishedAt && job.total > 0 && (
        <p className="text-xs text-fg-2">
          Last run: {job.done.toLocaleString("en-GB")} looked up, {job.filled.toLocaleString("en-GB")} had something filled in
          {job.failed ? `, ${job.failed} couldn't be saved (see the Shelfwise log)` : ""}.
        </p>
      )}
      {(job.error || problem) && <ErrorText>{job.error ?? problem}</ErrorText>}
      <p className="text-xs text-fg-3">
        Developer, publisher, genres, year, description, cover and each edition&apos;s release date. Only empty fields are filled; nothing you&apos;ve typed changes. It keeps going if you leave this page.
      </p>
    </div>
  );
}
