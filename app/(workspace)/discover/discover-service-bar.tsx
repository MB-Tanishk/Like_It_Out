"use client";

import { useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { PlatformIcon } from "@/app/platform-icon";

type PlatformTab = "all" | "instagram" | "youtube" | "facebook";

type DiscoverServiceBarProps = {
  activePlatform: PlatformTab;
  activeServices: string[];
  niche?: string | null;
  language?: string | null;
  children?: ReactNode;
};

function DiscoverCardsSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading posts"
      className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5"
    >
      {Array.from({ length: 10 }).map((_, i) => (
        <div key={i} className="flex flex-col gap-3 rounded-xl border border-line bg-paper p-3">
          <div className="flex items-center gap-2">
            <div className="skeleton-shimmer size-7 shrink-0 rounded-full" />
            <div className="space-y-1">
              <div className="skeleton-shimmer h-3 w-20 rounded" />
              <div className="skeleton-shimmer h-2.5 w-14 rounded" />
            </div>
          </div>
          <div className="skeleton-shimmer aspect-square w-full rounded-lg" />
          <div className="flex items-center justify-between gap-2">
            <div className="skeleton-shimmer h-4 w-16 rounded-full" />
            <div className="skeleton-shimmer h-4 w-8 rounded-full" />
          </div>
          <div className="skeleton-shimmer h-3.5 w-4/5 rounded" />
        </div>
      ))}
    </div>
  );
}

const PLATFORM_TABS: Array<{ key: PlatformTab; label: string }> = [
  { key: "all", label: "All" },
  { key: "instagram", label: "Instagram" },
  { key: "youtube", label: "YouTube" },
  { key: "facebook", label: "Facebook" },
];

const SERVICE_FILTERS: Array<{
  id: string;
  label: string;
  platforms?: Array<"instagram" | "youtube" | "facebook">;
}> = [
  { id: "all", label: "All" },
  { id: "like", label: "Like" },
  { id: "share", label: "Share" },
  { id: "comment", label: "Comment" },
  { id: "follow", label: "Follow", platforms: ["instagram", "facebook"] },
  { id: "subscribe", label: "Subscribe", platforms: ["youtube"] },
  { id: "view", label: "View" },
  { id: "save", label: "Save", platforms: ["instagram"] },
  { id: "repost", label: "Repost", platforms: ["instagram"] },
  { id: "story", label: "Story", platforms: ["instagram"] },
  { id: "combo", label: "Combo" },
];

function ServiceFilterIcon({ id }: { id: string }) {
  const cls = "size-3.5 shrink-0";
  switch (id) {
    case "like":
      return (
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={cls}>
          <path d="M12 20.5s-7.5-4.7-9.6-9.1C.8 8 2.6 4.5 6.4 4.5c2.1 0 3.7 1.1 4.6 2.5.3.4.9.4 1.2 0 .9-1.4 2.5-2.5 4.6-2.5 3.8 0 5.6 3.5 4 6.9-2.1 4.4-9.6 9.1-9.6 9.1Z" />
        </svg>
      );
    case "share":
      return (
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={cls}>
          <path d="M22 2 11 13" />
          <path d="M22 2 15 22l-4-9-9-4Z" />
        </svg>
      );
    case "comment":
      return (
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={cls}>
          <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5Z" />
        </svg>
      );
    case "follow":
      return (
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={cls}>
          <circle cx="9.5" cy="8" r="3.5" />
          <path d="M3 20a6.5 6.5 0 0 1 13 0" />
          <path d="M19 8v6M16 11h6" />
        </svg>
      );
    case "subscribe":
      return (
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={cls}>
          <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.73 21a2 2 0 0 1-3.46 0" />
        </svg>
      );
    case "view":
      return (
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={cls}>
          <path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6Z" />
          <circle cx="12" cy="12" r="2.6" />
        </svg>
      );
    case "save":
      return (
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={cls}>
          <path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4-7 4V4a1 1 0 0 1 1-1Z" />
        </svg>
      );
    case "repost":
      return (
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={cls}>
          <path d="m17 2 4 4-4 4" />
          <path d="M3 11V9a4 4 0 0 1 4-4h14" />
          <path d="m7 22-4-4 4-4" />
          <path d="M21 13v2a4 4 0 0 1-4 4H3" />
        </svg>
      );
    case "story":
      return (
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={cls}>
          <circle cx="12" cy="12" r="9" strokeDasharray="4 2.5" />
          <circle cx="12" cy="12" r="3" />
        </svg>
      );
    case "combo":
      return (
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={cls}>
          <path d="M12 2 2 7l10 5 10-5-10-5Z" />
          <path d="m2 17 10 5 10-5" />
          <path d="m2 12 10 5 10-5" />
        </svg>
      );
    default:
      return null;
  }
}

export function DiscoverServiceBar({
  activePlatform,
  activeServices,
  niche,
  language,
  children,
}: DiscoverServiceBarProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [pendingPlatform, setPendingPlatform] = useState<PlatformTab | null>(null);
  const [pendingServices, setPendingServices] = useState<string[] | null>(null);

  const displayedPlatform = isPending && pendingPlatform ? pendingPlatform : activePlatform;
  const displayedServices = isPending && pendingServices !== null ? pendingServices : activeServices;

  const visibleFilters =
    displayedPlatform === "all"
      ? SERVICE_FILTERS
      : SERVICE_FILTERS.filter((f) => !f.platforms || f.platforms.includes(displayedPlatform));

  function pushParams(nextPlatform: PlatformTab, nextServices: string[]) {
    const params = new URLSearchParams();
    if (nextPlatform !== "all") params.set("platform", nextPlatform);
    if (nextServices.length > 0) params.set("service", nextServices.join(","));
    if (niche) params.set("niche", niche);
    if (language) params.set("language", language);
    const qs = params.toString();
    setPendingPlatform(nextPlatform);
    setPendingServices(nextServices);
    startTransition(() => {
      router.push(qs ? `/discover?${qs}` : "/discover");
    });
  }

  function toggleService(id: string) {
    if (id === "all") {
      pushParams(displayedPlatform, []);
      return;
    }
    const next = displayedServices.includes(id)
      ? displayedServices.filter((s) => s !== id)
      : [...displayedServices, id];
    pushParams(displayedPlatform, next);
  }

  return (
    <div className="mb-4 space-y-3">
      {/* Platform Underline Tabs */}
      <div className="border-b border-line">
        <nav
          aria-label="Platform filter"
          className="-mb-px flex items-center gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {PLATFORM_TABS.map(({ key, label }) => {
            const isComingSoon = key === "facebook";
            const active = !isComingSoon && displayedPlatform === key;
            return (
              <button
                key={key}
                type="button"
                disabled={isComingSoon}
                onClick={() => {
                  if (!isComingSoon) pushParams(key, []);
                }}
                aria-current={active ? "page" : undefined}
                className={`inline-flex shrink-0 items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-semibold whitespace-nowrap transition-colors ${
                  isComingSoon
                    ? "cursor-not-allowed border-transparent text-muted/65"
                    : active
                      ? "cursor-pointer border-accent text-accent"
                      : "cursor-pointer border-transparent text-muted hover:text-ink"
                }`}
              >
                {key !== "all" && <PlatformIcon platform={key} size={15} />}
                <span>{label}</span>
                {isComingSoon && (
                  <span className="rounded-full bg-mist px-1.5 py-0.5 text-[10px] font-bold text-muted">
                    Coming soon
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Multi-select Service Filter Pills */}
      <div className="flex flex-wrap items-center gap-2">
        {visibleFilters.map((filter) => {
          const isAll = filter.id === "all";
          const active = isAll
            ? displayedServices.length === 0
            : displayedServices.includes(filter.id);
          return (
            <button
              key={filter.id}
              type="button"
              aria-pressed={active}
              onClick={() => toggleService(filter.id)}
              className={`inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-full border px-3.5 py-1 text-xs font-bold transition-colors ${
                active
                  ? "border-ink bg-ink text-paper"
                  : "border-line bg-paper text-ink hover:border-field-line hover:bg-page"
              }`}
            >
              {!isAll && <ServiceFilterIcon id={filter.id} />}
              <span>{filter.label}</span>
            </button>
          );
        })}
      </div>

      {children !== undefined && (
        <div className="pt-1">
          {isPending ? <DiscoverCardsSkeleton /> : children}
        </div>
      )}
    </div>
  );
}
