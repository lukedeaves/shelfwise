import { getCategories } from "@/lib/categories";
import { db } from "@/lib/db";
import { isEditor } from "@/lib/auth";
import { CategoryList } from "@/components/settings/category-editor";
import { CategoryIcon } from "@/lib/icons";
import { categoryStyle } from "@/lib/palette";

export const metadata = { title: "Categories" };

export default async function CategoriesSettingsPage() {
  const prisma = await db();
  const [categories, grouped, editor] = await Promise.all([
    getCategories({ includeArchived: true }),
    prisma.work.groupBy({ by: ["categoryId"], _count: { _all: true } }),
    isEditor(),
  ]);
  const counts = Object.fromEntries(grouped.map((g) => [g.categoryId, g._count._all]));
  if (!editor) {
    return (
      <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {categories.filter((c) => !c.archived).map((c) => (
          <li key={c.id} className="flex items-center gap-3 rounded-xl border border-line bg-surface p-3" style={categoryStyle(c.color)}>
            <span className="cat-tag flex h-9 w-9 items-center justify-center rounded-lg">
              <CategoryIcon name={c.icon} className="h-4 w-4" />
            </span>
            <span className="font-medium">{c.name}</span>
            <span className="tabular ml-auto text-sm text-fg-3">{counts[c.id] ?? 0}</span>
          </li>
        ))}
      </ul>
    );
  }
  return (
    <div className="max-w-3xl">
      <CategoryList categories={categories} counts={counts} />
    </div>
  );
}
