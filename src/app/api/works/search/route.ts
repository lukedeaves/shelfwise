import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getWorkRefs } from "@/lib/collection";

/** Find works by title, for pickers: ?q=rome&exclude=<id> */
export async function GET(req: NextRequest) {
  const prisma = await db();
  const q = (req.nextUrl.searchParams.get("q") ?? "").trim().toLowerCase();
  const exclude = req.nextUrl.searchParams.get("exclude") ?? "";
  if (!q) return NextResponse.json({ results: [] });
  const rows = await prisma.work.findMany({
    where: { id: { not: exclude }, OR: [{ sortTitle: { contains: q } }, { title: { contains: q } }] },
    select: { id: true },
    orderBy: { sortTitle: "asc" },
    take: 15,
  });
  return NextResponse.json({ results: await getWorkRefs(rows.map((r) => r.id)) });
}
