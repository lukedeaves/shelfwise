"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Download, FileSpreadsheet, FileUp, Loader2 } from "lucide-react";
import { useApp } from "@/components/app-context";
import { Button, Card, ErrorText, FormField, Select, buttonClass } from "@/components/ui";

export function ExportCard() {
  const { categories } = useApp();
  const [cat, setCat] = useState(categories[0]?.id ?? "");
  return (
    <Card title="Export" subtitle="Everything is yours to take away.">
      <div className="space-y-5">
        <div>
          <a href="/api/export/full" className={buttonClass("primary")} download>
            <Download /> Download full backup (.zip)
          </a>
          <p className="mt-2 text-xs text-fg-3">The database, one readable JSON file per item, your categories and series, and every photo. Restoring from it is covered in the README.</p>
        </div>
        <div className="border-t border-line pt-4">
          <FormField label="A category as a spreadsheet" htmlFor="exp-cat">
            <div className="flex flex-wrap gap-2">
              <Select id="exp-cat" value={cat} onChange={(e) => setCat(e.target.value)} className="w-auto min-w-[12rem]">
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
              <a href={`/api/export/csv?category=${cat}`} className={buttonClass("secondary")} download>
                <FileSpreadsheet /> Export CSV
              </a>
            </div>
          </FormField>
        </div>
      </div>
    </Card>
  );
}

type ImportResult = {
  dryRun: boolean;
  summary?: { items: number; existing: number; copies: number; wishes: number; rows: number };
  queued?: number;
  duplicates?: number;
  errors: { row: number; message: string }[];
  ignoredColumns: string[];
};

export function ImportCard() {
  const router = useRouter();
  const { categories } = useApp();
  const [cat, setCat] = useState(categories[0]?.id ?? "");
  const [csv, setCsv] = useState<string | null>(null);
  const [fileName, setFileName] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function send(dryRun: boolean) {
    if (!csv) return;
    setBusy(true);
    setError(null);
    const res = await fetch("/api/import", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ categoryId: cat, csv, fileName, dryRun }) });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok && !data.summary) return setError(data.error ?? "The import failed");
    if (!dryRun && res.ok) return router.push("/inbox?from=import");
    setResult(data);
    if (!dryRun && res.ok) {
      setCsv(null);
      setFileName("");
      router.refresh();
    }
  }

  return (
    <Card title="Import from a spreadsheet" subtitle="Save it as CSV first. Columns are matched by their headings, in any order. Everything goes to the Inbox first, so you can check each title before it joins the collection.">
      <div className="space-y-4">
        <div className="flex flex-wrap items-end gap-2">
          <FormField label="Into" htmlFor="imp-cat">
            <Select id="imp-cat" value={cat} onChange={(e) => { setCat(e.target.value); setResult(null); }} className="w-auto min-w-[12rem]">
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </FormField>
          <a href={`/api/export/csv?category=${cat}&template=1`} className={buttonClass("ghost")} download>
            <FileSpreadsheet /> Get the template
          </a>
        </div>
        <label className="flex cursor-pointer items-center gap-3 rounded-xl border-2 border-dashed border-line-strong p-4 hover:border-accent">
          <FileUp className="h-5 w-5 text-fg-3" />
          <span className="text-sm">{fileName || "Choose a .csv file"}</span>
          <input
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              setResult(null);
              if (!f) return;
              setFileName(f.name);
              setCsv(await f.text());
            }}
          />
        </label>
        <div className="flex flex-wrap gap-2">
          <Button disabled={!csv || busy} onClick={() => send(true)}>
            {busy ? <Loader2 className="animate-spin" /> : null} Check it first
          </Button>
          <Button variant="primary" disabled={!csv || busy || (result?.dryRun === true && result.errors.length > 0)} onClick={() => send(false)}>
            Send to the Inbox
          </Button>
        </div>
        <ErrorText>{error}</ErrorText>
        {result?.summary && (
          <div className="rounded-xl bg-surface-2 p-3 text-sm">
            <p className="font-medium">
              {result.summary.rows} row{result.summary.rows === 1 ? "" : "s"}: {result.summary.items + result.summary.existing} title{result.summary.items + result.summary.existing === 1 ? "" : "s"}
              {result.summary.existing ? ` (${result.summary.existing} already in your collection)` : ""}, {result.summary.copies} cop{result.summary.copies === 1 ? "y" : "ies"}, {result.summary.wishes} wish
              {result.summary.wishes === 1 ? "" : "es"}.
            </p>
            {result.ignoredColumns.length > 0 && <p className="mt-1 text-xs text-fg-3">Ignored columns: {result.ignoredColumns.join(", ")}</p>}
            {result.errors.length > 0 && (
              <ul className="mt-2 max-h-48 space-y-0.5 overflow-y-auto text-xs text-bad">
                {result.errors.map((e, i) => (
                  <li key={i}>
                    Row {e.row}: {e.message}
                  </li>
                ))}
              </ul>
            )}
            {result.dryRun && result.errors.length > 0 && <p className="mt-2 text-xs text-fg-2">Fix these rows and choose the file again. Nothing has been imported.</p>}
          </div>
        )}
      </div>
    </Card>
  );
}
