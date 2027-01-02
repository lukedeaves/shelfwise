import { NextRequest, NextResponse } from "next/server";
import { requireEditor } from "@/lib/auth";
import { bad, handle, oneOf, readBody } from "@/lib/api";
import { detailsJob, pendingDetails, startDetailsJob, stopDetailsJob } from "@/lib/steam-details-job";

export const dynamic = "force-dynamic";

/** The background "fill in missing details" job: its progress, and how many items are still to look up. */
export const GET = handle(async () => {
  const denied = await requireEditor();
  if (denied) return denied;
  return NextResponse.json({ ...detailsJob(), pending: (await pendingDetails()).size });
});

/** { action: "start" | "stop" } */
export const POST = handle(async (req: NextRequest) => {
  const denied = await requireEditor();
  if (denied) return denied;
  const action = oneOf((await readBody(req)).action, ["start", "stop"] as const);
  if (!action) return bad("Choose start or stop");
  if (action === "stop") stopDetailsJob();
  else await startDetailsJob();
  return NextResponse.json({ ...detailsJob(), pending: (await pendingDetails()).size });
});
