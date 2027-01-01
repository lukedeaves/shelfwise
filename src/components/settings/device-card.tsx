"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Lock, LockOpen, ShieldAlert } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * "This device": whether it's signed in, with a button to sign in or out.
 * Shared by Love Cooking and Shelfwise (keep the two copies identical).
 */
export function DeviceCard({ passwordSetting }: { passwordSetting: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const [state, setState] = useState<{ enabled: boolean; editor: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch("/api/auth", { cache: "no-store" })
      .then((r) => r.json())
      .then(setState)
      .catch(() => setState(null));
  }, []);

  async function signOut() {
    setBusy(true);
    await fetch("/api/auth", { method: "DELETE" });
    setState((s) => (s ? { ...s, editor: false } : s));
    setBusy(false);
    router.refresh();
  }

  if (!state) return <div className="mb-6 h-[74px] rounded-xl border border-line bg-surface" aria-hidden="true" />;

  const { enabled, editor } = state;
  const Icon = !enabled ? ShieldAlert : editor ? LockOpen : Lock;
  const title = !enabled ? "No password set" : editor ? "Signed in" : "Not signed in";
  const text = !enabled
    ? `Anyone who can reach this app can make changes. Set ${passwordSetting} in .env to require a password.`
    : editor
      ? "This device can add and change things. It stays signed in for a year, or until the password changes."
      : "You can browse everything. Sign in to add or change things from this device.";

  return (
    <section className="mb-6 flex flex-wrap items-center gap-4 rounded-xl border border-line bg-surface p-4 shadow-card" aria-label="This device">
      <span
        className={cn(
          "flex h-10 w-10 shrink-0 items-center justify-center rounded-full",
          !enabled ? "bg-warn-soft text-warn" : editor ? "bg-good-soft text-good" : "bg-surface-2 text-fg-2",
        )}
      >
        <Icon className="h-5 w-5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-fg-3">This device</p>
        <p className="font-medium text-fg">{title}</p>
        <p className="text-sm text-fg-2">{text}</p>
      </div>
      {enabled &&
        (editor ? (
          <button
            type="button"
            onClick={signOut}
            disabled={busy}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line-strong bg-surface px-3.5 text-sm font-medium text-fg hover:bg-surface-2 disabled:opacity-50"
          >
            <Lock className="h-4 w-4" /> Sign out
          </button>
        ) : (
          <Link
            href={`/login?next=${encodeURIComponent(pathname)}`}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-accent px-3.5 text-sm font-medium text-accent-fg shadow-card hover:bg-accent-hover"
          >
            <LockOpen className="h-4 w-4" /> Sign in
          </Link>
        ))}
    </section>
  );
}
