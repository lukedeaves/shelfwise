import Link from "next/link";
import { redirect } from "next/navigation";
import { Inbox } from "lucide-react";
import { isEditor } from "@/lib/auth";
import { db } from "@/lib/db";
import { getInbox, type InboxEntry } from "@/lib/inbox";
import { steamConfigured } from "@/lib/steam";
import { EmptyState, PageTitle } from "@/components/ui";
import { BulkActions, InboxBrowser, SyncNowButton } from "@/components/inbox/inbox-client";
import { relativeDay, cn } from "@/lib/utils";

export const metadata = { title: "Inbox" };


type Query = { show: "pending" | "ignored"; from: "steam" | "import" | null; has: "yes" | "no" | null };

function href(q: Query, change: Partial<Query>) {
  const n = { ...q, ...change };
  const p = new URLSearchParams();
  if (n.show === "ignored") p.set("show", "ignored");
  if (n.from) p.set("from", n.from);
  if (n.has) p.set("has", n.has);
  const s = p.toString();
  return s ? `/inbox?${s}` : "/inbox";
}

function Chip({ to, active, children }: { to: string; active: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={to}
      aria-current={active ? "page" : undefined}
      className={cn(
        "inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-sm font-medium transition-colors",
        active ? "border-fg bg-fg text-page" : "border-line bg-surface text-fg-2 hover:border-line-strong hover:text-fg",
      )}
    >
      {children}
    </Link>
  );
}

const count = (n: number) => <span className="tabular text-xs opacity-70">{n.toLocaleString("en-GB")}</span>;

export default async function InboxPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  if (!(await isEditor())) redirect("/login?next=/inbox");
  const sp = await searchParams;
  const q: Query = {
    show: sp.show === "ignored" ? "ignored" : "pending",
    from: sp.from === "steam" || sp.from === "import" ? sp.from : null,
    has: sp.has === "yes" || sp.has === "no" ? sp.has : null,
  };
  const prisma = await db();
  const [entries, last, pendingCount, ignoredCount] = await Promise.all([
    getInbox(q.show),
    prisma.setting.findUnique({ where: { key: "steam-last-sync" } }),
    prisma.steamGame.count({ where: { status: "pending" } }).then(async (n) => n + (await prisma.inboxItem.count({ where: { status: "pending" } }))),
    prisma.steamGame.count({ where: { status: "ignored" } }).then(async (n) => n + (await prisma.inboxItem.count({ where: { status: "ignored" } }))),
  ]);
  const configured = steamConfigured();

  const bySource = entries.filter((e) => !q.from || e.from === q.from);
  const suggested = bySource.filter((e) => e.suggestion);
  const unsuggested = bySource.filter((e) => !e.suggestion);
  const steamCount = entries.filter((e) => e.from === "steam").length;
  const importCount = entries.length - steamCount;
  const pending = q.show === "pending";

  // Suggestions first, so the quick ones are together at the top
  const sections: { key: string; title: string; hint: string; items: InboxEntry[] }[] = pending
    ? [
        ...(q.has !== "no" ? [{ key: "yes", title: "Suggested matches", hint: "These look like things already in your collection. Check the match, then choose “That's it”.", items: suggested }] : []),
        ...(q.has !== "yes" ? [{ key: "no", title: "No suggestion", hint: "Nothing in your collection looks like these. Add them as new, match them yourself or ignore them.", items: unsuggested }] : []),
      ].filter((s) => s.items.length > 0)
    : [{ key: "ignored", title: "Ignored", hint: "", items: bySource }].filter((s) => s.items.length > 0);

  return (
    <div className="max-w-5xl">
      <PageTitle
        title="Inbox"
        description={`Things waiting to be checked before they join your collection: new games from Steam, and titles from imported spreadsheets.${
          configured && last ? ` Steam last synced ${relativeDay(new Date(last.value)).toLowerCase()}.` : ""
        }`}
        actions={configured ? <SyncNowButton /> : undefined}
      />

      <div className="mb-3 flex flex-wrap gap-2">
        <Chip to={href(q, { show: "pending" })} active={pending}>
          To review {count(pendingCount)}
        </Chip>
        <Chip to={href(q, { show: "ignored", has: null })} active={!pending}>
          Ignored {count(ignoredCount)}
        </Chip>
      </div>

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {steamCount > 0 && importCount > 0 && (
            <>
              <Chip to={href(q, { from: null })} active={!q.from}>
                All sources
              </Chip>
              <Chip to={href(q, { from: "steam" })} active={q.from === "steam"}>
                Steam {count(steamCount)}
              </Chip>
              <Chip to={href(q, { from: "import" })} active={q.from === "import"}>
                Imports {count(importCount)}
              </Chip>
              {pending && <span className="mx-1 hidden h-6 w-px bg-line sm:block" />}
            </>
          )}
          {pending && (
            <>
              <Chip to={href(q, { has: null })} active={!q.has}>
                Any
              </Chip>
              <Chip to={href(q, { has: "yes" })} active={q.has === "yes"}>
                Has a suggestion {count(suggested.length)}
              </Chip>
              <Chip to={href(q, { has: "no" })} active={q.has === "no"}>
                No suggestion {count(unsuggested.length)}
              </Chip>
            </>
          )}
        </div>
        {pending && <BulkActions suggested={q.has === "no" ? 0 : suggested.length} unsuggested={q.has === "yes" ? 0 : unsuggested.length} from={q.from} />}
      </div>

      {sections.length === 0 ? (
        <EmptyState icon={Inbox} title={pending ? "All caught up" : "Nothing ignored"}>
          {pending ? "Everything from Steam and your imports has been matched, added or ignored." : "Things you ignore appear here."}
        </EmptyState>
      ) : (
        <InboxBrowser sections={sections} pending={pending} from={q.from} />
      )}
    </div>
  );
}
