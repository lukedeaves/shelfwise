"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Archive, ArchiveRestore, ArrowDown, ArrowUp, Lock, Pencil, Plus, Trash2, X } from "lucide-react";
import type { CategoryInfo } from "@/lib/types";
import type { FieldDef, FieldOption } from "@/lib/fields";
import { FIELD_TYPES } from "@/lib/fields";
import { useApi } from "@/components/use-api";
import { Modal } from "home-design";
import { Button, Card, Checkbox, ErrorText, FormField, IconButton, Input, Select, Tag } from "@/components/ui";
import { FieldGrid } from "@/components/forms/field-input";
import { CATEGORY_ICONS, CategoryIcon } from "@/lib/icons";
import { PALETTE, categoryStyle } from "@/lib/palette";
import { COVER_SHAPES } from "@/lib/kinds";
import { cn } from "@/lib/utils";

// ─── Category settings (name, icon, colour, switches) ──────────────────────

export interface CategorySettings {
  name: string;
  singular: string;
  icon: string;
  color: string;
  coverShape: string;
  hasEditions: boolean;
  hasSeries: boolean;
  hasActivity: boolean;
  hasStatus: boolean;
  inEverything: boolean;
  activityVerb: string;
}

export function CategorySettingsForm({ value, onChange, builtin }: { value: CategorySettings; onChange: (v: CategorySettings) => void; builtin: boolean }) {
  const set = <K extends keyof CategorySettings>(k: K, v: CategorySettings[K]) => onChange({ ...value, [k]: v });
  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Name (plural)" htmlFor="cat-name">
          <Input id="cat-name" value={value.name} onChange={(e) => set("name", e.target.value)} placeholder="Keyrings" />
        </FormField>
        <FormField label="One of them" htmlFor="cat-singular">
          <Input id="cat-singular" value={value.singular} onChange={(e) => set("singular", e.target.value)} placeholder="Keyring" />
        </FormField>
      </div>
      <FormField label="Icon">
        <div className="flex max-h-40 flex-wrap gap-1 overflow-y-auto rounded-lg border border-line p-2">
          {Object.keys(CATEGORY_ICONS).map((name) => (
            <button
              key={name}
              type="button"
              title={name}
              aria-label={name}
              aria-pressed={value.icon === name}
              onClick={() => set("icon", name)}
              className={cn("flex h-9 w-9 items-center justify-center rounded-lg", value.icon === name ? "bg-accent text-accent-fg" : "text-fg-2 hover:bg-surface-2")}
            >
              <CategoryIcon name={name} className="h-4 w-4" />
            </button>
          ))}
        </div>
      </FormField>
      <FormField label="Colour">
        <div className="flex flex-wrap gap-2">
          {Object.entries(PALETTE).map(([name, p]) => (
            <button
              key={name}
              type="button"
              title={p.label}
              aria-label={p.label}
              aria-pressed={value.color === name}
              onClick={() => set("color", name)}
              className={cn("h-8 w-8 rounded-full ring-offset-2 ring-offset-surface", value.color === name && "ring-2 ring-fg")}
              style={{ background: p.strong }}
            />
          ))}
        </div>
      </FormField>
      <FormField label="Cover shape" htmlFor="cat-shape">
        <Select id="cat-shape" value={value.coverShape} onChange={(e) => set("coverShape", e.target.value)}>
          {COVER_SHAPES.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </Select>
      </FormField>
      <Checkbox
        checked={value.inEverything}
        onChange={(v) => set("inEverything", v)}
        label="Show in Everything"
        description="Include these in the library's Everything view. Leave off for things like furniture or souvenirs; they keep their own tab, and searching still finds them."
      />
      {builtin ? (
        <p className="flex items-center gap-1.5 text-xs text-fg-3">
          <Lock className="h-3 w-3" /> This is a built-in category, so which parts it uses is fixed.
        </p>
      ) : (
        <div className="space-y-3 rounded-xl border border-line p-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-fg-3">Optional parts</p>
          <Checkbox checked={value.hasEditions} onChange={(v) => set("hasEditions", v)} label="Editions" description="Different releases of the same thing, like a first edition and a reprint." />
          <Checkbox checked={value.hasSeries} onChange={(v) => set("hasSeries", v)} label="Series" description="Keep them in order and spot the gaps." />
          <Checkbox checked={value.hasStatus} onChange={(v) => set("hasStatus", v)} label="Progress" description="Not started, in progress, finished…" />
          <Checkbox checked={value.hasActivity} onChange={(v) => set("hasActivity", v)} label="Activity log" description="A dated history, like a diary of when you used it." />
          {value.hasActivity && (
            <FormField label="Activity word" htmlFor="cat-verb" hint="Past tense, e.g. worn, used, visited">
              <Input id="cat-verb" value={value.activityVerb} onChange={(e) => set("activityVerb", e.target.value)} placeholder="used" />
            </FormField>
          )}
        </div>
      )}
    </div>
  );
}

export const emptySettings = (): CategorySettings => ({
  name: "",
  singular: "",
  icon: "Package",
  color: "slate",
  coverShape: "square",
  hasEditions: false,
  hasSeries: false,
  hasActivity: false,
  hasStatus: false,
  inEverything: false,
  activityVerb: "",
});

// ─── Category list with create and reorder ─────────────────────────────────

export function CategoryList({ categories, counts }: { categories: CategoryInfo[]; counts: Record<string, number> }) {
  const router = useRouter();
  const { call, busy, error } = useApi();
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState<CategorySettings>(emptySettings());
  const active = categories.filter((c) => !c.archived);
  const archived = categories.filter((c) => c.archived);

  async function move(i: number, to: number) {
    const order = active.map((c) => c.id);
    const [id] = order.splice(i, 1);
    order.splice(to, 0, id);
    await call("/api/categories/order", "PUT", { order: [...order, ...archived.map((c) => c.id)] });
  }

  return (
    <>
      <Card
        title="Your categories"
        subtitle="The order here is the order everywhere else."
        actions={
          <Button size="sm" variant="primary" onClick={() => setCreating(true)}>
            <Plus /> New category
          </Button>
        }
        bodyClassName="p-0"
      >
        <ul className="divide-y divide-line">
          {active.map((c, i) => (
            <li key={c.id} className="flex items-center gap-3 px-4 py-2.5" style={categoryStyle(c.color)}>
              <span className="cat-tag flex h-9 w-9 shrink-0 items-center justify-center rounded-lg">
                <CategoryIcon name={c.icon} className="h-4 w-4" />
              </span>
              <Link href={`/settings/categories/${c.id}`} className="min-w-0 flex-1 hover:text-accent">
                <span className="block font-medium">{c.name}</span>
                <span className="block text-xs text-fg-3">
                  {counts[c.id] ?? 0} item{counts[c.id] === 1 ? "" : "s"} · {c.fields.filter((f) => !f.archived).length} fields
                  {c.builtin && " · built in"}
                </span>
              </Link>
              <IconButton label="Move up" disabled={i === 0 || busy} onClick={() => move(i, i - 1)}>
                <ArrowUp />
              </IconButton>
              <IconButton label="Move down" disabled={i === active.length - 1 || busy} onClick={() => move(i, i + 1)}>
                <ArrowDown />
              </IconButton>
              <Link href={`/settings/categories/${c.id}`} className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-fg-3 hover:bg-surface-2 hover:text-fg" aria-label={`Edit ${c.name}`}>
                <Pencil className="h-4 w-4" />
              </Link>
            </li>
          ))}
        </ul>
      </Card>

      {archived.length > 0 && (
        <Card title="Archived" subtitle="Hidden from menus and the library. Their items are kept." className="mt-6" bodyClassName="p-0">
          <ul className="divide-y divide-line">
            {archived.map((c) => (
              <li key={c.id} className="flex items-center gap-3 px-4 py-2.5 opacity-75">
                <CategoryIcon name={c.icon} className="h-4 w-4 text-fg-3" />
                <Link href={`/settings/categories/${c.id}`} className="flex-1 font-medium hover:text-accent">
                  {c.name}
                </Link>
                <Button size="sm" onClick={() => call(`/api/categories/${c.id}`, "PATCH", { archived: false })}>
                  <ArchiveRestore /> Restore
                </Button>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Modal
        open={creating}
        onClose={() => setCreating(false)}
        title="New category"
        wide
        footer={
          <>
            <Button onClick={() => setCreating(false)}>Cancel</Button>
            <Button
              variant="primary"
              disabled={busy || !draft.name.trim()}
              onClick={async () => {
                const created = await call<{ id: string }>("/api/categories", "POST", { ...draft, singular: draft.singular.trim() || draft.name }, { refresh: false });
                if (created) {
                  setCreating(false);
                  router.push(`/settings/categories/${created.id}`);
                  router.refresh();
                }
              }}
            >
              Create and add fields
            </Button>
          </>
        }
      >
        <CategorySettingsForm value={draft} onChange={setDraft} builtin={false} />
        <div className="mt-3">
          <ErrorText>{error}</ErrorText>
        </div>
      </Modal>
    </>
  );
}

// ─── One category: settings and fields ─────────────────────────────────────

export function CategoryEditor({ category, itemCount }: { category: CategoryInfo; itemCount: number }) {
  const router = useRouter();
  const { call, busy, error } = useApi();
  const [settings, setSettings] = useState<CategorySettings>({
    name: category.name,
    singular: category.singular,
    icon: category.icon,
    color: category.color,
    coverShape: category.coverShape,
    hasEditions: category.hasEditions,
    hasSeries: category.hasSeries,
    hasActivity: category.hasActivity,
    hasStatus: category.hasStatus,
    inEverything: category.inEverything,
    activityVerb: category.verb === "used" ? "" : category.verb,
  });
  const [saved, setSaved] = useState(false);
  const [fieldModal, setFieldModal] = useState<FieldDef | "new" | null>(null);
  const [preview, setPreview] = useState<Record<string, unknown>>({});

  const builtinFields = category.fields.filter((f) => f.builtin);
  const custom = category.fields.filter((f) => !f.builtin && !f.archived);
  const archivedFields = category.fields.filter((f) => !f.builtin && f.archived);

  async function saveSettings() {
    setSaved(false);
    const ok = await call(`/api/categories/${category.id}`, "PATCH", category.builtin ? { name: settings.name, singular: settings.singular, icon: settings.icon, color: settings.color, coverShape: settings.coverShape } : settings);
    if (ok) setSaved(true);
  }

  async function moveField(i: number, to: number) {
    const order = custom.map((f) => f.id);
    const [id] = order.splice(i, 1);
    order.splice(to, 0, id);
    await call(`/api/categories/${category.id}/fields`, "PUT", { order: [...order, ...archivedFields.map((f) => f.id)] });
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
      <div className="space-y-6">
        <Card
          title="Fields"
          subtitle="Extra details to record. Renaming never loses what you've entered."
          actions={
            <Button size="sm" variant="primary" onClick={() => setFieldModal("new")}>
              <Plus /> Add field
            </Button>
          }
          bodyClassName="p-0"
        >
          <ul className="divide-y divide-line">
            {builtinFields.map((f) => (
              <li key={f.key} className="flex items-center gap-3 px-4 py-2.5">
                <Lock className="h-3.5 w-3.5 shrink-0 text-fg-3" />
                <span className="flex-1 text-sm">{f.label}</span>
                <FieldMeta field={f} />
              </li>
            ))}
            {custom.map((f, i) => (
              <li key={f.id} className="flex items-center gap-3 px-4 py-2.5">
                <span className="h-3.5 w-3.5 shrink-0" />
                <button type="button" onClick={() => setFieldModal(f)} className="flex-1 text-left text-sm font-medium hover:text-accent">
                  {f.label}
                  {f.required && <span className="text-accent"> *</span>}
                </button>
                <FieldMeta field={f} />
                <IconButton label="Move up" disabled={i === 0 || busy} onClick={() => moveField(i, i - 1)}>
                  <ArrowUp />
                </IconButton>
                <IconButton label="Move down" disabled={i === custom.length - 1 || busy} onClick={() => moveField(i, i + 1)}>
                  <ArrowDown />
                </IconButton>
                <IconButton label="Edit field" onClick={() => setFieldModal(f)}>
                  <Pencil />
                </IconButton>
                <IconButton label="Archive field (values are kept)" onClick={() => call(`/api/fields/${f.id}`, "DELETE")}>
                  <Archive />
                </IconButton>
              </li>
            ))}
            {builtinFields.length === 0 && custom.length === 0 && <li className="px-4 py-6 text-center text-sm text-fg-3">No fields yet. Every item still has a title, year, photo, notes and copies.</li>}
          </ul>
        </Card>

        {archivedFields.length > 0 && (
          <Card title="Archived fields" subtitle="Hidden everywhere. Their values are kept and come back if you restore the field." bodyClassName="p-0">
            <ul className="divide-y divide-line">
              {archivedFields.map((f) => (
                <li key={f.id} className="flex items-center gap-3 px-4 py-2.5">
                  <span className="flex-1 text-sm text-fg-2">{f.label}</span>
                  <FieldMeta field={f} />
                  <Button size="sm" onClick={() => call(`/api/fields/${f.id}`, "PATCH", { archived: false })}>
                    <ArchiveRestore /> Restore
                  </Button>
                </li>
              ))}
            </ul>
          </Card>
        )}

        <Card title="Preview" subtitle="How these fields look when adding something">
          <FieldGrid fields={category.fields.filter((f) => !f.archived)} values={preview} idPrefix="preview" onChange={(k, v) => setPreview({ ...preview, [k]: v })} />
          {category.fields.filter((f) => !f.archived).length === 0 && <p className="text-sm text-fg-3">Nothing to preview yet.</p>}
        </Card>
      </div>

      <aside className="space-y-6">
        <Card title="Category">
          <CategorySettingsForm value={settings} onChange={(v) => { setSettings(v); setSaved(false); }} builtin={category.builtin} />
          <div className="mt-5 flex flex-wrap items-center gap-2">
            <Button variant="primary" disabled={busy || !settings.name.trim()} onClick={saveSettings}>
              Save
            </Button>
            {saved && <span className="text-xs text-good">Saved</span>}
          </div>
          <div className="mt-3">
            <ErrorText>{error}</ErrorText>
          </div>
        </Card>
        <Card title="Archive or delete">
          <p className="mb-3 text-sm text-fg-2">
            {category.archived ? "Archived: hidden from menus and the library." : "Archiving hides the category and its items without deleting anything."}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => call(`/api/categories/${category.id}`, "PATCH", { archived: !category.archived })}>
              {category.archived ? (
                <>
                  <ArchiveRestore /> Restore
                </>
              ) : (
                <>
                  <Archive /> Archive
                </>
              )}
            </Button>
            {!category.builtin && (
              <Button
                variant="danger"
                disabled={itemCount > 0}
                title={itemCount > 0 ? "Only an empty category can be deleted" : undefined}
                onClick={async () => {
                  if (!confirm(`Delete the ${category.name} category?`)) return;
                  if (await call(`/api/categories/${category.id}`, "DELETE", undefined, { refresh: false })) {
                    router.push("/settings/categories");
                    router.refresh();
                  }
                }}
              >
                <Trash2 /> Delete
              </Button>
            )}
          </div>
          {!category.builtin && itemCount > 0 && <p className="mt-2 text-xs text-fg-3">It has {itemCount} item{itemCount === 1 ? "" : "s"}, so it can only be archived.</p>}
        </Card>
      </aside>

      {fieldModal && <FieldModal category={category} field={fieldModal === "new" ? null : fieldModal} onClose={() => setFieldModal(null)} />}
    </div>
  );
}

function FieldMeta({ field }: { field: FieldDef }) {
  return (
    <span className="hidden items-center gap-1.5 sm:flex">
      <Tag>{FIELD_TYPES.find((t) => t.value === field.type)?.label}</Tag>
      {field.level !== "work" && <Tag tone="info">per {field.level}</Tag>}
    </span>
  );
}

function FieldModal({ category, field, onClose }: { category: CategoryInfo; field: FieldDef | null; onClose: () => void }) {
  const { call, busy, error } = useApi();
  const [label, setLabel] = useState(field?.label ?? "");
  const [type, setType] = useState<string>(field?.type ?? "text");
  const [level, setLevel] = useState<string>(field?.level ?? "work");
  const [required, setRequired] = useState(field?.required ?? false);
  const [options, setOptions] = useState<(FieldOption | { id?: undefined; label: string })[]>(field?.options ?? [{ label: "" }, { label: "" }]);
  const picks = type === "select" || type === "multiselect";
  const typeOptions = field
    ? FIELD_TYPES.filter((t) => t.value === field.type || (field.type === "text" && t.value === "longtext") || (field.type === "longtext" && t.value === "text") || (field.type === "select" && t.value === "multiselect"))
    : FIELD_TYPES;

  async function save() {
    const opts = options.filter((o) => o.label.trim()).map((o) => ({ id: o.id, label: o.label.trim() }));
    const body = { label, required, ...(picks ? { options: opts } : {}), ...(field ? (type !== field.type ? { type } : {}) : { type, level }) };
    const ok = field ? await call(`/api/fields/${field.id}`, "PATCH", body) : await call(`/api/categories/${category.id}/fields`, "POST", body);
    if (ok) onClose();
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={field ? `Edit “${field.label}”` : `New field for ${category.name}`}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={busy || !label.trim()} onClick={save}>
            {field ? "Save" : "Add field"}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <FormField label="Name" htmlFor="f-label">
          <Input id="f-label" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Material, Size, Signed?" autoFocus />
        </FormField>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Type" htmlFor="f-type">
            <Select id="f-type" value={type} onChange={(e) => setType(e.target.value)} disabled={typeOptions.length === 1}>
              {typeOptions.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </Select>
          </FormField>
          <FormField label="Recorded for" htmlFor="f-level">
            <Select id="f-level" value={level} onChange={(e) => setLevel(e.target.value)} disabled={Boolean(field)}>
              <option value="work">The item</option>
              {category.hasEditions && <option value="edition">Each edition</option>}
              <option value="copy">Each copy you own</option>
            </Select>
          </FormField>
        </div>
        {field && <p className="text-xs text-fg-3">A field&apos;s type can only change between similar types, so nothing you&apos;ve entered is lost.</p>}
        {picks && (
          <FormField label="Options">
            <ul className="space-y-1.5">
              {options.map((o, i) => (
                <li key={o.id ?? `new-${i}`} className="flex items-center gap-2">
                  <Input
                    value={o.label}
                    onChange={(e) => setOptions(options.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))}
                    placeholder={`Option ${i + 1}`}
                    aria-label={`Option ${i + 1}`}
                  />
                  <IconButton label="Remove option" onClick={() => setOptions(options.filter((_, j) => j !== i))}>
                    <X />
                  </IconButton>
                </li>
              ))}
            </ul>
            <Button size="sm" variant="ghost" className="mt-2" onClick={() => setOptions([...options, { label: "" }])}>
              <Plus /> Add option
            </Button>
            {field && <p className="mt-1 text-xs text-fg-3">Renaming an option updates every item that uses it.</p>}
          </FormField>
        )}
        <Checkbox checked={required} onChange={setRequired} label="Required" description="Must be filled in when adding or editing." />
        <ErrorText>{error}</ErrorText>
      </div>
    </Modal>
  );
}
