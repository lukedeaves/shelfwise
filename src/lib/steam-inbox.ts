import { db } from "@/lib/db";
import { suggestMatch, type Suggestion } from "@/lib/steam";

export interface InboxGame {
  appId: number;
  name: string;
  minutes: number;
  lastPlayedAt: string | null;
  status: string;
  missing: boolean;
  suggestion: Suggestion | null;
}

export async function getInbox(status: "pending" | "ignored" = "pending"): Promise<InboxGame[]> {
  const prisma = await db();
  const [games, works] = await Promise.all([
    prisma.steamGame.findMany({ where: { status }, orderBy: [{ minutes: "desc" }, { name: "asc" }] }),
    prisma.work.findMany({
      where: { category: { key: "video-game" } },
      select: { id: true, title: true, slug: true, editions: { select: { id: true, name: true, isDefault: true } } },
    }),
  ]);
  return games.map((g) => ({
    appId: g.appId,
    name: g.name,
    minutes: g.minutes,
    lastPlayedAt: g.lastPlayedAt?.toISOString() ?? null,
    status: g.status,
    missing: g.missing,
    suggestion: suggestMatch(g.name, works),
  }));
}
