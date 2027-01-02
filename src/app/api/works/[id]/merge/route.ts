import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireEditor } from "@/lib/auth";
import { bad, handle, readBody, str } from "@/lib/api";
import { mergeWorks } from "@/lib/mutations";
import { editionNameFor } from "@/lib/steam";

type Ctx = { params: Promise<{ id: string }> };

/** Merge this item into another: { into }. This one is deleted; returns the other's { id, slug }. */
export const POST = handle(async (req: NextRequest, { params }: Ctx) => {
  const denied = await requireEditor();
  if (denied) return denied;
  const { id } = await params;
  const into = str((await readBody(req)).into, 50);
  if (!into) return bad("Choose the item to merge into");
  return NextResponse.json(await mergeWorks(await db(), id, into, editionNameFor));
});
