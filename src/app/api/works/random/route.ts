import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getWorkRefs } from "@/lib/collection";

/** Something you own but haven't started: ?cat=<category slug> to narrow it, ?not=<id> to skip one. */
export async function GET(req: NextRequest) {
  const prisma = await db();
  const slug = req.nextUrl.searchParams.get("cat") || undefined;
  const not = req.nextUrl.searchParams.get("not") || undefined;
  const rows = await prisma.work.findMany({
    where: {
      status: "backlog",
      category: { archived: false, ...(slug ? { slug } : {}) },
      editions: { some: { copies: { some: { state: "owned" } } } },
      ...(not ? { id: { not } } : {}),
    },
    select: { id: true },
  });
  if (rows.length === 0) return NextResponse.json({ work: null });
  const pick = rows[Math.floor(Math.random() * rows.length)];
  const [work] = await getWorkRefs([pick.id]);
  return NextResponse.json({ work, of: rows.length + (not ? 1 : 0) });
}
