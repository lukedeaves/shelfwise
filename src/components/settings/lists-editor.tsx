"use client";
import { useState } from "react";
import { Check, Pencil, Plus, Trash2, X } from "lucide-react";
import { useApp } from "@/components/app-context";
import { useApi } from "@/components/use-api";
import { Button, Card, ErrorText, IconButton, Input } from "@/components/ui";
import type { ListEntry } from "@/lib/types";
import { CategoryIcon } from "@/lib/icons";
import { categoryStyle } from "@/lib/palette";
import { cn } from "@/lib/utils";

const META = {
  storefronts: { title: "Stores", hint: "Where you bought it: Steam, GOG, PlayStation Store, a shop…" },
  platforms: { title: "Platforms", hint: "What it runs on." },
  formats: { title: "Formats", hint: "Disc, Blu-ray, vinyl, hardback… Mark digital formats so they don't ask where they're kept." },
  locations: { title: "Locations", hint: "Where physical things are kept: rooms, shelves, boxes." },
} as const;

type ListType = keyof typeof META;

export function ListsEditor({ usage }: { usage: Record<string, number> }) {
  const { lists } = useApp();
  return (
    <div className="grid gap-6 xl:grid-cols-2">
      {(Object.keys(META) as ListType[]).map((type) => (
        <ListCard key={type} type={type} entries={lists[type]} usage={usage} />
      ))}
    </div>
  );
}

function ListCard({ type, entries, usage }: { type: ListType; entries: ListEntry[]; usage: Record<string, number> }) {
  const { categories } = useApp();
  const { call, busy, error } = useApi();
  const [name, setName] = useState("");
  const withCats = type !== "locations";
  return (
    <Card title={META[type].title} subtitle={META[type].hint} bodyClassName="p-0">
      <ul className="divide-y divide-line">
        {entries.map((e) => (
          <Row key={e.id} type={type} entry={e} count={usage[e.id] ?? 0} withCats={withCats} />
        ))}
      </ul>
      <form
        className="flex gap-2 border-t border-line p-3"
        onSubmit={async (ev) => {
          ev.preventDefault();
          if (!name.trim()) return;
          // New entries apply to every category that already uses this list, or all built-in ones
          const used = new Set(entries.flatMap((x) => x.categories));
          const cats = withCats ? (used.size ? Array.from(used) : categories.filter((c) => c.builtin).map((c) => c.id)) : [];
          if (await call(`/api/lists/${type}`, "POST", { name, categories: cats })) setName("");
        }}
      >
        <Input value={name} onChange={(e) => setName(e.target.value)} placeholder={`Add a ${META[type].title.toLowerCase().replace(/s$/, "")}…`} className="h-8" aria-label={`New ${type}`} />
        <Button type="submit" size="sm" disabled={busy || !name.trim()}>
          <Plus /> Add
        </Button>
      </form>
      {error && (
        <div className="px-3 pb-3">
          <ErrorText>{error}</ErrorText>
        </div>
      )}
    </Card>
  );
}

function Row({ type, entry, count, withCats }: { type: ListType; entry: ListEntry; count: number; withCats: boolean }) {
  const { categories } = useApp();
  const { call } = useApi();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(entry.name);
  const toggleCat = (id: string) =>
    call(`/api/lists/${type}/${entry.id}`, "PATCH", { categories: entry.categories.includes(id) ? entry.categories.filter((c) => c !== id) : [...entry.categories, id] });

  return (
    <li className="px-4 py-2.5">
      <div className="flex items-center gap-2">
        {editing ? (
          <form
            className="flex flex-1 gap-2"
            onSubmit={async (e) => {
              e.preventDefault();
              if (await call(`/api/lists/${type}/${entry.id}`, "PATCH", { name })) setEditing(false);
            }}
          >
            <Input value={name} onChange={(e) => setName(e.target.value)} className="h-8" autoFocus aria-label="Name" />
            <IconButton label="Save" type="submit">
              <Check />
            </IconButton>
            <IconButton label="Cancel" onClick={() => setEditing(false)}>
              <X />
            </IconButton>
          </form>
        ) : (
          <>
            <span className="flex-1 text-sm font-medium">{entry.name}</span>
            <span className="tabular text-xs text-fg-3">{count} used</span>
            {type === "formats" && (
              <button
                type="button"
                onClick={() => call(`/api/lists/formats/${entry.id}`, "PATCH", { physical: !entry.physical })}
                className="rounded-full bg-surface-2 px-2 py-0.5 text-xs text-fg-2 hover:text-fg"
                title="Switch between physical and digital"
              >
                {entry.physical === false ? "Digital" : "Physical"}
              </button>
            )}
            <IconButton label="Rename" onClick={() => setEditing(true)}>
              <Pencil />
            </IconButton>
            <IconButton
              label="Delete"
              onClick={() => confirm(count ? `${count} copies use “${entry.name}”. They'll keep everything else, with this left blank. Delete it?` : `Delete “${entry.name}”?`) && call(`/api/lists/${type}/${entry.id}`, "DELETE")}
            >
              <Trash2 />
            </IconButton>
          </>
        )}
      </div>
      {withCats && (
        <div className="mt-1.5 flex flex-wrap gap-1">
          {categories.map((c) => {
            const on = entry.categories.includes(c.id);
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => toggleCat(c.id)}
                style={categoryStyle(c.color)}
                aria-pressed={on}
                title={on ? `Used for ${c.name}. Click to stop.` : `Not used for ${c.name}. Click to use.`}
                className={cn("flex h-6 items-center gap-1 rounded-full px-2 text-[11px] font-medium", on ? "cat-tag" : "text-fg-3 opacity-60 hover:opacity-100")}
              >
                <CategoryIcon name={c.icon} className="h-3 w-3" /> {c.name}
              </button>
            );
          })}
        </div>
      )}
    </li>
  );
}
