import { NextResponse } from "next/server";
import { getLists } from "@/lib/categories";

/** Platforms, storefronts, formats and locations. */
export async function GET() {
  return NextResponse.json(await getLists());
}
