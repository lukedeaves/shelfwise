import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireEditor } from "@/lib/auth";
import { bad, date, handle, int, notFound, oneOf, readBody, str } from "@/lib/api";
import { PLACES } from "@/lib/kinds";

/**
 * Log a session: { workId, copyId?, place?, date?, minutes?, note?, completed? }.
 * "place" says where, when it wasn't one of your copies (cinema, streaming…).
 * "completed" also marks the work as finished.
 */
export const POST = handle(async (req: NextRequest) => {
  const denied = await requireEditor();
  if (denied) return denied;
  const prisma = await db();
  const body = await readBody(req);
  const workId = str(body.workId, 50);
  if (!workId) return bad("Choose an item");
  const work = await prisma.work.findUnique({ where: { id: workId }, include: { category: true } });
  if (!work) return notFound();
  const copyId = str(body.copyId, 50);
  if (copyId) {
    const copy = await prisma.copy.findUnique({ where: { id: copyId }, include: { edition: true } });
    if (!copy || copy.edition.workId !== workId) return bad("That copy belongs to something else");
  }
  const completed = body.completed === true;
  const activity = await prisma.activity.create({
    data: {
      workId,
      copyId,
      date: date(body.date) ?? new Date(),
      minutes: int(body.minutes, { min: 0, max: 100000 }),
      note: str(body.note, 4000),
      completed,
      place: copyId ? null : oneOf(body.place, PLACES.map((p) => p.value)),
    },
  });
  if (work.category.hasStatus) {
    if (completed) await prisma.work.update({ where: { id: workId }, data: { status: "finished" } });
    else if (!work.status || work.status === "backlog") await prisma.work.update({ where: { id: workId }, data: { status: "playing" } });
  }
  return NextResponse.json(activity, { status: 201 });
});
