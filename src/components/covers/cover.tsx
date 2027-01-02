import { cn, initials, ratioValue } from "@/lib/utils";
import { categoryStyle } from "@/lib/palette";
import { coverRatio } from "@/lib/kinds";
import { CategoryIcon } from "@/lib/icons";
import { CoverImage } from "./cover-image";

/** A small stable number from a string, so each title gets its own placeholder. */
function seed(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return Math.abs(h);
}

/**
 * A cover image, or a generated placeholder in the category's colour with the
 * title's initials, so a shelf without photos still looks deliberate.
 */
export function Cover({
  src,
  title,
  color,
  icon,
  shape = "portrait",
  className,
  rounded = "rounded-lg",
  priority,
  muted,
}: {
  src: string | null | undefined;
  title: string;
  color: string;
  icon?: string;
  shape?: string;
  className?: string;
  rounded?: string;
  priority?: boolean;
  /** Fade it out a little, e.g. for things you don't own. */
  muted?: boolean;
}) {
  return (
    <div
      className={cn("@container relative w-full overflow-hidden bg-surface-3", rounded, muted && "opacity-55 grayscale-[35%]", className)}
      style={{ aspectRatio: coverRatio(shape), ...categoryStyle(color) }}
    >
      {src ? (
        <CoverImage src={src} frameRatio={ratioValue(coverRatio(shape))} priority={priority} />
      ) : (
        <Placeholder title={title} icon={icon} />
      )}
      <div className={cn("pointer-events-none absolute inset-0 ring-1 ring-inset ring-black/10 dark:ring-white/10", rounded)} />
    </div>
  );
}

function Placeholder({ title, icon }: { title: string; icon?: string }) {
  const n = seed(title);
  const x = 10 + (n % 70);
  const y = 5 + ((n >> 8) % 40);
  const angle = (n >> 4) % 360;
  const mix = 8 + ((n >> 12) % 22);
  return (
    <div
      className="absolute inset-0 flex flex-col justify-end p-[9%] text-white"
      style={{
        background: `radial-gradient(130% 90% at ${x}% ${y}%, color-mix(in srgb, var(--cat-bright) 80%, white 20%), var(--cat) 55%, color-mix(in srgb, var(--cat) ${100 - mix}%, black ${mix + 20}%)), var(--cat)`,
      }}
    >
      {/* A faint stripe, at a different angle per title */}
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.12]"
        style={{ background: `repeating-linear-gradient(${angle}deg, white 0 1px, transparent 1px 14px)` }}
      />
      <div className="relative">
        <div className="font-display text-[clamp(0.9rem,32cqw,4rem)] font-semibold leading-[0.9] opacity-95">{initials(title)}</div>
        <div className="mt-[6%] line-clamp-3 text-[clamp(9px,8cqw,13px)] font-medium leading-tight opacity-85 @max-[5rem]:hidden">{title}</div>
      </div>
      <CategoryIcon name={icon} className="absolute bottom-[9%] right-[9%] h-[13%] w-[13%] opacity-60 @max-[5rem]:hidden" />
    </div>
  );
}
