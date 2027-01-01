/**
 * Category colours. Each has a strong tone (dots, accents, tag text in light
 * mode), a soft tone (tag backgrounds in light mode) and a bright tone for dark
 * mode. Applied through CSS variables (--cat, --cat-soft, --cat-bright), so
 * Tailwind never needs to know about them in advance.
 */
export const PALETTE = {
  violet: { label: "Violet", strong: "#6d28d9", soft: "#ede9fe", bright: "#a78bfa" },
  red: { label: "Red", strong: "#b91c1c", soft: "#fee2e2", bright: "#f87171" },
  teal: { label: "Teal", strong: "#0f766e", soft: "#ccfbf1", bright: "#2dd4bf" },
  amber: { label: "Amber", strong: "#b45309", soft: "#fef3c7", bright: "#fbbf24" },
  green: { label: "Green", strong: "#15803d", soft: "#dcfce7", bright: "#4ade80" },
  blue: { label: "Blue", strong: "#1d4ed8", soft: "#dbeafe", bright: "#60a5fa" },
  pink: { label: "Pink", strong: "#be185d", soft: "#fce7f3", bright: "#f472b6" },
  orange: { label: "Orange", strong: "#c2410c", soft: "#ffedd5", bright: "#fb923c" },
  indigo: { label: "Indigo", strong: "#4338ca", soft: "#e0e7ff", bright: "#818cf8" },
  cyan: { label: "Cyan", strong: "#0e7490", soft: "#cffafe", bright: "#22d3ee" },
  lime: { label: "Lime", strong: "#4d7c0f", soft: "#ecfccb", bright: "#a3e635" },
  slate: { label: "Slate", strong: "#475569", soft: "#e2e8f0", bright: "#94a3b8" },
} as const;

export type PaletteName = keyof typeof PALETTE;

export function isPaletteName(v: unknown): v is PaletteName {
  return typeof v === "string" && v in PALETTE;
}

export function paletteOf(name: string | null | undefined) {
  return PALETTE[isPaletteName(name) ? name : "slate"];
}

/** Inline style that sets the category colour variables for an element and its children. */
export function categoryStyle(name: string | null | undefined): React.CSSProperties {
  const p = paletteOf(name);
  return { "--cat": p.strong, "--cat-soft": p.soft, "--cat-bright": p.bright } as React.CSSProperties;
}
