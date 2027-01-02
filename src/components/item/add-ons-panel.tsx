"use client";
import { useEffect, useMemo, useState } from "react";
import { Check, Download, Plus, Puzzle, Trash2 } from "lucide-react";
import { Modal } from "home-design";
import type { WorkDetail } from "@/lib/collection";
import { useEditor } from "@/components/auth/editor-context";
import { useApi } from "@/components/use-api";
import { Button, Card, Checkbox, ErrorText, FormField, IconButton, Input, Select, Tag } from "@/components/ui";
import { ADD_ON_CATEGORIES, ADD_ON_KINDS, addOnKindLabel } from "@/lib/kinds";
import { cn } from "@/lib/utils";

type SteamDlc = { appId: number; name: string; kind: string; added: boolean; owned: boolean };

/**
 * DLC, expansion packs and soundtracks, kept on the game's page so they don't fill
 * up the library. Items with a Steam copy can pick theirs from Steam's list.
 */
export function AddOnsPanel({ work, categoryKey }: { work: WorkDetail; categoryKey: string | null }) {
  const editor = useEditor();
  const { call } = useApi();
  const [adding, setAdding] = useState(false);
  const [fromSteam, setFromSteam] = useState(false);
  const hasSteam = work.editions.some((e) => e.copies.some((c) => c.externalSource === "steam" && c.externalId));
  const shown = work.addOns.length > 0 || (editor && ADD_ON_CATEGORIES.includes(categoryKey ?? ""));
  if (!shown) return null;

  const owned = work.addOns.filter((a) => a.owned).length;
  const groups = ADD_ON_KINDS.map((k) => ({ ...k, items: work.addOns.filter((a) => a.kind === k.value) })).filter((g) => g.items.length);

  return (
    <Card
      title={
        <span className="flex items-center gap-1.5">
          <Puzzle className="h-4 w-4 text-fg-3" /> Add-ons
          {work.addOns.length > 0 && (
            <span className="tabular text-sm font-normal text-fg-3">
              · {owned} of {work.addOns.length} owned
            </span>
          )}
        </span>
      }
      actions={
        editor && (
          <div className="flex gap-1">
            {hasSteam && (
              <Button size="sm" variant="ghost" onClick={() => setFromSteam(true)}>
                <Download /> From Steam
              </Button>
            )}
            <Button size="sm" variant="ghost" onClick={() => setAdding(true)}>
              <Plus /> Add
            </Button>
          </div>
        )
      }
    >
      {work.addOns.length === 0 ? (
        <p className="text-sm text-fg-3">
          DLC, expansion packs and soundtracks live here rather than in your library.
          {hasSteam ? " Use From Steam to tick the ones you own from Steam's list." : ""}
        </p>
      ) : (
        <div className="space-y-4">
          {groups.map((g) => (
            <div key={g.value}>
              <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-fg-3">
                {g.label} <span className="tabular font-normal">({g.items.length})</span>
              </p>
              <ul className="divide-y divide-line rounded-lg border border-line">
                {g.items.map((a) => (
                  <li key={a.id} className="group flex items-center gap-3 px-3 py-2">
                    <button
                      type="button"
                      disabled={!editor}
                      onClick={() => call(`/api/addons/${a.id}`, "PATCH", { owned: !a.owned })}
                      aria-label={a.owned ? `${a.name}: owned. Mark as not owned` : `${a.name}: not owned. Mark as owned`}
                      title={editor ? (a.owned ? "Owned. Click to mark as not owned" : "Not owned. Click to mark as owned") : undefined}
                      className={cn(
                        "flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors",
                        a.owned ? "border-accent bg-accent text-accent-fg" : "border-line-strong bg-surface",
                        editor && "hover:border-accent",
                      )}
                    >
                      {a.owned && <Check className="h-3.5 w-3.5" />}
                    </button>
                    <span className={cn("min-w-0 flex-1 truncate text-sm", !a.owned && "text-fg-3")} title={a.name}>
                      {a.name}
                    </span>
                    {!a.owned && <Tag className="shrink-0">Not owned</Tag>}
                    {editor && (
                      <IconButton label={`Remove ${a.name}`} className="opacity-0 focus:opacity-100 group-hover:opacity-100" onClick={() => call(`/api/addons/${a.id}`, "DELETE")}>
                        <Trash2 />
                      </IconButton>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
      {adding && <AddOnModal workId={work.id} onClose={() => setAdding(false)} />}
      {fromSteam && <SteamDlcModal workId={work.id} onClose={() => setFromSteam(false)} />}
    </Card>
  );
}

function AddOnModal({ workId, onClose }: { workId: string; onClose: () => void }) {
  const { call, busy, error } = useApi();
  const [name, setName] = useState("");
  const [kind, setKind] = useState("dlc");
  const [owned, setOwned] = useState(true);
  const save = async () => {
    if (await call(`/api/works/${workId}/addons`, "POST", { name, kind, owned })) onClose();
  };
  return (
    <Modal
      open
      onClose={onClose}
      title="Add an add-on"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" disabled={!name.trim() || busy} onClick={save}>
            Add
          </Button>
        </>
      }
    >
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim()) save();
        }}
      >
        <FormField label="Name" htmlFor="ao-name">
          <Input id="ao-name" value={name} onChange={(e) => setName(e.target.value)} autoFocus placeholder="Barbarian Invasion" />
        </FormField>
        <FormField label="Kind" htmlFor="ao-kind">
          <Select id="ao-kind" value={kind} onChange={(e) => setKind(e.target.value)}>
            {ADD_ON_KINDS.map((k) => (
              <option key={k.value} value={k.value}>
                {k.label}
              </option>
            ))}
          </Select>
        </FormField>
        <Checkbox checked={owned} onChange={setOwned} label="I own it" />
        <ErrorText>{error}</ErrorText>
      </form>
    </Modal>
  );
}

function SteamDlcModal({ workId, onClose }: { workId: string; onClose: () => void }) {
  const { call, busy, error } = useApi();
  const [list, setList] = useState<SteamDlc[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [ticked, setTicked] = useState<Set<number>>(new Set());
  const [filter, setFilter] = useState("");

  useEffect(() => {
    let live = true;
    fetch(`/api/works/${workId}/addons/steam`)
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!live) return;
        if (!res.ok) setLoadError(data.error ?? "Couldn't get the list from Steam");
        else setList(data.dlc);
      })
      .catch(() => live && setLoadError("Couldn't reach Shelfwise. Check your connection."));
    return () => {
      live = false;
    };
  }, [workId]);

  const visible = useMemo(() => (list ?? []).filter((d) => !filter || d.name.toLowerCase().includes(filter.toLowerCase())), [list, filter]);
  const choosable = visible.filter((d) => !d.owned);
  const toggle = (id: number) =>
    setTicked((t) => {
      const next = new Set(t);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const save = async () => {
    const rows = (list ?? []).filter((d) => ticked.has(d.appId)).map(({ appId, name, kind }) => ({ appId, name, kind }));
    if (await call(`/api/works/${workId}/addons`, "POST", { steam: rows })) onClose();
  };

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title="Add-ons from Steam"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" disabled={ticked.size === 0 || busy} onClick={save}>
            Add {ticked.size > 0 ? ticked.size : ""} as owned
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <p className="text-sm text-fg-2">
          Steam lists these for the game, but it doesn&apos;t tell other apps which ones you own, so tick yours. They&apos;re kept on this page, not in your library.
        </p>
        {loadError ? (
          <ErrorText>{loadError}</ErrorText>
        ) : !list ? (
          <p className="text-sm text-fg-3">Asking Steam…</p>
        ) : list.length === 0 ? (
          <p className="text-sm text-fg-3">Steam doesn&apos;t list any DLC for this game.</p>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2">
              {list.length > 8 && <Input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Filter…" className="max-w-xs" aria-label="Filter the list" />}
              <Button size="sm" variant="ghost" onClick={() => setTicked(new Set([...ticked, ...choosable.map((d) => d.appId)]))} disabled={choosable.length === 0}>
                Tick all{filter ? " shown" : ""}
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setTicked(new Set())} disabled={ticked.size === 0}>
                Clear
              </Button>
              <span className="tabular ml-auto text-xs text-fg-3">{list.length} listed</span>
            </div>
            <ul className="max-h-[50vh] divide-y divide-line overflow-y-auto rounded-lg border border-line">
              {visible.map((d) => (
                <li key={d.appId}>
                  <label className={cn("flex cursor-pointer items-center gap-3 px-3 py-2 text-sm hover:bg-surface-2", d.owned && "cursor-default opacity-60")}>
                    <input type="checkbox" className="h-4 w-4 accent-[var(--accent)]" checked={d.owned || ticked.has(d.appId)} disabled={d.owned} onChange={() => toggle(d.appId)} />
                    <span className="min-w-0 flex-1 truncate" title={d.name}>
                      {d.name}
                    </span>
                    {d.kind !== "dlc" && <Tag className="shrink-0">{addOnKindLabel(d.kind)}</Tag>}
                    {d.owned ? <Tag tone="good" className="shrink-0">Added</Tag> : d.added ? <Tag className="shrink-0">Added, not owned</Tag> : null}
                  </label>
                </li>
              ))}
            </ul>
          </>
        )}
        <ErrorText>{error}</ErrorText>
      </div>
    </Modal>
  );
}
