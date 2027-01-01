"use client";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { Search } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Header search, shared by Love Cooking and Shelfwise (keep the two copies identical).
 * Wide screens get a search box; narrow screens get an icon that opens the results page.
 * "/" focuses the box, or opens the results page when the box is hidden.
 */
export interface HeaderSearchProps {
  /** Page that shows results for ?q= */
  resultsPath: string;
  /** Where the icon goes on narrow screens */
  iconHref: string;
  placeholder: string;
  label: string;
  hint?: string;
}

function SearchBox({ resultsPath, iconHref, placeholder, label, hint }: HeaderSearchProps) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const current = pathname === resultsPath ? (params.get("q") ?? "") : "";
  const [q, setQ] = useState(current);
  const ref = useRef<HTMLInputElement>(null);

  // Show the current search while on the results page
  useEffect(() => {
    queueMicrotask(() => setQ(current));
  }, [current]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const t = e.target as HTMLElement;
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey || t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName) || document.querySelector("dialog[open]")) return;
      e.preventDefault();
      if (ref.current && ref.current.offsetParent !== null) ref.current.focus();
      else router.push(iconHref);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router, iconHref]);

  return (
    <form
      className="ml-auto hidden min-w-0 max-w-xs flex-1 lg:block"
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        router.push(q.trim() ? `${resultsPath}?q=${encodeURIComponent(q.trim())}` : resultsPath);
      }}
    >
      <label className="relative block">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-3" />
        <input
          ref={ref}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={`${placeholder}  /`}
          aria-label={label}
          title={hint}
          className="h-9 w-full rounded-full border border-line bg-surface/70 pl-8 pr-3 text-sm placeholder:text-fg-3 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25"
        />
      </label>
    </form>
  );
}

/** The search box (wide screens). Place before the header's buttons. */
export function HeaderSearch(props: HeaderSearchProps) {
  return (
    <Suspense fallback={<div className="ml-auto hidden min-w-0 max-w-xs flex-1 lg:block" />}>
      <SearchBox {...props} />
    </Suspense>
  );
}

/** The search icon (narrow screens). Place first among the header's buttons. */
export function HeaderSearchIcon({ iconHref, active }: { iconHref: string; active: boolean }) {
  return (
    <Link
      href={iconHref}
      title="Search"
      aria-label="Search"
      className={cn("inline-flex h-9 w-8 items-center justify-center sm:w-9 rounded-lg hover:bg-surface-2 hover:text-fg lg:hidden", active ? "text-accent" : "text-fg-2")}
    >
      <Search className="h-4 w-4" />
    </Link>
  );
}
