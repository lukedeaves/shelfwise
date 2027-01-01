import { NextRequest, NextResponse } from "next/server";
import { requireEditor } from "@/lib/auth";
import { getProvider } from "@/lib/lookup/providers";
import { LookupError } from "@/lib/lookup/types";

/** ?provider=tmdb&q=alien. Signed-in devices only, so visitors can't use up your lookup allowance. */
export async function GET(req: NextRequest) {
  const denied = await requireEditor();
  if (denied) return denied;
  const provider = getProvider(req.nextUrl.searchParams.get("provider") ?? "");
  const q = (req.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 200);
  if (!provider || !provider.enabled()) return NextResponse.json({ error: "That lookup isn't switched on" }, { status: 400 });
  if (!q) return NextResponse.json({ results: [] });
  try {
    return NextResponse.json({ results: await provider.search(q) });
  } catch (err) {
    const message = err instanceof LookupError ? err.message : "The lookup failed";
    return NextResponse.json({ error: message === "Not found" ? "Nothing found" : message }, { status: 502 });
  }
}
