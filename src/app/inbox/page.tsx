import Link from "next/link";
import { redirect } from "next/navigation";
import { Inbox } from "lucide-react";
import { isEditor } from "@/lib/auth";
import { db } from "@/lib/db";
import { getInbox } from "@/lib/steam-inbox";
import { steamConfigured } from "@/lib/steam";
import { Card, EmptyState, PageTitle } from "@/components/ui";
import { BulkActions, InboxRow, SyncNowButton } from "@/components/inbox/inbox-client";
import { relativeDay, cn } from "@/lib/utils";

export const metadata = { title: "Steam inbox" };

export default async function InboxPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  if (!(await isEditor())) redirect("/login?next=/inbox");
  const show = (await searchParams).show === "ignored" ? "ignored" : "pending";
  const prisma = await db();
  const [games, last, pendingCount, ignoredCount] = await Promise.all([
    getInbox(show),
    prisma.setting.findUnique({ where: { key: "steam-last-sync" } }),
    prisma.steamGame.count({ where: { status: "pending" } }),
    prisma.steamGame.count({ where: { status: "ignored" } }),
  ]);
  const configured = steamConfigured();
  const suggested = show === "pending" ? games.filter((g) => g.suggestion).length : 0;

  return (
    <div className="max-w-5xl">
      <PageTitle
        title="Steam inbox"
        description={
          configured
            ? `New games from your Steam library wait here until you match or add them.${last ? ` Last synced ${relativeDay(new Date(last.value)).toLowerCase()}.` : ""}`
            : "Connect your Steam library in Settings → Online sources."
        }
        actions={configured ? <SyncNowButton /> : undefined}
      />
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <nav className="flex gap-1 rounded-full border border-line bg-surface p-0.5">
          {(
            [
              ["pending", `To review (${pendingCount})`],
              ["ignored", `Ignored (${ignoredCount})`],
            ] as const
          ).map(([key, label]) => (
            <Link key={key} href={key === "pending" ? "/inbox" : "/inbox?show=ignored"} className={cn("rounded-full px-3 py-1 text-sm font-medium", show === key ? "bg-accent-soft text-accent" : "text-fg-2 hover:text-fg")}>
              {label}
            </Link>
          ))}
        </nav>
        {show === "pending" && <BulkActions suggested={suggested} unsuggested={games.length - suggested} />}
      </div>
      {games.length === 0 ? (
        <EmptyState icon={Inbox} title={show === "pending" ? "All caught up" : "Nothing ignored"}>
          {show === "pending" ? "Every game from Steam is matched or ignored." : "Games you ignore appear here."}
        </EmptyState>
      ) : (
        <Card bodyClassName="p-0">
          <ul className="divide-y divide-line">
            {games.map((g) => (
              <InboxRow key={g.appId} game={g} />
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
