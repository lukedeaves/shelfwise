"use client";
import { useState } from "react";
import { Lock } from "lucide-react";
import { Logo } from "@/components/layout/header";

/**
 * The sign-in form. Shared by Love Cooking and Shelfwise (keep the two
 * copies identical apart from NOUN).
 */
const NOUN = "Shelfwise";

export function LoginForm({ next }: { next: string }) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await fetch("/api/auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    });
    if (res.ok) {
      // Full navigation so every page picks up the signed-in state
      window.location.href = next;
      return;
    }
    setBusy(false);
    setPassword("");
    setError("Incorrect password");
  }

  return (
    <div className="mx-auto max-w-sm pt-10">
      <div className="rounded-2xl border border-line bg-surface p-6 shadow-card">
        <Logo className="mb-4 h-10 w-10" />
        <h1 className="flex items-center gap-2 font-display text-2xl font-semibold">
          <Lock className="h-5 w-5 text-fg-3" /> Sign in to edit
        </h1>
        <p className="mt-1 text-sm text-fg-2">Anyone can browse. Adding or changing anything needs the {NOUN} password. This device will stay signed in.</p>
        <form onSubmit={submit} className="mt-5 space-y-4">
          <div>
            <label htmlFor="password" className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-fg-3">
              Password
            </label>
            <input
              id="password"
              type="password"
              autoComplete="current-password"
              autoFocus
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="h-9 w-full rounded-lg border border-line-strong bg-surface px-3 text-sm text-fg placeholder:text-fg-3 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25"
            />
          </div>
          {error && <p className="rounded-lg bg-bad-soft px-3 py-2 text-sm text-bad">{error}</p>}
          <button
            type="submit"
            disabled={busy || !password}
            className="inline-flex h-9 w-full items-center justify-center rounded-lg bg-accent px-3.5 text-sm font-medium text-accent-fg shadow-card transition-colors hover:bg-accent-hover disabled:opacity-50"
          >
            {busy ? "Checking…" : "Sign in"}
          </button>
        </form>
      </div>
    </div>
  );
}
