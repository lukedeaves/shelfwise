import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";

// Single-password edit protection.
//
// Anyone who can reach the app may browse it. Anything that changes data
// requires the password set in SHELFWISE_PASSWORD. Once entered, a device stays
// signed in via a long-lived cookie. If SHELFWISE_PASSWORD is not set, editing
// is open to everyone (convenient for local development).
//
// The cookie holds an HMAC derived from the password, so changing the password
// signs every device out. Nothing is stored server-side.

export const EDITOR_COOKIE = "shelfwise-editor";
export const EDITOR_COOKIE_MAX_AGE = 60 * 60 * 24 * 365; // one year

function password(): string | undefined {
  return process.env.SHELFWISE_PASSWORD || undefined;
}

export function isAuthEnabled(): boolean {
  return password() !== undefined;
}

function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

/** The cookie value that proves a device has entered the password. */
export function editorToken(): string {
  return createHmac("sha256", password() ?? "").update("shelfwise-editor-v1").digest("hex");
}

export function checkPassword(attempt: string): boolean {
  const pw = password();
  if (pw === undefined) return true;
  // Compare HMACs so the comparison is constant-time regardless of length
  const digest = (s: string) => createHmac("sha256", "shelfwise-password-check").update(s).digest("hex");
  return safeEqual(digest(attempt), digest(pw));
}

/** True if this request may change data. */
export async function isEditor(): Promise<boolean> {
  if (!isAuthEnabled()) return true;
  const value = (await cookies()).get(EDITOR_COOKIE)?.value;
  return value !== undefined && safeEqual(value, editorToken());
}

/**
 * Guard for route handlers that change data:
 *   const denied = await requireEditor();
 *   if (denied) return denied;
 */
export async function requireEditor(): Promise<NextResponse | null> {
  if (await isEditor()) return null;
  return NextResponse.json({ error: "Sign in to make changes", code: "AUTH_REQUIRED" }, { status: 401 });
}
