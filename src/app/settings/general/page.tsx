import { isEditor } from "@/lib/auth";
import { getWeekStart } from "@/lib/preferences";
import { WeekStartCard } from "@/components/settings/week-start-card";

export const metadata = { title: "General" };

export default async function GeneralSettingsPage() {
  const [editor, weekStart] = await Promise.all([isEditor(), getWeekStart()]);
  return (
    <div className="max-w-3xl space-y-6">
      <WeekStartCard initial={weekStart} editor={editor} />
    </div>
  );
}
