import { redirect } from "next/navigation";
import { isEditor } from "@/lib/auth";
import { LoginForm, ShelfwiseLogo } from "home-design";

export const dynamic = "force-dynamic";

/** Only allow redirects to paths within this app. */
function safeNext(next: string | undefined): string {
  return next && next.startsWith("/") && !next.startsWith("//") ? next : "/";
}

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = safeNext((await searchParams).next);
  if (await isEditor()) redirect(next);
  return <LoginForm next={next} noun="Shelfwise" logo={<ShelfwiseLogo />} />;
}
