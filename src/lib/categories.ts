import type { Category, FieldDefinition } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { builtinKind, type CoverShape } from "@/lib/kinds";
import type { CategoryInfo, ListEntry, Lists } from "@/lib/types";
import { isFieldType, parseJson, type FieldDef, type FieldLevel, type FieldOption } from "@/lib/fields";

export type { CategoryInfo, ListEntry, Lists } from "@/lib/types";
export { activeFields, forCategory } from "@/lib/types";

export function toFieldDef(row: FieldDefinition): FieldDef {
  const options = parseJson<FieldOption[]>(row.options, []).filter((o) => o && typeof o.id === "string");
  return {
    id: row.id,
    key: row.key,
    label: row.label,
    type: isFieldType(row.type) ? row.type : "text",
    level: (["work", "edition", "copy"].includes(row.level) ? row.level : "work") as FieldLevel,
    options,
    required: row.required,
    archived: row.archived,
    builtin: false,
  };
}

export function categoryInfo(cat: Category & { fields?: FieldDefinition[] }): CategoryInfo {
  const kind = builtinKind(cat.key);
  const custom = (cat.fields ?? []).slice().sort((a, b) => a.position - b.position).map(toFieldDef);
  const verb = cat.activityVerb?.trim() || kind?.verb || "used";
  return {
    id: cat.id,
    key: cat.key,
    builtin: Boolean(kind),
    name: cat.name,
    singular: cat.singular,
    slug: cat.slug,
    icon: cat.icon,
    color: cat.color,
    coverShape: (["portrait", "poster", "square", "landscape"].includes(cat.coverShape) ? cat.coverShape : "portrait") as CoverShape,
    position: cat.position,
    archived: cat.archived,
    hasEditions: cat.hasEditions,
    hasSeries: cat.hasSeries,
    hasActivity: cat.hasActivity,
    hasStatus: cat.hasStatus,
    inEverything: cat.inEverything,
    verb,
    verbNow: kind?.verbNow ?? "Log",
    tracksHours: kind?.tracksHours ?? false,
    fields: [...(kind?.fields ?? []), ...custom],
  };
}

export async function getCategories({ includeArchived = false } = {}): Promise<CategoryInfo[]> {
  const prisma = await db();
  const rows = await prisma.category.findMany({
    where: includeArchived ? {} : { archived: false },
    include: { fields: true },
    orderBy: [{ position: "asc" }, { name: "asc" }],
  });
  return rows.map(categoryInfo);
}

export async function getCategory(id: string): Promise<CategoryInfo | null> {
  const prisma = await db();
  const row = await prisma.category.findUnique({ where: { id }, include: { fields: true } });
  return row ? categoryInfo(row) : null;
}

export async function getLists(): Promise<Lists> {
  const prisma = await db();
  const order = [{ position: "asc" as const }, { name: "asc" as const }];
  const [platforms, storefronts, formats, locations] = await Promise.all([
    prisma.platform.findMany({ orderBy: order }),
    prisma.storefront.findMany({ orderBy: order }),
    prisma.format.findMany({ orderBy: order }),
    prisma.location.findMany({ orderBy: order }),
  ]);
  const map = (r: { id: string; name: string; categories?: string; physical?: boolean }): ListEntry => ({
    id: r.id,
    name: r.name,
    categories: parseJson<string[]>(r.categories, []),
    ...(r.physical !== undefined ? { physical: r.physical } : {}),
  });
  return {
    platforms: platforms.map(map),
    storefronts: storefronts.map(map),
    formats: formats.map(map),
    locations: locations.map((l) => ({ id: l.id, name: l.name, categories: [] })),
  };
}

