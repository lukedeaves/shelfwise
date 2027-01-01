import { NextResponse } from "next/server";

/** Helpers for route handlers. */

export function bad(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

export function notFound(what = "Not found") {
  return NextResponse.json({ error: what }, { status: 404 });
}

export async function readBody(req: Request): Promise<Record<string, unknown>> {
  const body = await req.json().catch(() => null);
  return body && typeof body === "object" && !Array.isArray(body) ? (body as Record<string, unknown>) : {};
}

/** A trimmed string, or null if blank. Throws for non-strings. */
export function str(v: unknown, max = 500): string | null {
  if (v === undefined || v === null) return null;
  if (typeof v !== "string" && typeof v !== "number") throw new InputError("Expected text");
  const s = String(v).trim();
  return s === "" ? null : s.slice(0, max);
}

export function int(v: unknown, { min, max }: { min?: number; max?: number } = {}): number | null {
  if (v === undefined || v === null || v === "") return null;
  const n = typeof v === "number" ? v : Number(v);
  if (!Number.isInteger(n)) throw new InputError("Expected a whole number");
  if (min !== undefined && n < min) throw new InputError(`Must be at least ${min}`);
  if (max !== undefined && n > max) throw new InputError(`Must be at most ${max}`);
  return n;
}

export function num(v: unknown, { min, max }: { min?: number; max?: number } = {}): number | null {
  if (v === undefined || v === null || v === "") return null;
  const n = typeof v === "number" ? v : Number(v);
  if (!Number.isFinite(n)) throw new InputError("Expected a number");
  if (min !== undefined && n < min) throw new InputError(`Must be at least ${min}`);
  if (max !== undefined && n > max) throw new InputError(`Must be at most ${max}`);
  return n;
}

export function date(v: unknown): Date | null {
  if (v === undefined || v === null || v === "") return null;
  // A bare date (from a date box) means that day here, not midnight UTC
  const m = String(v).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const d = m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : new Date(String(v));
  if (Number.isNaN(d.getTime())) throw new InputError("Expected a date");
  return d;
}

export function oneOf<T extends string>(v: unknown, allowed: readonly T[], fallback: T | null = null): T | null {
  if (v === undefined || v === null || v === "") return fallback;
  if (!allowed.includes(v as T)) throw new InputError(`Unexpected value: ${String(v)}`);
  return v as T;
}

export class InputError extends Error {}

/** Wrap a handler so InputError becomes a 400 response. */
export function handle<A extends unknown[]>(fn: (...args: A) => Promise<Response>) {
  return async (...args: A): Promise<Response> => {
    try {
      return await fn(...args);
    } catch (err) {
      if (err instanceof InputError) return bad(err.message);
      const code = (err as { code?: string })?.code;
      if (code === "P2002") return bad("That already exists", 409);
      if (code === "P2025") return notFound();
      throw err;
    }
  };
}
