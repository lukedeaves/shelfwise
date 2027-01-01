"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { Activity, Heart, Inbox, Layers, Library, Plus, Settings } from "lucide-react";
import { ThemeToggle } from "./theme";
import { HeaderSearch, HeaderSearchIcon } from "./header-search";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/", label: "Library", icon: Library, also: ["/items"] },
  { href: "/series", label: "Series", icon: Layers, also: [] },
  { href: "/wishlist", label: "Wishlist", icon: Heart, also: [] },
  { href: "/activity", label: "Activity", icon: Activity, also: ["/stats"] },
];

/** The current page is this section if the path is the section or inside it (so /login is not /log). */
function inSection(pathname: string, href: string, also: string[]) {
  const under = (base: string) => pathname === base || pathname.startsWith(`${base}/`);
  return (href === "/" ? pathname === "/" : under(href)) || also.some(under);
}

export function Header({
  isEditor,
  inboxCount,
}: {
  isEditor: boolean;
  inboxCount: number;
}) {
  const pathname = usePathname();
  const router = useRouter();
  // The menu joins the top row once every label fits: 1024px for up to four sections, 1280px for more
  const wide = NAV.length <= 4 ? "lg:flex" : "xl:flex";
  const stacked = NAV.length <= 4 ? "lg:hidden" : "xl:hidden";
  // Shortcut: "n" to add something ("/" for search lives in HeaderSearch)
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const t = e.target as HTMLElement;
      if (e.metaKey || e.ctrlKey || e.altKey || t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName) || document.querySelector("dialog[open]")) return;
      if (e.key === "n" && isEditor) {
        e.preventDefault();
        router.push("/items/new");
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router, isEditor]);


  // Signing in is a page of its own: just the name, no menu
  if (pathname === "/login") {
    return (
      <header className="sticky top-0 z-40 border-b border-line bg-[var(--glass)] backdrop-blur-xl backdrop-saturate-150">
        <div className="mx-auto flex h-14 max-w-[1600px] items-center gap-2 px-4 sm:px-6">
          <Link href="/" className="flex shrink-0 items-center gap-2" aria-label="Shelfwise home">
            <Logo />
            <span className="whitespace-nowrap font-display text-lg font-semibold tracking-tight">Shelfwise</span>
          </Link>
          <div className="ml-auto">
            <ThemeToggle />
          </div>
        </div>
      </header>
    );
  }

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-[var(--glass)] backdrop-blur-xl backdrop-saturate-150">
      <div className="mx-auto flex h-14 max-w-[1600px] items-center gap-2 px-4 sm:gap-3 sm:px-6">
        <Link href="/" className="flex shrink-0 items-center gap-2" aria-label="Shelfwise home">
          <Logo />
          <span className="whitespace-nowrap font-display text-lg font-semibold tracking-tight">Shelfwise</span>
        </Link>

        <nav className={cn("ml-2 hidden items-center gap-1", wide)} aria-label="Main">
          {NAV.map(({ href, label, icon: Icon, also }) => (
            <Link
              key={href}
              href={href}
              title={label}
              className={cn(
                "flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm font-medium transition-colors",
                inSection(pathname, href, also) ? "bg-accent-soft text-accent" : "text-fg-2 hover:bg-surface-2 hover:text-fg",
              )}
            >
              <Icon className="h-4 w-4 shrink-0" />
              {label}
            </Link>
          ))}
        </nav>

        <HeaderSearch resultsPath="/" iconHref="/?focus=search" placeholder="Search everything…" label="Search everything" />

        <div className="ml-auto flex shrink-0 items-center gap-0.5 sm:gap-1 lg:ml-2">
          <HeaderSearchIcon iconHref="/?focus=search" active={false} />
          {isEditor && (
            <Link
              href="/items/new"
              className="inline-flex h-9 items-center gap-1.5 rounded-full bg-accent px-2.5 text-sm min-[480px]:px-3.5 sm:mr-1 font-medium text-accent-fg shadow-card transition-colors hover:bg-accent-hover"
            >
              <Plus className="h-4 w-4" />
              <span className="hidden min-[480px]:inline">Add</span>
            </Link>
          )}
          {isEditor && inboxCount > 0 && (
            <Link
              href="/inbox"
              title={`${inboxCount} Steam game${inboxCount === 1 ? "" : "s"} to review`}
              className="relative inline-flex h-9 w-8 items-center justify-center sm:w-9 rounded-lg text-fg-2 hover:bg-surface-2 hover:text-fg"
            >
              <Inbox className="h-4 w-4" />
              <span className="tabular absolute -right-0.5 -top-0.5 min-w-[18px] rounded-full bg-accent px-1 text-center text-[10px] font-bold leading-[18px] text-accent-fg">
                {inboxCount > 99 ? "99+" : inboxCount}
              </span>
            </Link>
          )}
          <Link
            href="/settings"
            title="Settings"
            aria-label="Settings"
            className={cn(
              "inline-flex h-9 w-8 items-center justify-center sm:w-9 rounded-lg hover:bg-surface-2 hover:text-fg",
              pathname.startsWith("/settings") ? "text-accent" : "text-fg-2",
            )}
          >
            <Settings className="h-4 w-4" />
          </Link>
          <ThemeToggle />
        </div>
      </div>

      {/* Until every label fits in the top row, the menu sits on its own row, in full */}
      <nav className={cn("flex gap-0.5 overflow-x-auto px-4 pb-2 sm:gap-1 sm:px-6", stacked)} aria-label="Main">
        {NAV.map(({ href, label, icon: Icon, also }) => (
          <Link
            key={href}
            href={href}
            className={cn(
              "flex h-8 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-sm font-medium sm:px-3",
              inSection(pathname, href, also) ? "bg-accent-soft text-accent" : "text-fg-2",
            )}
          >
            <Icon className="h-4 w-4" />
            {label}
          </Link>
        ))}
      </nav>
    </header>
  );
}

/** Three offset covers, like a small stack on a shelf. */
export function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn("h-8 w-8", className)} aria-hidden="true">
      <rect x="3" y="7" width="13" height="19" rx="2.5" fill="#6d28d9" transform="rotate(-8 9.5 16.5)" />
      <rect x="10" y="5" width="13" height="20" rx="2.5" fill="#0f766e" />
      <rect x="16" y="7" width="13" height="19" rx="2.5" fill="var(--accent)" transform="rotate(8 22.5 16.5)" />
      <rect x="19.5" y="11" width="6" height="1.8" rx="0.9" fill="white" opacity="0.85" transform="rotate(8 22.5 16.5)" />
    </svg>
  );
}
