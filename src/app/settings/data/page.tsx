import { isEditor } from "@/lib/auth";
import { db } from "@/lib/db";
import { DATA_DIR } from "@/lib/paths";
import { Card } from "@/components/ui";
import { ExportCard, ImportCard } from "@/components/settings/data-tools";

export const metadata = { title: "Data" };

export default async function DataPage() {
  const editor = await isEditor();
  if (!editor) return <p className="text-sm text-fg-3">Sign in to export, import or back up Shelfwise.</p>;
  const prisma = await db();
  const [works, copies, photos] = await Promise.all([prisma.work.count(), prisma.copy.count(), prisma.work.count({ where: { cover: { not: null } } })]);
  return (
    <div className="grid max-w-5xl gap-6 lg:grid-cols-2">
      <div className="space-y-6">
        <ExportCard />
        <Card title="Where your data lives">
          <p className="text-sm text-fg-2">
            Everything is in <code className="break-all rounded bg-surface-2 px-1.5 py-0.5 text-xs">{DATA_DIR}</code> on the machine running Shelfwise: the database and the uploads folder.
          </p>
          <p className="tabular mt-2 text-sm text-fg-3">
            {works.toLocaleString("en-GB")} items · {copies.toLocaleString("en-GB")} copies · {photos.toLocaleString("en-GB")} with covers
          </p>
          <p className="mt-2 text-xs text-fg-3">For automatic backups to a folder (which can sit in OneDrive or Dropbox), see “Backups” in the README.</p>
        </Card>
      </div>
      <ImportCard />
    </div>
  );
}
