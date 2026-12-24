"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "@/app/ui-icon";

const items = [
  { path: "/dashboard", label: "Overview", icon: "home" },
  { path: "/discover", label: "Discover", icon: "discover" },
  { path: "/listings", label: "Listings", icon: "listings" },
  { path: "/wallet", label: "Wallet", icon: "wallet" },
  { path: "/profile", label: "Profile", icon: "profile" },
] as const;

export function WorkspaceNav() {
  const pathname = usePathname();
  return (
    <nav className="grid grid-cols-5 gap-1 md:grid-cols-1 md:gap-0.5" aria-label="Creator workspace">
      {items.map(({ path, label, icon }) => {
        const active = pathname === path;
        return (
          <Link
            key={path}
            href={path}
            aria-current={active ? "page" : undefined}
            className={`flex min-h-[44px] flex-col items-center justify-center gap-1 rounded-lg px-2 py-1.5 text-center text-[0.72rem] no-underline transition-colors motion-reduce:transition-none md:min-h-[38px] md:flex-row md:justify-start md:gap-2.5 md:px-3 md:text-left md:text-[0.86rem] ${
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
