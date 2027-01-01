import { redirect } from "next/navigation";
import { isEditor } from "@/lib/auth";
import { getCategories } from "@/lib/categories";
import { db } from "@/lib/db";
import { ItemForm } from "@/components/forms/item-form";
import { PageTitle } from "@/components/ui";

export const metadata = { title: "Add" };

type SP = Promise<Record<string, string | undefined>>;

/**
 * Add something. Optional query: ?category=<slug>&title=…&series=<id>&position=<n>
 * &relation=<type>&to=<workId>&want=1 (e.g. from a gap in a series).
 */
export default async function NewItemPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  if (!(await isEditor())) redirect(`/login?next=${encodeURIComponent("/items/new")}`);
  const prisma = await db();
  const categories = await getCategories();
  const category = categories.find((c) => c.slug === sp.category) ?? categories[0];

  const series = sp.series ? await prisma.series.findUnique({ where: { id: sp.series } }) : null;
  const to = sp.to ? await prisma.work.findUnique({ where: { id: sp.to }, select: { id: true, title: true } }) : null;
  const position = sp.position && /^\d+$/.test(sp.position) ? Number(sp.position) : undefined;

  return (
    <div className="mx-auto max-w-4xl">
      <PageTitle title="Add to your collection" description="Fill in what you know; everything except the title can wait." />
      <ItemForm
        mode="new"
        initial={{
          categoryId: category?.id ?? "",
          title: sp.title ?? "",
          year: "",
          description: "",
          cover: null,
          attributes: {},
          status: "",
          rating: null,
          favourite: false,
          notes: "",
          hoursOffset: "",
          achievementsDone: "",
          achievementsTotal: "",
        }}
        context={{
          seriesId: series?.id,
          seriesName: series?.name,
          seriesPosition: position,
          relation: to && sp.relation ? { type: sp.relation, toId: to.id, toTitle: to.title } : undefined,
          ownership: sp.want === "1" ? "want" : undefined,
        }}
      />
    </div>
  );
}
