import { NextRequest, NextResponse } from "next/server";
import { requireEditor } from "@/lib/auth";
import { readBody } from "@/lib/api";
import { getProvider } from "@/lib/lookup/providers";
import { LookupError } from "@/lib/lookup/types";
import { downloadCover } from "@/lib/uploads";

/** { provider, id } → details to fill the form, with the cover saved into the data folder. */
export async function POST(req: NextRequest) {
  const denied = await requireEditor();
  if (denied) return denied;
  const body = await readBody(req);
  const provider = getProvider(String(body.provider ?? ""));
  const id = String(body.id ?? "").slice(0, 200);
  if (!provider || !provider.enabled()) return NextResponse.json({ error: "That lookup isn't switched on" }, { status: 400 });
  try {
    const detail = await provider.details(id);
    const urls = [detail.coverUrl, ...(detail.coverFallbacks ?? [])].filter((u): u is string => Boolean(u));
    const cover = body.withCover === false || urls.length === 0 ? null : await downloadCover(urls, provider.imageHosts);
    return NextResponse.json({ ...detail, coverUrl: undefined, coverFallbacks: undefined, cover });
  } catch (err) {
    const message = err instanceof LookupError ? err.message : "The lookup failed";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
