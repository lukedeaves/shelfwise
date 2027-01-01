"use client";
import { useEffect, useState } from "react";

/**
 * The item's cover, blown up and blurred behind the page header, tinted with
 * the cover's main colour (worked out here in the browser from a tiny copy).
 */
export function Backdrop({ src, fallbackColor }: { src: string | null; fallbackColor: string }) {
  const [color, setColor] = useState<string | null>(null);

  useEffect(() => {
    if (!src) return;
    let cancelled = false;
    const img = new Image();
    img.decoding = "async";
    img.onload = () => {
      try {
        const size = 24;
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, size, size);
        const { data } = ctx.getImageData(0, 0, size, size);
        // Weight colourful pixels more, so a grey border doesn't win
        let r = 0, g = 0, b = 0, total = 0;
        for (let i = 0; i < data.length; i += 4) {
          const [pr, pg, pb] = [data[i], data[i + 1], data[i + 2]];
          const max = Math.max(pr, pg, pb), min = Math.min(pr, pg, pb);
          const weight = 0.15 + (max - min) / 255;
          r += pr * weight; g += pg * weight; b += pb * weight; total += weight;
        }
        if (!cancelled && total > 0) setColor(`rgb(${Math.round(r / total)} ${Math.round(g / total)} ${Math.round(b / total)})`);
      } catch {
        // cross-origin or decode problems: keep the category colour
      }
    };
    img.src = src;
    return () => {
      cancelled = true;
    };
  }, [src]);

  const tint = color ?? fallbackColor;
  return (
    <div className="pointer-events-none absolute inset-0 -z-10 overflow-hidden rounded-b-[2rem]" aria-hidden="true">
      {src && <img src={src} alt="" className="absolute inset-0 h-full w-full scale-125 object-cover opacity-45 blur-3xl saturate-150 dark:opacity-40" />}
      <div className="absolute inset-0 transition-colors duration-700" style={{ background: `radial-gradient(90% 120% at 20% 0%, color-mix(in srgb, ${tint} 38%, transparent), transparent 70%)` }} />
      <div className="absolute inset-0 bg-gradient-to-b from-transparent via-[color-mix(in_srgb,var(--page)_35%,transparent)] to-page" />
    </div>
  );
}
