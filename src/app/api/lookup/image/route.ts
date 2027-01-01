import { NextRequest, NextResponse } from "next/server";
import { requireEditor } from "@/lib/auth";
import { fetchImage } from "@/lib/lookup/http";
import { getProvider } from "@/lib/lookup/providers";

/**
 * Thumbnails in lookup results, fetched by the machine running Shelfwise so your
 * browser never contacts the lookup service. Only that provider's image hosts.
 */
export async function GET(req: NextRequest) {
  const denied = await requireEditor();
  if (denied) return denied;
  const provider = getProvider(req.nextUrl.searchParams.get("provider") ?? "");
  const url = req.nextUrl.searchParams.get("url") ?? "";
  if (!provider) return new NextResponse("Not found", { status: 404 });
  const img = await fetchImage(url, provider.imageHosts, 3 * 1024 * 1024);
  if (!img) return new NextResponse("Not found", { status: 404 });
  return new NextResponse(new Uint8Array(img.data), {
    headers: { "Content-Type": img.type, "Cache-Control": "private, max-age=86400" },
  });
}
