"use client";

import Link from "next/link";
import { useState } from "react";
import { signOut } from "@/app/sign-in/actions";
import { Icon } from "@/app/ui-icon";

function initialsOf(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "U";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export function SidebarProfileMenu({
  displayName,
  subtitle,
}: {
  displayName: string;
  subtitle: string | null;
}) {
  const [open, setOpen] = useState(false);

  return (
    <div
      className="relative"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      {/* Hover / Click Popover Menu */}
      <div
        role="menu"
        aria-label="Account actions"
        className={`absolute right-0 bottom-full left-0 z-40 pb-2 transition-all duration-150 ${
          open
            ? "pointer-events-auto translate-y-0 opacity-100"
            : "pointer-events-none translate-y-1 opacity-0"
        }`}
      >
        <div className="overflow-hidden rounded-xl border border-line bg-paper p-1.5 shadow-[0_12px_32px_rgba(15,23,42,0.12)]">
          <Link
            href="/profile"
            role="menuitem"
            onClick={() => setOpen(false)}
            className="flex min-h-[38px] items-center gap-2.5 rounded-lg px-3 text-[0.84rem] font-semibold text-ink no-underline transition-colors hover:bg-page"
          >
            <Icon name="profile" size={16} />
            <span>Profile</span>
          </Link>
          <div className="my-1 border-t border-line" />
          <form action={signOut}>
            <button
              type="submit"
              role="menuitem"
              className="flex min-h-[38px] w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 text-left text-[0.84rem] font-semibold text-error transition-colors hover:bg-error-wash"
            >
              <Icon name="logout" size={16} />
              <span>Sign out</span>
            </button>
          </form>
        </div>
      </div>

      {/* Trigger Row */}
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="menu"
        className={`flex w-full cursor-pointer items-center gap-2.5 rounded-xl border px-2.5 py-2 text-left transition-colors ${
          open
            ? "border-line bg-page"
            : "border-transparent bg-transparent hover:border-line hover:bg-page"
        }`}
      >
        <div
          aria-hidden="true"
          className="flex size-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-indigo-100 via-sky to-violet-100 text-[0.7rem] font-bold text-ink ring-1 ring-line"
        >
          {initialsOf(displayName)}
        </div>
        <div className="min-w-0 flex-1">
          <p className="m-0 truncate text-[0.84rem] font-bold leading-tight text-ink">
            {displayName}
          </p>
          {subtitle && (
            <p className="m-0 mt-0.5 truncate text-[0.72rem] font-medium leading-tight text-muted">
              {subtitle}
            </p>
          )}
        </div>
        <svg
          aria-hidden="true"
          viewBox="0 0 20 20"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={`size-4 shrink-0 text-muted transition-transform duration-150 ${
            open ? "rotate-180" : ""
          }`}
        >
          <path d="m6 12 4-4 4 4" />
        </svg>
      </button>
    </div>
  );
}
