import { NextRequest, NextResponse } from "next/server";
import { EDITOR_COOKIE, EDITOR_COOKIE_MAX_AGE, checkPassword, editorToken, isAuthEnabled, isEditor } from "@/lib/auth";

/** Whether this device is signed in. */
export async function GET() {
  return NextResponse.json({ enabled: isAuthEnabled(), editor: await isEditor() });
}

/** Sign in: { password } */
export async function POST(req: NextRequest) {
  const { password } = await req.json().catch(() => ({ password: "" }));

  if (typeof password !== "string" || !checkPassword(password)) {
    // Slow down guessing
    await new Promise((r) => setTimeout(r, 1000));
    return NextResponse.json({ error: "Incorrect password" }, { status: 401 });
  }

  const res = NextResponse.json({ ok: true });
  res.cookies.set(EDITOR_COOKIE, editorToken(), {
    httpOnly: true,
    sameSite: "lax",
    secure: req.nextUrl.protocol === "https:",
    path: "/",
    maxAge: EDITOR_COOKIE_MAX_AGE,
  });
  return res;
}

/** Sign out this device. */
export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(EDITOR_COOKIE);
  return res;
}
