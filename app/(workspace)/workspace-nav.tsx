"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Icon } from "@/app/ui-icon";

const items = [
  { path: "/dashboard", label: "Overview", icon: "home" },
  { path: "/discover", label: "Discover", icon: "discover" },
  { path: "/videos", label: "Videos", icon: "videos" },
  { path: "/listings", label: "Listings", icon: "listings" },
  { path: "/wallet", label: "Wallet", icon: "wallet" },
  { path: "/profile", label: "Profile", icon: "profile" },
] as const;

export function WorkspaceNav() {
  const pathname = usePathname();
  const [pendingPath, setPendingPath] = useState<string | null>(null);

  useEffect(() => {
    setPendingPath(null);
  }, [pathname]);

  const activePath = pendingPath ?? pathname;

  return (
    <nav
      className="flex gap-1 overflow-x-auto [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden md:grid md:grid-cols-1 md:gap-0.5"
      aria-label="Creator workspace"
    >
      {items.map(({ path, label, icon }) => {
        const active = activePath === path;
        return (
          <Link
            key={path}
            href={path}
            onClick={() => {
              if (pathname !== path) setPendingPath(path);
            }}
            aria-current={pathname === path ? "page" : undefined}
            className={`flex min-h-[44px] shrink-0 flex-col items-center justify-center gap-1 rounded-lg px-2.5 py-1.5 text-center text-[0.72rem] whitespace-nowrap no-underline transition-colors duration-150 motion-reduce:transition-none md:min-h-[38px] md:flex-row md:justify-start md:gap-2.5 md:px-3 md:text-left md:text-[0.86rem] ${
              active
                ? "bg-lavender font-semibold text-accent"
                : "font-medium text-muted hover:bg-sky hover:text-ink"
            }`}
          >
            <Icon name={icon} size={17} />
            <span>{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
