"use client";
import { useState } from "react";
import { WeekStartPicker, type WeekDay } from "home-design";
import { Card } from "@/components/ui";
import { useApi } from "@/components/use-api";

/** Settings → General: the day weeks start on, for Stats and Activity. */
export function WeekStartCard({ initial, editor }: { initial: WeekDay; editor: boolean }) {
  const { call, busy, error } = useApi();
  const [day, setDay] = useState<WeekDay>(initial);
  const [saved, setSaved] = useState(false);
  return (
    <Card title="Weeks" subtitle="The day a week starts on, for the heatmap, the day-of-week chart and weeks in a row. The same on every device.">
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-sm font-medium">Weeks start on</span>
        <WeekStartPicker
          value={day}
          disabled={!editor || busy}
          onChange={async (d) => {
            const before = day;
            setDay(d);
            setSaved(false);
            if (await call("/api/preferences", "PATCH", { weekStartsOn: d })) setSaved(true);
            else setDay(before);
          }}
        />
        {saved && <span className="text-sm text-good">Saved</span>}
        {!editor && <span className="text-sm text-fg-3">Sign in to change it.</span>}
      </div>
      {error && <p className="mt-2 text-sm text-bad">{error}</p>}
    </Card>
  );
}
