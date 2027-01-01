"use client";
import { useApp } from "@/components/app-context";
import { FormField, Input, Select, Textarea } from "@/components/ui";
import { FieldGrid, MoneyInput } from "./field-input";
import { PhotoList } from "./photo-input";
import { activeFields, forCategory, type CategoryInfo } from "@/lib/types";
import { CONDITIONS, COPY_STATES } from "@/lib/kinds";
import type { Attributes } from "@/lib/fields";

export interface CopyDraft {
  formatId: string;
  platformId: string;
  storefrontId: string;
  locationId: string;
  condition: string;
  state: string;
  acquiredOn: string;
  price: number | null;
  source: string;
  notes: string;
  photos: string[];
  attributes: Attributes;
}

export const emptyCopy = (): CopyDraft => ({
  formatId: "",
  platformId: "",
  storefrontId: "",
  locationId: "",
  condition: "",
  state: "owned",
  acquiredOn: "",
  price: null,
  source: "",
  notes: "",
  photos: [],
  attributes: {},
});

/** The copy as the API expects it. */
export function copyPayload(c: CopyDraft) {
  return {
    formatId: c.formatId || null,
    platformId: c.platformId || null,
    storefrontId: c.storefrontId || null,
    locationId: c.locationId || null,
    condition: c.condition || null,
    state: c.state || "owned",
    acquiredOn: c.acquiredOn || null,
    price: c.price,
    source: c.source || null,
    notes: c.notes || null,
    photos: c.photos,
    attributes: c.attributes,
  };
}

/** Where it's owned and the details of this particular copy. */
export function CopyFields({ value, onChange, category, compact, showState }: { value: CopyDraft; onChange: (v: CopyDraft) => void; category: CategoryInfo; compact?: boolean; showState?: boolean }) {
  const { lists, currency } = useApp();
  const set = <K extends keyof CopyDraft>(k: K, v: CopyDraft[K]) => onChange({ ...value, [k]: v });
  const storefronts = forCategory(lists.storefronts, category.id);
  const platforms = forCategory(lists.platforms, category.id);
  const formats = forCategory(lists.formats, category.id);
  const fields = activeFields(category, "copy");
  const chosenFormat = formats.find((f) => f.id === value.formatId);
  const physical = chosenFormat ? chosenFormat.physical !== false : true;

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-3">
        {storefronts.length > 0 && (
          <FormField label="Store" htmlFor="copy-store">
            <Select id="copy-store" value={value.storefrontId} onChange={(e) => set("storefrontId", e.target.value)}>
              <option value="">—</option>
              {storefronts.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          </FormField>
        )}
        {platforms.length > 0 && (
          <FormField label="Platform" htmlFor="copy-platform">
            <Select id="copy-platform" value={value.platformId} onChange={(e) => set("platformId", e.target.value)}>
              <option value="">—</option>
              {platforms.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          </FormField>
        )}
        {formats.length > 0 && (
          <FormField label="Format" htmlFor="copy-format">
            <Select id="copy-format" value={value.formatId} onChange={(e) => set("formatId", e.target.value)}>
              <option value="">—</option>
              {formats.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          </FormField>
        )}
        {physical && (
          <FormField label="Where it's kept" htmlFor="copy-location">
            <Select id="copy-location" value={value.locationId} onChange={(e) => set("locationId", e.target.value)}>
              <option value="">—</option>
              {lists.locations.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          </FormField>
        )}
        {physical && (
          <FormField label="Condition" htmlFor="copy-condition">
            <Select id="copy-condition" value={value.condition} onChange={(e) => set("condition", e.target.value)}>
              <option value="">—</option>
              {CONDITIONS.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </Select>
          </FormField>
        )}
        {showState && (
          <FormField label="Still have it?" htmlFor="copy-state">
            <Select id="copy-state" value={value.state} onChange={(e) => set("state", e.target.value)}>
              {COPY_STATES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </Select>
          </FormField>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <FormField label="Got it on" htmlFor="copy-acquired">
          <Input id="copy-acquired" type="date" value={value.acquiredOn} onChange={(e) => set("acquiredOn", e.target.value)} />
        </FormField>
        <FormField label="Paid" htmlFor="copy-price">
          <MoneyInput id="copy-price" value={value.price} onChange={(v) => set("price", v)} currency={currency} />
        </FormField>
        <FormField label="From" htmlFor="copy-source">
          <Input id="copy-source" value={value.source} onChange={(e) => set("source", e.target.value)} placeholder="Shop, gift from…" />
        </FormField>
      </div>

      <FieldGrid fields={fields} values={value.attributes} idPrefix="copy" onChange={(k, v) => set("attributes", { ...value.attributes, [k]: v })} />

      {!compact && (
        <>
          <FormField label="Notes about this copy" htmlFor="copy-notes">
            <Textarea id="copy-notes" rows={2} value={value.notes} onChange={(e) => set("notes", e.target.value)} placeholder="Signed, missing manual, cracked case…" />
          </FormField>
          {physical && (
            <FormField label="Photos of this copy">
              <PhotoList value={value.photos} onChange={(v) => set("photos", v)} />
            </FormField>
          )}
        </>
      )}
    </div>
  );
}
