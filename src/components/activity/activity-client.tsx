"use client";
import { useState } from "react";
import Link from "next/link";
import { Play, Trash2, Undo2, CheckCircle2 } from "lucide-react";
import type { WorkDetail, WorkRef } from "@/lib/collection";
import { useApp } from "@/components/app-context";
import { useEditor } from "@/components/auth/editor-context";
import { useApi } from "@/components/use-api";
import { Modal } from "@/components/modal";
import { Button, IconButton } from "@/components/ui";
import { WorkPicker } from "@/components/forms/work-picker";
import { ActivityModal } from "@/components/item/item-panels";
import { Cover } from "@/components/covers/cover";
import { categoryStyle } from "@/lib/palette";
import { formatHours, relativeDay } from "@/lib/utils";

/** Pick anything, then log a session for it. */
export function QuickLog() {
  const { categories } = useApp();
  const [picking, setPicking] = useState(false);
  const [work, setWork] = useState<WorkDetail | null>(null);
  const category = categories.find((c) => c.id === work?.categoryId);
  return (
    <>
      <Button variant="primary" onClick={() => setPicking(true)}>
        <Play /> Log something
      </Button>
      <Modal open={picking} onClose={() => setPicking(false)} title="What did you play, watch, read or listen to?">
        <WorkPicker
          autoFocus
          onPick={async (w) => {
            const res = await fetch(`/api/works/${w.id}`);
            if (res.ok) {
              setWork(await res.json());
              setPicking(false);
            }
          }}
        />
      </Modal>
      {work && category && <ActivityModal work={work} category={category} onClose={() => setWork(null)} />}
    </>
  );
}

type Entry = { id: string; date: string; minutes: number | null; note: string | null; completed: boolean; copyLabel: string | null; work: WorkRef };

export function ActivityList({ entries }: { entries: Entry[] }) {
  const { categories } = useApp();
  const editor = useEditor();
  const { call } = useApi();
  const months = new Map<string, Entry[]>();
  for (const e of entries) {
    const key = new Date(e.date).toLocaleDateString("en-GB", { month: "long", year: "numeric" });
    months.set(key, [...(months.get(key) ?? []), e]);
  }
  return (
    <div className="space-y-8">
      {Array.from(months).map(([month, list]) => {
        const minutes = list.reduce((s, e) => s + (e.minutes ?? 0), 0);
        return (
          <section key={month}>
            <div className="mb-3 flex items-baseline justify-between">
              <h2 className="font-display text-lg font-semibold">{month}</h2>
              <span className="tabular text-xs text-fg-3">
                {list.length} entr{list.length === 1 ? "y" : "ies"}
                {minutes > 0 && ` · ${formatHours(minutes / 60)}`}
              </span>
            </div>
            <ul className="divide-y divide-line rounded-xl border border-line bg-surface shadow-card">
              {list.map((e) => {
                const c = categories.find((x) => x.id === e.work.categoryId);
                return (
                  <li key={e.id} className="group flex items-center gap-3 px-3 py-2.5" style={categoryStyle(c?.color)}>
                    <Link href={`/items/${e.work.slug}`} className="w-9 shrink-0">
                      <Cover src={e.work.cover} title={e.work.title} color={c?.color ?? "slate"} icon={c?.icon} shape={c?.coverShape} rounded="rounded" />
                    </Link>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm">
                        <Link href={`/items/${e.work.slug}`} className="font-medium hover:text-accent">
                          {e.work.title}
                        </Link>
                        <span className="text-fg-3"> · {c?.verb}</span>
                        {e.completed && (
                          <span className="ml-1.5 inline-flex items-center gap-1 text-xs font-medium text-good">
                            <CheckCircle2 className="h-3 w-3" /> finished
                          </span>
                        )}
                      </p>
                      <p className="truncate text-xs text-fg-3">{[e.copyLabel, e.note].filter(Boolean).join(" · ")}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-xs font-medium text-fg-2">{relativeDay(new Date(e.date))}</p>
                      {e.minutes ? <p className="tabular text-xs text-fg-3">{formatHours(e.minutes / 60)}</p> : null}
                    </div>
                    {editor && (
                      <IconButton label="Delete entry" className="opacity-0 group-hover:opacity-100" onClick={() => confirm("Delete this entry?") && call(`/api/activity/${e.id}`, "DELETE")}>
                        <Trash2 />
                      </IconButton>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

type Loan = { id: string; borrower: string; lentOn: string; dueOn: string | null; overdue: boolean; note: string | null; copyLabel: string; work: WorkRef };

export function LoanList({ loans }: { loans: Loan[] }) {
  const { categories } = useApp();
  const editor = useEditor();
  const { call } = useApi();
  return (
    <ul className="grid gap-2 md:grid-cols-2">
      {loans.map((l) => {
        const c = categories.find((x) => x.id === l.work.categoryId);
        const overdue = l.overdue;
        return (
          <li key={l.id} className="flex items-center gap-3 rounded-xl border border-line bg-surface p-2.5 shadow-card">
            <Link href={`/items/${l.work.slug}`} className="w-9 shrink-0">
              <Cover src={l.work.cover} title={l.work.title} color={c?.color ?? "slate"} icon={c?.icon} shape={c?.coverShape} rounded="rounded" />
            </Link>
            <div className="min-w-0 flex-1">
              <Link href={`/items/${l.work.slug}`} className="block truncate text-sm font-medium hover:text-accent">
                {l.work.title}
              </Link>
              <p className="truncate text-xs text-fg-3">
                With <span className="font-medium text-fg-2">{l.borrower}</span> since {relativeDay(new Date(l.lentOn)).toLowerCase()}
                {l.dueOn && <span className={overdue ? "font-semibold text-bad" : ""}> · due {new Date(l.dueOn).toLocaleDateString("en-GB")}</span>}
              </p>
            </div>
            {editor && (
              <Button size="sm" onClick={() => call(`/api/loans/${l.id}`, "PATCH", {})}>
                <Undo2 /> Returned
              </Button>
            )}
          </li>
        );
      })}
    </ul>
  );
}
