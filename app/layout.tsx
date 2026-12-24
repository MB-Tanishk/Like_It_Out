import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import "@fontsource-variable/manrope";
import "@fontsource/barlow-condensed/700.css";
import { ui } from "./ui";
import { HeaderNav } from "./header-nav";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Like It Out", template: "%s | Like It Out" },
  description: "Discover and share public posts across the creator community.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="flex min-h-dvh flex-col bg-page" suppressHydrationWarning>
        <a
          className="fixed top-4 left-4 z-30 -translate-y-44 rounded-full border border-carbon bg-sunburst px-4 py-2 text-sm font-bold text-carbon focus:translate-y-0"
          href="#main-content"
        >
          Skip to content
        </a>
        <header className="sticky top-0 z-20 border-b border-carbon bg-paper">
          <div className={`${ui.container} flex min-h-[68px] items-center justify-between gap-4`}>
            <Link
              className="inline-flex items-center rounded-full border border-carbon bg-paper px-3 py-1.5 no-underline transition-colors hover:bg-sunburst"
              href="/"
            >
              <Image
                src="/likeitout-logo.png"
                alt="Like It Out"
                width={116}
                height={36}
                priority
                className="h-7 w-auto object-contain"
              />
            </Link>
            <HeaderNav />
          </div>
        </header>
        <main className="flex-1 w-full" id="main-content" tabIndex={-1}>
          {children}
        </main>
        <footer className="border-t border-carbon bg-paper">
          <div className={`${ui.container} flex flex-wrap items-center justify-between gap-4 py-5 text-sm text-carbon`}>
            <Link className="inline-flex items-center rounded-full py-0.5 no-underline" href="/">
              <Image
                src="/likeitout-logo.png"
                alt="Like It Out"
                width={92}
                height={28}
                className="h-6 w-auto object-contain"
              />
            </Link>
            <nav className="flex flex-wrap items-center gap-3" aria-label="Legal">
              <Link
                className="rounded-full border border-carbon bg-paper px-3.5 py-1.5 text-xs font-bold tracking-[0.03em] uppercase text-carbon no-underline hover:bg-sky"
                href="/privacy"
              >
                Privacy Policy
              </Link>
              <Link
                className="rounded-full border border-carbon bg-paper px-3.5 py-1.5 text-xs font-bold tracking-[0.03em] uppercase text-carbon no-underline hover:bg-lavender"
                href="/data-deletion"
              >
                Data Deletion
              </Link>
            </nav>
          </div>
        </footer>
      </body>
    </html>
  );
}
