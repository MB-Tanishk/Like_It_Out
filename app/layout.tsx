import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import "@fontsource-variable/manrope";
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
          className="fixed top-4 left-4 z-30 -translate-y-44 rounded-lg border border-line bg-paper px-4 py-2 text-sm font-semibold text-ink shadow-sm focus:translate-y-0"
          href="#main-content"
        >
          Skip to content
        </a>
        <header className="sticky top-0 z-20 border-b border-line bg-paper/95 backdrop-blur-sm">
          <div className={`${ui.container} flex min-h-[60px] items-center justify-between gap-4`}>
            <Link className="inline-flex items-center rounded-lg py-1 no-underline" href="/">
              <Image
                src="/likeitout-logo.png"
                alt="Like It Out"
                width={112}
                height={34}
                priority
                className="h-7 w-auto object-contain"
              />
            </Link>
            <HeaderNav />
          </div>
        </header>
        <main className="w-full flex-1" id="main-content" tabIndex={-1}>
          {children}
        </main>
        <footer className="border-t border-line bg-paper">
          <div className={`${ui.container} flex flex-wrap items-center justify-between gap-4 py-4 text-xs text-muted`}>
            <Link className="inline-flex items-center rounded-lg py-0.5 no-underline" href="/">
              <Image
                src="/likeitout-logo.png"
                alt="Like It Out"
                width={88}
                height={26}
                className="h-5 w-auto object-contain opacity-85"
              />
            </Link>
            <nav className="flex flex-wrap items-center gap-4" aria-label="Legal">
              <Link className="font-medium text-muted no-underline hover:text-ink" href="/privacy">
                Privacy Policy
              </Link>
              <Link className="font-medium text-muted no-underline hover:text-ink" href="/data-deletion">
                Data Deletion
              </Link>
            </nav>
          </div>
        </footer>
      </body>
    </html>
  );
}
