"use client";
import { useState } from "react";
import { X } from "lucide-react";
import { Input, Select, Textarea, FormField } from "@/components/ui";
import { useApp } from "@/components/app-context";
import { formatMoney, parseMoneyInput, type Attributes, type FieldDef } from "@/lib/fields";
import { cn } from "@/lib/utils";

/** The right input for a field definition. Values are in stored form (money in pence, dates YYYY-MM-DD). */
export function FieldInput({ def, value, onChange, id }: { def: FieldDef; value: unknown; onChange: (v: unknown) => void; id: string }) {
  const { currency } = useApp();
  switch (def.type) {
    case "longtext":
      return <Textarea id={id} value={(value as string) ?? ""} onChange={(e) => onChange(e.target.value)} rows={def.key === "b_tracks" ? 8 : 3} />;
    case "number":
      return <Input id={id} type="number" inputMode="decimal" step="any" value={value === undefined || value === null ? "" : String(value)} onChange={(e) => onChange(e.target.value === "" ? null : e.target.value)} />;
    case "date":
      return <Input id={id} type="date" value={(value as string) ?? ""} onChange={(e) => onChange(e.target.value || null)} />;
    case "money":
      return <MoneyInput id={id} value={value as number | null} onChange={onChange} currency={currency} />;
    case "boolean":
      return (
        <Select id={id} value={value === true ? "yes" : value === false ? "no" : ""} onChange={(e) => onChange(e.target.value === "" ? null : e.target.value === "yes")}>
          <option value="">—</option>
          <option value="yes">Yes</option>
          <option value="no">No</option>
        </Select>
      );
    case "select":
      return (
        <Select id={id} value={(value as string) ?? ""} onChange={(e) => onChange(e.target.value || null)}>
          <option value="">—</option>
          {def.options.map((o) => (
            <option key={o.id} value={o.id}>
              {o.label}
            </option>
          ))}
        </Select>
      );
    case "multiselect": {
      const selected = Array.isArray(value) ? (value as string[]) : [];
      return (
        <div id={id} className="flex flex-wrap gap-1.5">
          {def.options.map((o) => {
            const on = selected.includes(o.id);
            return (
              <button
                key={o.id}
                type="button"
                aria-pressed={on}
                onClick={() => onChange(on ? selected.filter((x) => x !== o.id) : [...selected, o.id])}
                className={cn(
                  "h-7 rounded-full border px-2.5 text-xs font-medium",
                  on ? "border-accent bg-accent-soft text-accent" : "border-line-strong bg-surface text-fg-2 hover:text-fg",
                )}
              >
                {o.label}
              </button>
            );
          })}
        </div>
      );
    }
    case "tags":
      return <TagInput id={id} value={Array.isArray(value) ? (value as string[]) : []} onChange={onChange} />;
    default:
      return <Input id={id} value={(value as string) ?? ""} onChange={(e) => onChange(e.target.value)} />;
  }
}

export function MoneyInput({ id, value, onChange, currency, placeholder }: { id?: string; value: number | null | undefined; onChange: (v: number | null) => void; currency: string; placeholder?: string }) {
  const [text, setText] = useState(value === null || value === undefined ? "" : (value / 100).toFixed(2));
  const [bad, setBad] = useState(false);
  const symbol = formatMoney(0, currency).replace(/[\d.,\s]/g, "") || currency;
  return (
    <div className="relative">
      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-fg-3">{symbol}</span>
      <Input
        id={id}
        inputMode="decimal"
        value={text}
        placeholder={placeholder ?? "0.00"}
        className={cn("pl-7", bad && "border-bad")}
        onChange={(e) => {
          setText(e.target.value);
          const minor = parseMoneyInput(e.target.value);
          setBad(Number.isNaN(minor));
          if (!Number.isNaN(minor)) onChange(minor);
        }}
      />
    </div>
  );
}

export function TagInput({ id, value, onChange, placeholder }: { id?: string; value: string[]; onChange: (v: string[]) => void; placeholder?: string }) {
  const [text, setText] = useState("");
  const add = (raw: string) => {
    const parts = raw.split(",").map((t) => t.trim()).filter(Boolean);
    if (parts.length) onChange(Array.from(new Set([...value, ...parts])));
    setText("");
  };
  return (
    <div className="flex min-h-9 flex-wrap items-center gap-1.5 rounded-lg border border-line-strong bg-surface px-2 py-1 focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/25">
      {value.map((t) => (
        <span key={t} className="inline-flex items-center gap-1 rounded-full bg-surface-2 py-0.5 pl-2 pr-1 text-xs text-fg-2">
          {t}
          <button type="button" aria-label={`Remove ${t}`} onClick={() => onChange(value.filter((x) => x !== t))} className="rounded-full p-0.5 hover:bg-surface-3">
            <X className="h-3 w-3" />
          </button>
        </span>
      ))}
      <input
        id={id}
        value={text}
        placeholder={value.length ? "" : (placeholder ?? "Type and press Enter")}
        onChange={(e) => (e.target.value.endsWith(",") ? add(e.target.value) : setText(e.target.value))}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            add(text);
          } else if (e.key === "Backspace" && !text && value.length) {
            onChange(value.slice(0, -1));
          }
        }}
        onBlur={() => text.trim() && add(text)}
        className="h-7 min-w-[8rem] flex-1 bg-transparent text-sm outline-none placeholder:text-fg-3"
      />
    </div>
  );
}

/** A grid of inputs for a set of fields. */
export function FieldGrid({ fields, values, onChange, idPrefix }: { fields: FieldDef[]; values: Attributes; onChange: (key: string, v: unknown) => void; idPrefix: string }) {
  if (fields.length === 0) return null;
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {fields.map((def) => (
        <FormField
          key={def.key}
          label={
            <>
              {def.label}
              {def.required && <span className="text-accent"> *</span>}
            </>
          }
          htmlFor={`${idPrefix}-${def.key}`}
          className={def.type === "longtext" || def.type === "multiselect" || def.type === "tags" ? "sm:col-span-2" : undefined}
        >
          <FieldInput id={`${idPrefix}-${def.key}`} def={def} value={values[def.key]} onChange={(v) => onChange(def.key, v)} />
        </FormField>
      ))}
    </div>
  );
}
