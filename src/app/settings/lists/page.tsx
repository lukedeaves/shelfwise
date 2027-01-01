import { db } from "@/lib/db";
import { isEditor } from "@/lib/auth";
import { ListsEditor } from "@/components/settings/lists-editor";

export const metadata = { title: "Lists" };

export default async function ListsPage() {
  const prisma = await db();
  const [editor, p, s, f, l] = await Promise.all([
    isEditor(),
    prisma.copy.groupBy({ by: ["platformId"], _count: { _all: true } }),
    prisma.copy.groupBy({ by: ["storefrontId"], _count: { _all: true } }),
    prisma.copy.groupBy({ by: ["formatId"], _count: { _all: true } }),
    prisma.copy.groupBy({ by: ["locationId"], _count: { _all: true } }),
  ]);
  const usage: Record<string, number> = {};
  for (const g of p) if (g.platformId) usage[g.platformId] = g._count._all;
  for (const g of s) if (g.storefrontId) usage[g.storefrontId] = g._count._all;
  for (const g of f) if (g.formatId) usage[g.formatId] = g._count._all;
  for (const g of l) if (g.locationId) usage[g.locationId] = g._count._all;
  if (!editor) return <p className="text-sm text-fg-3">The platforms, stores, formats and locations you pick from when adding copies.</p>;
  return <ListsEditor usage={usage} />;
}
