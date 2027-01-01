import { notFound, redirect } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { getCategory } from "@/lib/categories";
import { db } from "@/lib/db";
import { isEditor } from "@/lib/auth";
import { CategoryEditor } from "@/components/settings/category-editor";
import { LinkButton } from "@/components/ui";
import { CategoryIcon } from "@/lib/icons";
import { categoryStyle } from "@/lib/palette";

export default async function CategorySettingsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!(await isEditor())) redirect(`/login?next=/settings/categories/${id}`);
  const category = await getCategory(id);
  if (!category) notFound();
  const itemCount = await (await db()).work.count({ where: { categoryId: id } });
  return (
    <div>
      <LinkButton href="/settings/categories" variant="ghost" size="sm" className="-ml-2 mb-3">
        <ChevronLeft /> All categories
      </LinkButton>
      <h2 className="mb-5 flex items-center gap-3 font-display text-2xl font-semibold" style={categoryStyle(category.color)}>
        <span className="cat-tag flex h-10 w-10 items-center justify-center rounded-xl">
          <CategoryIcon name={category.icon} className="h-5 w-5" />
        </span>
        {category.name}
      </h2>
      <CategoryEditor category={category} itemCount={itemCount} />
    </div>
  );
}
