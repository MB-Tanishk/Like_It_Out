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
<<<<<<< Updated upstream
    <html lang="en" suppressHydrationWarning>
      <body className="flex min-h-dvh flex-col">
=======
    <html lang="en">
      <body className="flex min-h-dvh flex-col" suppressHydrationWarning>
>>>>>>> Stashed changes
        <a
          className="fixed top-4 left-4 z-30 -translate-y-44 rounded-[10px] border border-field-line bg-paper px-4 py-2.5 text-sm font-bold text-ink focus:translate-y-0"
          href="#main-content"
        >
          Skip to content
        </a>
        <header className="sticky top-0 z-20 border-b border-line bg-paper/95 backdrop-blur-sm">
          <div className={`${ui.container} flex min-h-16 items-center justify-between gap-4`}>
            <Link className="inline-flex items-center rounded-lg py-1 no-underline" href="/">
              <Image
                src="/likeitout-logo.png"
                alt="Like It Out"
                width={120}
                height={40}
                priority
                className="h-9 w-auto object-contain"
              />
            </Link>
            <HeaderNav />
          </div>
        </header>
        <main className={`${ui.container} flex-1`} id="main-content" tabIndex={-1}>
          {children}
        </main>
        <footer className="mt-12 border-t border-line bg-paper">
          <div className={`${ui.container} flex flex-wrap items-center justify-between gap-4 py-5 text-sm text-muted`}>
            <Link className="inline-flex items-center rounded-lg py-0.5 no-underline" href="/">
              <Image
                src="/likeitout-logo.png"
                alt="Like It Out"
                width={96}
                height={32}
                className="h-7 w-auto object-contain"
              />
            </Link>
            <nav className="flex flex-wrap items-center gap-5" aria-label="Legal">
              <Link className="font-semibold text-muted no-underline hover:text-ink hover:underline" href="/privacy">
                Privacy Policy
              </Link>
              <Link className="font-semibold text-muted no-underline hover:text-ink hover:underline" href="/data-deletion">
                Data Deletion
              </Link>
            </nav>
          </div>
        </footer>
      </body>
    </html>
  );
}
