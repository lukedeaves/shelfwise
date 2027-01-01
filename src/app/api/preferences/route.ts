import { NextRequest, NextResponse } from "next/server";
import { requireEditor } from "@/lib/auth";
import { bad, handle, readBody } from "@/lib/api";
import { getWeekStart, setWeekStart } from "@/lib/preferences";

/** App-wide preferences: { weekStartsOn: 0–6 } (0 = Sunday). */
export const GET = handle(async () => NextResponse.json({ weekStartsOn: await getWeekStart() }));

export const PATCH = handle(async (req: NextRequest) => {
  const denied = await requireEditor();
  if (denied) return denied;
  const body = await readBody(req);
  const n = Number(body.weekStartsOn);
  if (!Number.isInteger(n) || n < 0 || n > 6) return bad("Choose a day of the week");
  await setWeekStart(n as 0 | 1 | 2 | 3 | 4 | 5 | 6);
  return NextResponse.json({ weekStartsOn: n });
});
