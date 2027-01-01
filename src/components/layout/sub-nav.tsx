"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * A row of pill buttons for the sections of a page (Settings; Activity and Stats).
 * Shared by Love Cooking and Shelfwise (keep the two copies identical).
 */
export function SubNav({ items, label }: { items: { href: string; label: string; icon: LucideIcon; exact?: boolean }[]; label: string }) {
  const pathname = usePathname();
  return (
    <nav className="-mx-4 mb-6 flex gap-1 overflow-x-auto border-b border-line px-4 pb-4 sm:mx-0 sm:px-0" aria-label={label}>
      {items.map(({ href, label: text, icon: Icon, exact }) => {
        const active = exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm font-medium transition-colors",
              active ? "bg-accent-soft text-accent" : "text-fg-2 hover:bg-surface-2 hover:text-fg",
            )}
          >
            <Icon className="h-4 w-4" /> {text}
          </Link>
        );
      })}
    </nav>
  );
}
