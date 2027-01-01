import Link from "next/link";
import { redirect } from "next/navigation";
import { Inbox } from "lucide-react";
import { isEditor } from "@/lib/auth";
import { db } from "@/lib/db";
import { getInbox, type InboxEntry } from "@/lib/inbox";
import { steamConfigured } from "@/lib/steam";
import { Card, EmptyState, PageTitle } from "@/components/ui";
import { BulkActions, InboxRow, SyncNowButton } from "@/components/inbox/inbox-client";
import { relativeDay, cn } from "@/lib/utils";

export const metadata = { title: "Inbox" };

const PAGE = 100;

type Query = { show: "pending" | "ignored"; from: "steam" | "import" | null; has: "yes" | "no" | null; all: boolean };

function href(q: Query, change: Partial<Query>) {
  const n = { ...q, ...change };
  const p = new URLSearchParams();
  if (n.show === "ignored") p.set("show", "ignored");
  if (n.from) p.set("from", n.from);
  if (n.has) p.set("has", n.has);
  if (n.all) p.set("all", "1");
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
    all: sp.all === "1",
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
        <Chip to={href(q, { show: "pending", all: false })} active={pending}>
          To review {count(pendingCount)}
        </Chip>
        <Chip to={href(q, { show: "ignored", has: null, all: false })} active={!pending}>
          Ignored {count(ignoredCount)}
        </Chip>
      </div>

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {steamCount > 0 && importCount > 0 && (
            <>
              <Chip to={href(q, { from: null, all: false })} active={!q.from}>
                All sources
              </Chip>
              <Chip to={href(q, { from: "steam", all: false })} active={q.from === "steam"}>
                Steam {count(steamCount)}
              </Chip>
              <Chip to={href(q, { from: "import", all: false })} active={q.from === "import"}>
                Imports {count(importCount)}
              </Chip>
              {pending && <span className="mx-1 hidden h-6 w-px bg-line sm:block" />}
            </>
          )}
          {pending && (
            <>
              <Chip to={href(q, { has: null, all: false })} active={!q.has}>
                Any
              </Chip>
              <Chip to={href(q, { has: "yes", all: false })} active={q.has === "yes"}>
                Has a suggestion {count(suggested.length)}
              </Chip>
              <Chip to={href(q, { has: "no", all: false })} active={q.has === "no"}>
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
        <div className="space-y-8">
          {sections.map((s) => {
            const shown = q.all ? s.items : s.items.slice(0, PAGE);
            return (
              <section key={s.key}>
                {pending && (
                  <div className="mb-2">
                    <h2 className="font-display text-xl font-semibold">
                      {s.title} <span className="tabular text-base font-normal text-fg-3">{s.items.length.toLocaleString("en-GB")}</span>
                    </h2>
                    <p className="text-sm text-fg-2">{s.hint}</p>
                  </div>
                )}
                <Card bodyClassName="p-0">
                  <ul className="divide-y divide-line">
                    {shown.map((e) => (
                      <InboxRow key={e.key} entry={e} />
                    ))}
                  </ul>
                </Card>
                {shown.length < s.items.length && (
                  <Link href={href(q, { all: true })} className="mt-2 inline-block text-sm font-medium text-accent hover:underline">
                    Show all {s.items.length.toLocaleString("en-GB")}
                  </Link>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
