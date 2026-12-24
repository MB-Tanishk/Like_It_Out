"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "@/app/ui-icon";

const items = [
  { path: "/dashboard", label: "Overview", icon: "home", activeBg: "bg-sunburst" },
  { path: "/discover", label: "Discover", icon: "discover", activeBg: "bg-mint" },
  { path: "/listings", label: "Listings", icon: "listings", activeBg: "bg-lavender" },
  { path: "/wallet", label: "Wallet", icon: "wallet", activeBg: "bg-sunburst" },
  { path: "/profile", label: "Profile", icon: "profile", activeBg: "bg-paper" },
] as const;

export function WorkspaceNav() {
  const pathname = usePathname();
  return (
    <nav
      className="grid grid-cols-5 gap-1.5 md:grid-cols-1 md:gap-2"
      aria-label="Creator workspace"
    >
      {items.map(({ path, label, icon, activeBg }) => {
        const active = pathname === path;
        return (
          <Link
            key={path}
            href={path}
            aria-current={active ? "page" : undefined}
            className={`flex min-h-[50px] flex-col items-center justify-center gap-1 rounded-full border px-2 py-2 text-center text-[0.72rem] tracking-[0.03em] uppercase no-underline transition-colors motion-reduce:transition-none md:min-h-[46px] md:flex-row md:justify-start md:gap-3 md:px-4 md:text-left md:text-[0.82rem] ${
              active
                ? `border-carbon ${activeBg} font-bold text-carbon`
                : "border-transparent font-bold text-carbon/75 hover:border-carbon hover:bg-paper hover:text-carbon"
            }`}
          >
            <Icon name={icon} size={18} />
            <span>{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
