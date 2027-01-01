"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowDown, ArrowUp, GripVertical, Pencil, Plus, Trash2, X } from "lucide-react";
import type { SeriesView } from "@/lib/collection";
import { useApp } from "@/components/app-context";
import { useApi } from "@/components/use-api";
import { Modal } from "@/components/modal";
import { Button, Card, ErrorText, FormField, IconButton, Input, Textarea } from "@/components/ui";
import { WorkPicker } from "@/components/forms/work-picker";
import { Cover } from "@/components/covers/cover";
import { cn } from "@/lib/utils";

export function NewSeriesButton() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const { call, busy, error } = useApi();
  return (
    <>
      <Button variant="primary" onClick={() => setOpen(true)}>
        <Plus /> New series
      </Button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="New series"
        footer={
          <>
            <Button onClick={() => setOpen(false)}>Cancel</Button>
            <Button
              variant="primary"
              disabled={busy || !name.trim()}
              onClick={async () => {
                const s = await call<{ slug: string }>("/api/series", "POST", { name }, { refresh: false });
                if (s) router.push(`/series/${s.slug}`);
              }}
            >
              Create
            </Button>
          </>
        }
      >
        <FormField label="Name" htmlFor="series-name" hint="Tip: one franchise can have a release-order and a story-order series">
          <Input id="series-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Mass Effect, Alien films…" autoFocus />
        </FormField>
        <div className="mt-3">
          <ErrorText>{error}</ErrorText>
        </div>
      </Modal>
    </>
  );
}

/** Reorder, label, add and remove entries; rename or delete the series. */
export function SeriesEditor({ series }: { series: SeriesView }) {
  const router = useRouter();
  const { categories } = useApp();
  const { call, busy, error } = useApi();
  const [order, setOrder] = useState(series.entries);
  const [dragging, setDragging] = useState<number | null>(null);
  const [renaming, setRenaming] = useState(false);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState(series.name);
  const [description, setDescription] = useState(series.description ?? "");

  useEffect(() => {
    queueMicrotask(() => setOrder(series.entries));
  }, [series.entries]);

  async function saveOrder(next: typeof order) {
    setOrder(next);
    await call(`/api/series/${series.id}/entries`, "PUT", { order: next.map((e) => e.id) });
  }

  function move(from: number, to: number) {
    if (to < 0 || to >= order.length || from === to) return;
    const next = order.slice();
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    saveOrder(next);
  }

  return (
    <Card
      title="Order and entries"
      subtitle="Drag, or use the arrows. Changes save straight away."
      actions={
        <>
          <Button size="sm" variant="ghost" onClick={() => setRenaming(true)}>
            <Pencil /> Rename
          </Button>
          <Button
            size="sm"
            variant="danger"
            onClick={async () => {
              if (!confirm(`Delete the series “${series.name}”? The items stay in your collection.`)) return;
              if (await call(`/api/series/${series.id}`, "DELETE", undefined, { refresh: false })) {
                router.push("/series");
                router.refresh();
              }
            }}
          >
            <Trash2 /> Delete
          </Button>
        </>
      }
    >
      <ol className="space-y-1.5">
        {order.map((e, i) => {
          const c = categories.find((x) => x.id === e.work.categoryId);
          return (
            <li
              key={e.id}
              draggable
              onDragStart={() => setDragging(i)}
              onDragOver={(ev) => ev.preventDefault()}
              onDrop={() => {
                if (dragging !== null) move(dragging, i);
                setDragging(null);
              }}
              onDragEnd={() => setDragging(null)}
              className={cn("group flex items-center gap-2 rounded-lg border border-line bg-surface px-2 py-1.5", dragging === i && "opacity-40")}
            >
              <GripVertical className="h-4 w-4 shrink-0 cursor-grab text-fg-3" />
              <span className="tabular w-6 text-center text-xs font-semibold text-fg-3">{i + 1}</span>
              <div className="w-7 shrink-0">
                <Cover src={e.work.cover} title={e.work.title} color={c?.color ?? "slate"} icon={c?.icon} shape={c?.coverShape} rounded="rounded" muted={!e.work.owned} />
              </div>
              <Link href={`/items/${e.work.slug}`} className="min-w-0 flex-1 truncate text-sm font-medium hover:text-accent">
                {e.work.title}
                {!e.work.owned && <span className="ml-2 text-xs font-normal text-fg-3">{e.work.wanted ? "wanted" : "not owned"}</span>}
              </Link>
              <LabelInput entryId={e.id} value={e.label} />
              <IconButton label="Move up" disabled={i === 0 || busy} onClick={() => move(i, i - 1)}>
                <ArrowUp />
              </IconButton>
              <IconButton label="Move down" disabled={i === order.length - 1 || busy} onClick={() => move(i, i + 1)}>
                <ArrowDown />
              </IconButton>
              <IconButton label="Take out of the series" onClick={() => call(`/api/series-entries/${e.id}`, "DELETE")}>
                <X />
              </IconButton>
            </li>
          );
        })}
      </ol>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button size="sm" onClick={() => setAdding(true)}>
          <Plus /> Add from your collection
        </Button>
        <Link href={`/items/new?series=${series.id}&want=1`} className="inline-flex h-7 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-accent hover:bg-accent-soft">
          <Plus className="h-3.5 w-3.5" /> Add one you don&apos;t have yet
        </Link>
      </div>
      <div className="mt-3">
        <ErrorText>{error}</ErrorText>
      </div>

      <Modal open={adding} onClose={() => setAdding(false)} title={`Add to ${series.name}`}>
        <WorkPicker
          autoFocus
          onPick={async (w) => {
            if (await call(`/api/series/${series.id}/entries`, "POST", { workId: w.id })) setAdding(false);
          }}
        />
        <div className="mt-3">
          <ErrorText>{error}</ErrorText>
        </div>
      </Modal>

      <Modal
        open={renaming}
        onClose={() => setRenaming(false)}
        title="Rename series"
        footer={
          <>
            <Button onClick={() => setRenaming(false)}>Cancel</Button>
            <Button
              variant="primary"
              disabled={busy || !name.trim()}
              onClick={async () => {
                const s = await call<{ slug: string }>(`/api/series/${series.id}`, "PATCH", { name, description }, { refresh: false });
                if (s) {
                  setRenaming(false);
                  router.replace(`/series/${s.slug}`);
                  router.refresh();
                }
              }}
            >
              Save
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <FormField label="Name" htmlFor="rs-name">
            <Input id="rs-name" value={name} onChange={(e) => setName(e.target.value)} />
          </FormField>
          <FormField label="Description" htmlFor="rs-desc">
            <Textarea id="rs-desc" value={description} onChange={(e) => setDescription(e.target.value)} rows={3} />
          </FormField>
        </div>
      </Modal>
    </Card>
  );
}

function LabelInput({ entryId, value }: { entryId: string; value: string | null }) {
  const { call } = useApi();
  const [text, setText] = useState(value ?? "");
  return (
    <input
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => text !== (value ?? "") && call(`/api/series-entries/${entryId}`, "PATCH", { label: text })}
      placeholder="Label"
      aria-label="Label, e.g. Episode IV"
      className="hidden h-7 w-28 rounded-md border border-transparent bg-transparent px-2 text-xs text-fg-2 placeholder:text-fg-3 hover:border-line focus:border-accent focus:outline-none sm:block"
    />
  );
}
