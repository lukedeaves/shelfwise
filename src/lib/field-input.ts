import { InputError, str } from "@/lib/api";
import { newOptionId, type FieldOption } from "@/lib/fields";

/**
 * Pick-list options from a request: [{ id?, label }]. Existing ids are kept
 * (so renaming keeps stored values); new options get a fresh id.
 */
export function optionsInput(v: unknown, existing: FieldOption[] = []): FieldOption[] {
  if (!Array.isArray(v)) throw new InputError("Options must be a list");
  const known = new Set(existing.map((o) => o.id));
  const out: FieldOption[] = [];
  for (const raw of v.slice(0, 200)) {
    const o = (typeof raw === "string" ? { label: raw } : raw) as { id?: unknown; label?: unknown };
    const label = str(o?.label, 100);
    if (!label) continue;
    const id = typeof o.id === "string" && known.has(o.id) ? o.id : newOptionId(label);
    if (out.some((x) => x.label.toLowerCase() === label.toLowerCase())) throw new InputError(`"${label}" is listed twice`);
    out.push({ id, label });
  }
  return out;
}
