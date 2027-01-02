"use client";
import { useRef, useState } from "react";
import { CoverImage } from "@/components/covers/cover-image";
import { ImagePlus, Loader2, Trash2 } from "lucide-react";
import { cn, ratioValue } from "@/lib/utils";

export async function uploadPhoto(file: File): Promise<{ url?: string; error?: string }> {
  const form = new FormData();
  form.append("file", file);
  const res = await fetch("/api/upload", { method: "POST", body: form });
  const data = await res.json().catch(() => ({}));
  return res.ok ? { url: data.url } : { error: data.error ?? "Upload failed" };
}

/** A single cover: click or drop to upload, or paste an image. */
export function CoverInput({ value, onChange, aspect = "3 / 4", label = "Cover" }: { value: string | null; onChange: (v: string | null) => void; aspect?: string; label?: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [over, setOver] = useState(false);

  async function handle(file: File | undefined | null) {
    if (!file) return;
    setBusy(true);
    setError(null);
    const r = await uploadPhoto(file);
    setBusy(false);
    if (r.url) onChange(r.url);
    else setError(r.error ?? "Upload failed");
  }

  return (
    <div>
      <div
        role="button"
        tabIndex={0}
        aria-label={value ? `Change ${label.toLowerCase()}` : `Add ${label.toLowerCase()}`}
        onClick={() => input.current?.click()}
        onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && input.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          handle(e.dataTransfer.files[0]);
        }}
        onPaste={(e) => handle(Array.from(e.clipboardData.files)[0])}
        className={cn(
          "group relative flex w-full cursor-pointer items-center justify-center overflow-hidden rounded-xl border-2 border-dashed bg-surface-2 text-fg-3 transition-colors hover:border-accent hover:text-accent focus:outline-none focus-visible:border-accent",
          over ? "border-accent" : "border-line-strong",
          value && "border-solid border-transparent",
        )}
        style={{ aspectRatio: aspect }}
      >
        {value ? <CoverImage src={value} frameRatio={ratioValue(aspect)} priority /> : null}
        <div className={cn("relative flex flex-col items-center gap-1 p-3 text-center text-xs font-medium", value && "rounded-lg bg-black/60 text-white opacity-0 group-hover:opacity-100")}>
          {busy ? <Loader2 className="h-6 w-6 animate-spin" /> : <ImagePlus className="h-6 w-6" />}
          {busy ? "Uploading…" : value ? "Change" : `Add ${label.toLowerCase()}`}
          {!value && !busy && <span className="font-normal opacity-80">Click, drop or paste</span>}
        </div>
        <input ref={input} type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="hidden" onChange={(e) => handle(e.target.files?.[0])} />
      </div>
      {value && (
        <button type="button" onClick={() => onChange(null)} className="mt-1.5 inline-flex items-center gap-1 text-xs text-fg-3 hover:text-bad">
          <Trash2 className="h-3 w-3" /> Remove
        </button>
      )}
      {error && <p className="mt-1 text-xs text-bad">{error}</p>}
    </div>
  );
}

/** Several photos (e.g. of a particular copy). */
export function PhotoList({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function add(files: FileList | null) {
    if (!files?.length) return;
    setBusy(true);
    setError(null);
    const added: string[] = [];
    for (const f of Array.from(files)) {
      const r = await uploadPhoto(f);
      if (r.url) added.push(r.url);
      else setError(r.error ?? "Upload failed");
    }
    setBusy(false);
    onChange([...value, ...added]);
  }
  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {value.map((p) => (
          <div key={p} className="group relative h-16 w-16 overflow-hidden rounded-lg border border-line">
            <img src={p} alt="" className="h-full w-full object-cover" />
            <button type="button" aria-label="Remove photo" onClick={() => onChange(value.filter((x) => x !== p))} className="absolute inset-0 flex items-center justify-center bg-black/60 text-white opacity-0 group-hover:opacity-100">
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        ))}
        <button type="button" onClick={() => input.current?.click()} className="flex h-16 w-16 items-center justify-center rounded-lg border-2 border-dashed border-line-strong text-fg-3 hover:border-accent hover:text-accent" aria-label="Add photos">
          {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <ImagePlus className="h-5 w-5" />}
        </button>
      </div>
      <input ref={input} type="file" multiple accept="image/jpeg,image/png,image/webp,image/gif" className="hidden" onChange={(e) => add(e.target.files)} />
      {error && <p className="mt-1 text-xs text-bad">{error}</p>}
    </div>
  );
}
