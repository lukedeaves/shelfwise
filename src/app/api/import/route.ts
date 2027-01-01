import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireEditor } from "@/lib/auth";
import { bad, readBody } from "@/lib/api";
import { getCategory } from "@/lib/categories";
import { groupImportRows, parseImport } from "@/lib/import-rows";

export const dynamic = "force-dynamic";

/**
 * Import a spreadsheet into a category: { categoryId, csv, fileName?, dryRun? }.
 * Columns are matched by heading (any order; unknown ones are ignored). Rows with
 * the same title and year become one entry, with a copy for each row.
 *
 * Nothing goes straight into the collection: each title waits in the Inbox, with
 * a suggested match where one looks likely, to be matched, added or ignored.
 * With dryRun nothing is saved: you get the summary and any problems.
 */
export async function POST(req: NextRequest) {
  const denied = await requireEditor();
  if (denied) return denied;
  const body = await readBody(req);
  const cat = await getCategory(String(body.categoryId ?? ""));
  if (!cat) return bad("Choose a category");
  if (typeof body.csv !== "string" || body.csv.length > 20_000_000) return bad("Choose a CSV file (up to 20 MB)");
  const result = parseImport(cat, body.csv);
  if ("error" in result) return bad(result.error);
  const { rows, total, errors, unknown } = result;
  const dryRun = body.dryRun === true;
  const prisma = await db();
  const groups = groupImportRows(rows);

  if (dryRun || errors.length) {
    const summary = { items: 0, existing: 0, copies: 0, wishes: 0, rows: total };
    for (const g of groups) {
      const w = g[0].work;
      const existing = await prisma.work.findFirst({ where: { categoryId: cat.id, title: String(w.title), year: (w.year as number | null) ?? null } });
      if (existing) summary.existing++;
      else summary.items++;
      summary.copies += g.filter((r) => r.copy).length;
      summary.wishes += g.filter((r) => r.want).length;
    }
    return NextResponse.json({ dryRun: true, summary, errors, ignoredColumns: unknown }, { status: errors.length && !dryRun ? 400 : 200 });
  }

  // Importing the same file twice doesn't fill the Inbox with duplicates
  const source = typeof body.fileName === "string" && body.fileName.trim() ? body.fileName.trim().slice(0, 200) : "Import";
  // Compared without row numbers, so adding a line to the file doesn't make everything look new.
  // Entries already accepted are kept (as done) for this check.
  const content = (json: string) => {
    try {
      return JSON.stringify((JSON.parse(json) as Record<string, unknown>[]).map((r) => ({ ...r, row: undefined })));
    } catch {
      return json;
    }
  };
  const before = await prisma.inboxItem.findMany({ where: { categoryId: cat.id }, select: { title: true, year: true, rows: true } });
  const seen = new Set(before.map((w) => `${w.title}|${w.year ?? ""}|${content(w.rows)}`));
  let queued = 0;
  let duplicates = 0;
  for (const g of groups) {
    const title = String(g[0].work.title);
    const year = (g[0].work.year as number | null) ?? null;
    const json = JSON.stringify(g);
    const key = `${title}|${year ?? ""}|${content(json)}`;
    if (seen.has(key)) {
      duplicates++;
      continue;
    }
    seen.add(key);
    await prisma.inboxItem.create({ data: { categoryId: cat.id, title, year, rows: json, source } });
    queued++;
  }
  return NextResponse.json({ dryRun: false, queued, duplicates, rows: total, errors: [], ignoredColumns: unknown });
}
