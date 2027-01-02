import { notFound, redirect } from "next/navigation";
import { isEditor } from "@/lib/auth";
import { getWorkDetail } from "@/lib/collection";
import { ItemForm } from "@/components/forms/item-form";
import { PageTitle } from "@/components/ui";
import { DeleteWorkButton } from "@/components/item/delete-work";
import { MergeWorkButton } from "@/components/item/merge-work";

export const metadata = { title: "Edit" };

export default async function EditItemPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!(await isEditor())) redirect(`/login?next=${encodeURIComponent(`/items/${slug}/edit`)}`);
  const w = await getWorkDetail(slug);
  if (!w) notFound();
  return (
    <div className="mx-auto max-w-4xl">
      <PageTitle title={`Edit ${w.title}`} description="Editions, copies and the wishlist are changed on the item's page." actions={
          <>
            <MergeWorkButton id={w.id} title={w.title} categoryId={w.categoryId} />
            <DeleteWorkButton id={w.id} title={w.title} />
          </>
        } />
      <ItemForm
        mode="edit"
        initial={{
          id: w.id,
          categoryId: w.categoryId,
          title: w.title,
          year: w.year ? String(w.year) : "",
          description: w.description ?? "",
          cover: w.cover,
          attributes: w.attributes,
          status: w.status ?? "",
          rating: w.rating,
          favourite: w.favourite,
          notes: w.notes ?? "",
          hoursOffset: w.hoursOffset ? String(w.hoursOffset) : "",
          achievementsDone: w.achievementsDone?.toString() ?? "",
          achievementsTotal: w.achievementsTotal?.toString() ?? "",
        }}
      />
    </div>
  );
}
