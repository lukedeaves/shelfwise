import type { PrismaClient } from "@/generated/prisma/client";

export const LIST_TYPES = ["platforms", "storefronts", "formats", "locations"] as const;
export type ListType = (typeof LIST_TYPES)[number];

export function isListType(v: string): v is ListType {
  return (LIST_TYPES as readonly string[]).includes(v);
}

/** The Prisma delegate for a list. All four share the same shape for what we use. */
export function listTable(prisma: PrismaClient, type: ListType) {
  const t = { platforms: prisma.platform, storefronts: prisma.storefront, formats: prisma.format, locations: prisma.location }[type];
  return t as unknown as {
    findUnique(a: unknown): Promise<{ id: string; name: string } | null>;
    aggregate(a: unknown): Promise<{ _max: { position: number | null } }>;
    create(a: unknown): Promise<{ id: string }>;
    update(a: unknown): Promise<{ id: string }>;
    delete(a: unknown): Promise<{ id: string }>;
  };
}
