"use client";
import { Activity, Heart, Inbox, Layers, Library } from "lucide-react";
import { AppHeader, HeaderAction, ShelfwiseLogo } from "home-design";

/** Shelfwise's header: built once here, used on every page. */
export function Header({ isEditor, inboxCount }: { isEditor: boolean; inboxCount: number }) {
  return (
    <AppHeader
      name="Shelfwise"
      logo={<ShelfwiseLogo />}
      items={[
        { href: "/", label: "Library", icon: <Library />, also: ["/items"] },
        { href: "/series", label: "Series", icon: <Layers /> },
        { href: "/wishlist", label: "Wishlist", icon: <Heart /> },
        { href: "/activity", label: "Activity", icon: <Activity />, also: ["/stats"] },
      ]}
      search={{ resultsPath: "/", iconHref: "/?focus=search", placeholder: "Search everything…", label: "Search everything" }}
      addHref="/items/new"
      isEditor={isEditor}
      actions={
        isEditor && inboxCount > 0 ? (
          <HeaderAction href="/inbox" label={`${inboxCount} Steam game${inboxCount === 1 ? "" : "s"} to review`} count={inboxCount}>
            <Inbox />
          </HeaderAction>
        ) : null
      }
    />
  );
}
