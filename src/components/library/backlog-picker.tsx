"use client";
import { useState } from "react";
import Link from "next/link";
import { Dices, RefreshCw } from "lucide-react";
import type { WorkRef } from "@/lib/collection";
import { useApp } from "@/components/app-context";
import { Modal } from "@/components/modal";
import { Button, buttonClass } from "@/components/ui";
import { Cover } from "@/components/covers/cover";

/** "What next?": picks something you own but haven't started. */
export function BacklogPicker({ categorySlug }: { categorySlug?: string }) {
  const { categories } = useApp();
  const [open, setOpen] = useState(false);
  const [work, setWork] = useState<WorkRef | null | undefined>(undefined);
  const [count, setCount] = useState(0);
  const [busy, setBusy] = useState(false);

  async function roll(skip?: string) {
    setBusy(true);
    const params = new URLSearchParams();
    if (categorySlug) params.set("cat", categorySlug);
    if (skip) params.set("not", skip);
    const res = await fetch(`/api/works/random?${params}`).then((r) => r.json()).catch(() => ({ work: null }));
    setWork(res.work ?? null);
    setCount(res.of ?? 0);
    setBusy(false);
  }

  const c = categories.find((x) => x.id === work?.categoryId);
  return (
    <>
      <Button
        variant="ghost"
        onClick={() => {
          setOpen(true);
          roll();
        }}
        title="Pick something you own but haven't started"
      >
        <Dices /> What next?
      </Button>
      <Modal open={open} onClose={() => setOpen(false)} title="What next?">
        {work === undefined ? (
          <p className="py-6 text-center text-sm text-fg-3">Picking…</p>
        ) : work === null ? (
          <p className="py-6 text-center text-sm text-fg-2">Nothing waiting: everything you own has been started. Set an item&apos;s progress to “Not started” to add it to the pile.</p>
        ) : (
          <div className="flex flex-col items-center gap-4 py-2 text-center">
            <div className="w-40">
              <Cover src={work.cover} title={work.title} color={c?.color ?? "slate"} icon={c?.icon} shape={c?.coverShape} rounded="rounded-xl" />
            </div>
            <div>
              <p className="font-display text-2xl font-semibold">{work.title}</p>
              <p className="text-sm text-fg-3">
                {[c?.singular, work.year].filter(Boolean).join(" · ")} · one of {count} not started
              </p>
            </div>
            <div className="flex gap-2">
              <Button onClick={() => roll(work.id)} disabled={busy || count < 2}>
                <RefreshCw /> Another
              </Button>
              <Link href={`/items/${work.slug}`} className={buttonClass("primary")} onClick={() => setOpen(false)}>
                Open it
              </Link>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}
