import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireEditor } from "@/lib/auth";
import { bad, date, handle, notFound, readBody, str } from "@/lib/api";

/** Lend a copy: { copyId, borrower, lentOn?, dueOn?, note? } */
export const POST = handle(async (req: NextRequest) => {
  const denied = await requireEditor();
  if (denied) return denied;
  const prisma = await db();
  const body = await readBody(req);
  const copyId = str(body.copyId, 50);
  const borrower = str(body.borrower, 200);
  if (!copyId || !borrower) return bad("Say who you lent it to");
  if (!(await prisma.copy.findUnique({ where: { id: copyId } }))) return notFound();
  const open = await prisma.loan.findFirst({ where: { copyId, returnedOn: null } });
  if (open) return bad(`It's already on loan to ${open.borrower}`, 409);
  const loan = await prisma.loan.create({
    data: { copyId, borrower, lentOn: date(body.lentOn) ?? new Date(), dueOn: date(body.dueOn), note: str(body.note, 2000) },
  });
  return NextResponse.json(loan, { status: 201 });
});
