import fs from "node:fs";
import { PrismaClient } from "@/generated/prisma/client";
import { PrismaLibSql } from "@prisma/adapter-libsql";
import { DATA_DIR, DB_FILE } from "@/lib/paths";
import { BUILTIN_KINDS, BUILTIN_ORDER, DEFAULT_LISTS } from "@/lib/kinds";

type Store = { __shelfwise_prisma?: PrismaClient; __shelfwise_ready?: Promise<void> };
const store = globalThis as unknown as Store;

function client(): PrismaClient {
  if (!store.__shelfwise_prisma) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const adapter = new PrismaLibSql({ url: `file:${DB_FILE}` });
    store.__shelfwise_prisma = new PrismaClient({ adapter } as never);
  }
  return store.__shelfwise_prisma;
}

/**
 * Creates anything missing that the app needs: the built-in categories, and
 * (once only, so your deletions stick) the starting platforms, storefronts,
 * formats and locations. Never changes anything you have edited.
 */
async function setup(prisma: PrismaClient): Promise<void> {
  const existing = await prisma.category.findMany({ select: { key: true } });
  const have = new Set(existing.map((c) => c.key));
  for (const [i, key] of BUILTIN_ORDER.entries()) {
    if (have.has(key)) continue;
    const k = BUILTIN_KINDS[key];
    await prisma.category.create({
      data: {
        key,
        name: k.name,
        singular: k.singular,
        slug: (await prisma.category.findUnique({ where: { slug: k.slug } })) ? `${k.slug}-${key}` : k.slug,
        icon: k.icon,
        color: k.color,
        coverShape: k.coverShape,
        position: i,
        hasEditions: k.hasEditions,
        hasSeries: k.hasSeries,
        hasActivity: k.hasActivity,
        hasStatus: k.hasStatus,
        activityVerb: k.verb,
      },
    });
  }

  const seeded = await prisma.setting.findUnique({ where: { key: "seeded-lists" } });
  if (seeded) return;
  const cats = await prisma.category.findMany({ where: { key: { not: null } }, select: { id: true, key: true } });
  const idsFor = (keys: string[]) => JSON.stringify(cats.filter((c) => keys.includes(c.key!)).map((c) => c.id));
  await prisma.$transaction([
    ...DEFAULT_LISTS.platforms.map(([name, keys], position) =>
      prisma.platform.upsert({ where: { name }, update: {}, create: { name, position, categories: idsFor(keys) } }),
    ),
    ...DEFAULT_LISTS.storefronts.map(([name, keys], position) =>
      prisma.storefront.upsert({ where: { name }, update: {}, create: { name, position, categories: idsFor(keys) } }),
    ),
    ...DEFAULT_LISTS.formats.map(([name, keys, physical], position) =>
      prisma.format.upsert({ where: { name }, update: {}, create: { name, position, physical, categories: idsFor(keys) } }),
    ),
    ...DEFAULT_LISTS.locations.map((name, position) =>
      prisma.location.upsert({ where: { name }, update: {}, create: { name, position } }),
    ),
    prisma.setting.create({ data: { key: "seeded-lists", value: new Date().toISOString() } }),
  ]);
}

/** The database client, with built-in data set up on first use. */
export async function db(): Promise<PrismaClient> {
  const prisma = client();
  if (!store.__shelfwise_ready) {
    store.__shelfwise_ready = setup(prisma).catch((err) => {
      store.__shelfwise_ready = undefined;
      throw err;
    });
  }
  await store.__shelfwise_ready;
  return prisma;
}
