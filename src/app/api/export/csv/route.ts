import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireEditor } from "@/lib/auth";
import { getCategory } from "@/lib/categories";
import { csvColumns, csvValue, toCsv } from "@/lib/csv";
import { parseAttributes } from "@/lib/fields";
import { CONDITIONS, statusLabel } from "@/lib/kinds";
import { toDateInput } from "@/lib/utils";

export const dynamic = "force-dynamic";

/**
 * A category as a spreadsheet: ?category=<id>. One row per copy (or per item if
 * it has none). ?template=1 gives just the headings and an example row, for importing.
 */
export async function GET(req: NextRequest) {
  const denied = await requireEditor();
  if (denied) return denied;
  const cat = await getCategory(req.nextUrl.searchParams.get("category") ?? "");
  if (!cat) return NextResponse.json({ error: "Choose a category" }, { status: 400 });
  const currency = process.env.SHELFWISE_CURRENCY?.trim().toUpperCase() || "GBP";
  const cols = csvColumns(cat);
  const template = req.nextUrl.searchParams.get("template") === "1";
  const rows: unknown[][] = [cols.headers];

  if (template) {
    rows.push(
      cols.headers.map((h) =>
        (({ Title: "Example title", Year: "2004", Owned: "yes", Progress: cat.hasStatus ? "Finished" : "", Rating: "4", Favourite: "no", "Got it on": "2024-03-31", Paid: "12.99" }) as Record<string, string>)[h] ?? "",
      ),
    );
  } else {
    const prisma = await db();
    const works = await prisma.work.findMany({
      where: { categoryId: cat.id },
      include: {
        // Editions are sorted below, not here: a nested orderBy stops Prisma splitting the
        // query into chunks, which fails past SQLite's 999-parameter limit.
        editions: { include: { copies: { include: { storefront: true, platform: true, format: true, location: true } } } },
        wishlist: { where: { fulfilledAt: null } },
      },
      orderBy: { sortTitle: "asc" },
    });
    for (const w of works) {
      const wa = parseAttributes(w.attributes);
      const base = [w.title, w.year ?? "", w.description ?? "", ...(cat.hasStatus ? [w.status ? statusLabel(w.status) : ""] : []), w.rating ?? "", w.favourite ? "yes" : "", w.notes ?? "", ...cols.work.map((f) => csvValue(f, wa[f.key], currency))];
      type Line = { e: (typeof w.editions)[number]; c: (typeof w.editions)[number]["copies"][number] | null };
      const editions = [...w.editions].sort((a, b) => Number(b.isDefault) - Number(a.isDefault) || a.createdAt.getTime() - b.createdAt.getTime());
      const lines: Line[] = editions.flatMap((e): Line[] => (e.copies.length ? e.copies.map((c) => ({ e, c })) : [{ e, c: null }]));
      const shown = lines.filter((l) => l.c || !l.e.isDefault || lines.length === 1);
      for (const { e, c } of shown) {
        const ea = parseAttributes(e.attributes);
        const ca = c ? parseAttributes(c.attributes) : {};
        rows.push([
          ...base,
          ...(cat.hasEditions ? [e.isDefault ? "" : e.name, e.releaseDate ?? "", e.barcode ?? "", e.isbn ?? "", e.catalogueNumber ?? ""] : [e.barcode ?? ""]),
          ...cols.edition.map((f) => csvValue(f, ea[f.key], currency)),
          c ? (c.state === "owned" ? "yes" : c.state) : w.wishlist.length ? "want" : "no",
          c?.storefront?.name ?? "",
          c?.platform?.name ?? "",
          c?.format?.name ?? "",
          c?.location?.name ?? "",
          c?.condition ? (CONDITIONS.find((x) => x.value === c.condition)?.label ?? "") : "",
          c?.acquiredOn ? toDateInput(c.acquiredOn) : "",
          c?.price !== null && c?.price !== undefined ? (c.price / 100).toFixed(2) : "",
          c?.source ?? "",
          c?.notes ?? "",
          ...cols.copy.map((f) => csvValue(f, ca[f.key], currency)),
        ]);
      }
    }
  }

  return new NextResponse(toCsv(rows), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${cat.slug}${template ? "-template" : ""}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
