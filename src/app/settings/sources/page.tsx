import Link from "next/link";
import { CheckCircle2, CircleDashed, Inbox } from "lucide-react";
import { PROVIDERS } from "@/lib/lookup/providers";
import { BUILTIN_KINDS } from "@/lib/kinds";
import { steamConfigured } from "@/lib/steam";
import { db } from "@/lib/db";
import { isEditor } from "@/lib/auth";
import { Card, Tag } from "@/components/ui";
import { SyncNowButton } from "@/components/inbox/inbox-client";
import { SteamDetailsFill } from "@/components/settings/steam-details-card";
import { detailsJob, pendingDetails } from "@/lib/steam-details-job";
import { ProviderTest } from "@/components/settings/provider-test";
import { relativeDay } from "@/lib/utils";

export const metadata = { title: "Online sources" };

export default async function SourcesPage() {
  const prisma = await db();
  const [editor, last, counts] = await Promise.all([
    isEditor(),
    prisma.setting.findUnique({ where: { key: "steam-last-sync" } }),
    prisma.steamGame.groupBy({ by: ["status"], _count: { _all: true } }),
  ]);
  const count = (s: string) => counts.find((c) => c.status === s)?._count._all ?? 0;
  const missing = await prisma.steamGame.count({ where: { missing: true } });
  const steam = steamConfigured();

  return (
    <div className="grid max-w-5xl gap-6 lg:grid-cols-2">
      <Card title="Look-ups when adding" subtitle="Fill in titles, details and covers from these. Lookups run from the machine running Shelfwise, and covers are saved into your data folder.">
        <ul className="space-y-3">
          {PROVIDERS.map((p) => {
            const on = p.enabled();
            return (
              <li key={p.id} className="flex items-start gap-3">
                {on ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-good" /> : <CircleDashed className="mt-0.5 h-4 w-4 shrink-0 text-fg-3" />}
                <div className="min-w-0">
                  <p className="text-sm font-medium">
                    {p.name} <span className="font-normal text-fg-3">· {p.categoryKeys.map((k) => BUILTIN_KINDS[k].name).join(", ")}</span>
                  </p>
                  <p className="text-xs text-fg-3">
                    {on ? (p.setting ? `Switched on (${p.setting} is set).` : "No key needed.") : p.id === "igdb" ? "Off. Create a free app at dev.twitch.tv/console (Category: Website Integration; your Twitch account needs two-factor sign-in switched on), add its Client ID and a new Client Secret to .env as IGDB_CLIENT_ID and IGDB_CLIENT_SECRET, then restart Shelfwise." : p.id === "tmdb" ? "Off. Get a free key at themoviedb.org → Settings → API (the “API Key” or the “API Read Access Token”), add it to .env as TMDB_API_KEY, then restart Shelfwise." : `Off. Add ${p.setting} to .env and restart the app.`}
                  </p>
                  {p.attribution && on && <p className="mt-1 text-xs text-fg-3">{p.attribution}</p>}
                  {on && editor && <ProviderTest id={p.id} />}
                </div>
              </li>
            );
          })}
        </ul>
        <p className="mt-4 text-xs text-fg-3">
          MusicBrainz asks apps to identify themselves. Shelfwise sends a generic name; set LOOKUP_CONTACT in .env if you want to add a contact.
        </p>
      </Card>

      <Card
        title="Steam library"
        subtitle="Keeps your Steam games and playtime in step. New games wait in the inbox for you to check."
        actions={steam ? <Tag tone="good">Connected</Tag> : <Tag>Not set up</Tag>}
      >
        {steam ? (
          <div className="space-y-4">
            <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
              {[
                ["Matched", count("matched")],
                ["To review", count("pending")],
                ["Ignored", count("ignored")],
                ["No longer listed", missing],
              ].map(([l, v]) => (
                <div key={l as string} className="rounded-lg bg-surface-2 px-3 py-2">
                  <dt className="text-[11px] font-semibold uppercase tracking-wider text-fg-3">{l}</dt>
                  <dd className="tabular font-display text-xl font-semibold">{v}</dd>
                </div>
              ))}
            </dl>
            <p className="text-sm text-fg-2">{last ? `Last synced ${relativeDay(new Date(last.value)).toLowerCase()} at ${new Date(last.value).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}.` : "Not synced yet."}</p>
            {editor && (
              <div className="flex flex-wrap items-center gap-3">
                <SyncNowButton />
                <Link href="/inbox" className="inline-flex items-center gap-1.5 text-sm font-medium text-accent hover:underline">
                  <Inbox className="h-4 w-4" /> Open the inbox
                </Link>
              </div>
            )}
            {editor && <SteamDetailsFill initial={{ ...detailsJob(), pending: (await pendingDetails()).size }} />}
            <p className="text-xs text-fg-3">On the Pi, a daily timer runs the same sync (see the README). Syncing never deletes anything.</p>
          </div>
        ) : (
          <ol className="list-decimal space-y-1.5 pl-5 text-sm text-fg-2">
            <li>
              Get a free Web API key at <span className="font-medium">steamcommunity.com/dev/apikey</span> (your Steam account needs at least one purchase).
            </li>
            <li>Find your 17-digit Steam ID (it starts 7656…) on your Steam account details page.</li>
            <li>
              Add <code className="rounded bg-surface-2 px-1">STEAM_API_KEY</code> and <code className="rounded bg-surface-2 px-1">STEAM_ID</code> to Shelfwise&apos;s .env and restart it.
            </li>
            <li>If the first sync finds no games, set your Steam profile&apos;s “Game details” privacy to Public.</li>
          </ol>
        )}
      </Card>
    </div>
  );
}
