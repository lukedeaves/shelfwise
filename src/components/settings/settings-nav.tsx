"use client";
import { Database, Globe, List, Shapes, SlidersHorizontal } from "lucide-react";
import { SubNav } from "home-design";

export function SettingsNav() {
  return (
    <SubNav
      label="Settings"
      items={[
        { href: "/settings/categories", label: "Categories", icon: Shapes },
        { href: "/settings/lists", label: "Lists", icon: List },
        { href: "/settings/sources", label: "Online sources", icon: Globe },
        { href: "/settings/data", label: "Data", icon: Database },
        { href: "/settings/general", label: "General", icon: SlidersHorizontal },
      ]}
    />
  );
}
