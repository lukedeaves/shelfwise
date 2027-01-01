import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getSeries } from "@/lib/collection";
import { isEditor } from "@/lib/auth";
import { PageTitle, LinkButton } from "@/components/ui";
import { SeriesShelf } from "@/components/series/series-shelf";
import { SeriesEditor } from "@/components/series/series-editor";
import { ChevronLeft } from "lucide-react";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const s = await getSeries((await params).slug);
  return { title: s?.name ?? "Series" };
}

export default async function SeriesDetailPage({ params }: Props) {
  const [series, editor] = await Promise.all([getSeries((await params).slug), isEditor()]);
  if (!series) notFound();
  const owned = series.entries.filter((e) => e.work.owned).length;
  const done = series.entries.filter((e) => e.work.status === "finished").length;
  const missing = series.entries.length - owned;
  return (
    <div>
      <LinkButton href="/series" variant="ghost" size="sm" className="mb-3 -ml-2">
        <ChevronLeft /> All series
      </LinkButton>
      <PageTitle
        title={series.name}
        description={
          series.description ??
          `${series.entries.length} in the series · you own ${owned}${missing ? ` · ${missing} missing` : ""}${done ? ` · ${done} finished` : ""}`
        }
      />
      <SeriesShelf series={series} />
      {editor && (
        <div className="mt-8 max-w-3xl">
          <SeriesEditor series={series} />
        </div>
      )}
    </div>
  );
}
