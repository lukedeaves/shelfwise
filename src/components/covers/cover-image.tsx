"use client";
import { useCallback, useState } from "react";
import { cn } from "@/lib/utils";

/**
 * A cover photo in a fixed frame. One that's roughly the frame's shape fills it (trimming
 * the edges a little); one that's clearly a different shape, like a wide fridge magnet in
 * a square frame, is shown whole, over a soft blurred copy of itself that fills the gaps.
 */
export function CoverImage({ src, frameRatio, priority }: { src: string; frameRatio: number; priority?: boolean }) {
  const [whole, setWhole] = useState(false);
  const measure = useCallback(
    (img: HTMLImageElement | null) => {
      if (!img) return;
      const check = () => {
        if (!img.naturalWidth || !img.naturalHeight) return;
        const ratio = img.naturalWidth / img.naturalHeight;
        // More than about a fifth wider or taller than the frame: cropping would lose too much
        setWhole(Math.max(ratio / frameRatio, frameRatio / ratio) > 1.22);
      };
      if (img.complete) check();
      else img.addEventListener("load", check, { once: true });
    },
    [frameRatio],
  );
  return (
    <>
      {whole && <img src={src} alt="" aria-hidden className="absolute inset-0 h-full w-full scale-110 object-cover opacity-70 blur-xl saturate-150" />}
      <img
        ref={measure}
        src={src}
        alt=""
        loading={priority ? "eager" : "lazy"}
        decoding="async"
        className={cn("absolute inset-0 h-full w-full", whole ? "object-contain drop-shadow-md" : "object-cover")}
      />
    </>
  );
}
