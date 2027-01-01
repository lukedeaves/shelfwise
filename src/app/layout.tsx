import type { Metadata, Viewport } from "next";
import { Fraunces, Inter } from "next/font/google";
import Script from "next/script";
import "./globals.css";
import { Header } from "@/components/layout/header";
import { ThemeProvider, themeScript } from "home-design";
import { EditorProvider } from "@/components/auth/editor-context";
import { AppProvider } from "@/components/app-context";
import { isEditor } from "@/lib/auth";
import { getCategories, getLists } from "@/lib/categories";
import { enabledProviders } from "@/lib/lookup/providers";
import { db } from "@/lib/db";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const fraunces = Fraunces({ subsets: ["latin"], variable: "--font-fraunces", display: "swap", axes: ["SOFT", "WONK", "opsz"] });

export const metadata: Metadata = {
  title: { default: "Shelfwise", template: "%s · Shelfwise" },
  description: "Everything you own, and everything you'd like to.",
  manifest: "/manifest.json",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f6f3ef" },
    { media: "(prefers-color-scheme: dark)", color: "#100e0d" },
  ],
};

export const dynamic = "force-dynamic";

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const prisma = await db();
  const [editor, categories, lists, inboxCount] = await Promise.all([
    isEditor(),
    getCategories(),
    getLists(),
    prisma.steamGame.count({ where: { status: "pending" } }),
  ]);

  return (
    <html lang="en-GB" className={`${inter.variable} ${fraunces.variable}`} suppressHydrationWarning>
      <head>
        <Script id="theme" strategy="beforeInteractive">
          {themeScript("shelfwise-theme")}
        </Script>
      </head>
      <body className="min-h-screen font-sans">
        <div className="app-backdrop pointer-events-none fixed inset-0 -z-10" aria-hidden="true" />
        <ThemeProvider storageKey="shelfwise-theme">
          <EditorProvider isEditor={editor}>
            <AppProvider
              value={{
                categories,
                lists,
                currency: process.env.SHELFWISE_CURRENCY?.trim().toUpperCase() || "GBP",
                providers: enabledProviders(),
              }}
            >
              <Header isEditor={editor} inboxCount={inboxCount} />
              <main className="mx-auto max-w-[1600px] px-4 py-6 sm:px-6 sm:py-8">{children}</main>
            </AppProvider>
          </EditorProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
