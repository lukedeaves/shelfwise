"use client";
import { Activity, BarChart3 } from "lucide-react";
import { SubNav } from "@/components/layout/sub-nav";

/** Activity | Stats */
export function ActivityNav() {
  return (
    <SubNav
      label="Activity"
      items={[
        { href: "/activity", label: "Activity", icon: Activity },
        { href: "/stats", label: "Stats", icon: BarChart3 },
      ]}
    />
  );
}
