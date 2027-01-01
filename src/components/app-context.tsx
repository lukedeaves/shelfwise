"use client";
import { createContext, useContext } from "react";
import type { CategoryInfo, Lists } from "@/lib/types";

export interface AppData {
  categories: CategoryInfo[];
  lists: Lists;
  currency: string;
  /** Which online lookups are switched on, e.g. ["musicbrainz", "openlibrary"]. */
  providers: { id: string; name: string; categoryKeys: string[] }[];
}

const AppContext = createContext<AppData>({
  categories: [],
  lists: { platforms: [], storefronts: [], formats: [], locations: [] },
  currency: "GBP",
  providers: [],
});

export function AppProvider({ value, children }: { value: AppData; children: React.ReactNode }) {
  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppData {
  return useContext(AppContext);
}

export function useCategory(id: string | null | undefined): CategoryInfo | undefined {
  return useContext(AppContext).categories.find((c) => c.id === id);
}
