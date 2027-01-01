"use client";
import { useState } from "react";
import Link from "next/link";
import { Heart, ShoppingBag, X } from "lucide-react";
import type { WishlistEntry } from "@/lib/collection";
import { useApp } from "@/components/app-context";
import { useEditor } from "@/components/auth/editor-context";
import { useApi } from "@/components/use-api";
import { Cover } from "@/components/covers/cover";
import { Button, IconButton, Tag } from "@/components/ui";
import { BoughtModal } from "@/components/item/item-panels";
import { formatMoney } from "@/lib/fields";
import { categoryStyle } from "@/lib/palette";

const PRIORITY = [
  { label: "High", tone: "accent" as const },
  { label: "Medium", tone: "info" as const },
  { label: "Low", tone: "neutral" as const },
];

export function WishlistCard({ item }: { item: WishlistEntry }) {
  const { categories, currency } = useApp();
  const editor = useEditor();
  const { call } = useApi();
  const [buying, setBuying] = useState(false);
  const c = categories.find((x) => x.id === item.work.categoryId);
  const p = PRIORITY[item.priority - 1] ?? PRIORITY[1];
  return (
    <li className="flex gap-3 rounded-xl border border-line bg-surface p-3 shadow-card" style={categoryStyle(c?.color)}>
      <Link href={`/items/${item.work.slug}`} className="w-16 shrink-0">
        <Cover src={item.work.cover} title={item.work.title} color={c?.color ?? "slate"} icon={c?.icon} shape={c?.coverShape} rounded="rounded-md" />
      </Link>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <Link href={`/items/${item.work.slug}`} className="block truncate font-medium hover:text-accent">
              {item.work.title}
            </Link>
            <p className="cat-fg text-xs font-medium">{c?.singular}</p>
          </div>
          {editor && (
            <IconButton label="Remove from wishlist" onClick={() => call(`/api/wishlist/${item.id}`, "DELETE")}>
              <X />
            </IconButton>
          )}
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-1.5">
          <Tag tone={p.tone}>{p.label}</Tag>
          {item.wanted && <Tag>{item.wanted}</Tag>}
          {item.work.owned && <Tag tone="good">Own another version</Tag>}
          {item.maxPrice !== null && <span className="tabular text-xs text-fg-2">up to {formatMoney(item.maxPrice, currency)}</span>}
        </div>
        {item.note && <p className="mt-1 text-xs text-fg-2">{item.note}</p>}
        {editor && c && (
          <div className="mt-auto pt-2">
            <Button size="sm" variant="primary" onClick={() => setBuying(true)}>
              <ShoppingBag /> I bought it
            </Button>
          </div>
        )}
      </div>
      {buying && c && <BoughtModal wish={item} work={{ title: item.work.title, editions: item.editions }} category={c} onClose={() => setBuying(false)} />}
    </li>
  );
}

export function GapCard({ gap }: { gap: { series: { name: string; slug: string }; position: number; work: WishlistEntry["work"] } }) {
  const { categories } = useApp();
  const editor = useEditor();
  const { call, busy } = useApi();
  const c = categories.find((x) => x.id === gap.work.categoryId);
  return (
    <li className="flex items-center gap-3 rounded-xl border border-dashed border-line-strong p-2.5">
      <Link href={`/items/${gap.work.slug}`} className="w-10 shrink-0">
        <Cover src={gap.work.cover} title={gap.work.title} color={c?.color ?? "slate"} icon={c?.icon} shape={c?.coverShape} rounded="rounded" muted />
      </Link>
      <div className="min-w-0 flex-1">
        <Link href={`/items/${gap.work.slug}`} className="block truncate text-sm font-medium hover:text-accent">
          {gap.work.title}
        </Link>
        <Link href={`/series/${gap.series.slug}`} className="block truncate text-xs text-fg-3 hover:text-accent">
          #{gap.position} in {gap.series.name}
        </Link>
      </div>
      {editor && (
        <Button size="sm" disabled={busy} onClick={() => call("/api/wishlist", "POST", { workId: gap.work.id })}>
          <Heart /> Want
        </Button>
      )}
    </li>
  );
}
