"use client";

import { useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { PlatformIcon } from "@/app/platform-icon";
import { ui } from "@/app/ui";

type TabKey = "listings" | "instagram" | "youtube" | "facebook";

type ListingsTabViewProps = {
  activeTab: TabKey;
  listingsCount: number | null;
  instagramCount: number | null;
  youtubeCount: number | null;
  facebookCount: number | null;
  refreshHref?: string | null;
  refreshLabel?: string | null;
  children: ReactNode;
};

function CardsGridSkeleton({ aspect }: { aspect: "square" | "video" }) {
  return (
    <div aria-busy="true" aria-label="Loading tab content" className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="skeleton-shimmer h-5 w-44 rounded-md" />
        <div className="skeleton-shimmer h-4 w-16 rounded-md" />
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {Array.from({ length: 8 }).map((_, i) => (
          <div
            key={i}
            className="flex flex-col overflow-hidden rounded-xl border border-line bg-paper"
          >
            <div
              className={`skeleton-shimmer w-full ${aspect === "video" ? "aspect-video" : "aspect-square"}`}
            />
            <div className="space-y-2.5 p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="skeleton-shimmer h-5 w-16 rounded-full" />
                <div className="skeleton-shimmer h-5 w-16 rounded-full" />
              </div>
              <div className="skeleton-shimmer h-4 w-4/5 rounded-md" />
              <div className="skeleton-shimmer h-9 w-full rounded-lg" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ListingsTabView({
  activeTab,
  listingsCount,
  instagramCount,
  youtubeCount,
  facebookCount,
  refreshHref,
  refreshLabel,
  children,
}: ListingsTabViewProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [pendingTab, setPendingTab] = useState<TabKey | null>(null);

  const displayedTab = isPending && pendingTab ? pendingTab : activeTab;

  function navigateTab(tab: TabKey, href: string) {
    if (tab === activeTab && href !== refreshHref) return;
    setPendingTab(tab);
    startTransition(() => {
      router.push(href);
    });
  }

  return (
    <>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-line">
        <nav className="-mb-px flex items-center gap-1" aria-label="Listings view">
          <button
            type="button"
            onClick={() => navigateTab("listings", "/listings")}
            aria-current={displayedTab === "listings" ? "page" : undefined}
            className={`inline-flex cursor-pointer items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-semibold transition-colors ${
              displayedTab === "listings"
                ? "border-accent text-accent"
                : "border-transparent text-muted hover:text-ink"
            }`}
          >
            <span>My listings</span>
            {listingsCount !== null && (
              <span className="rounded-full bg-mist px-2 py-0.5 text-[0.72rem] font-semibold tabular-nums text-ink/80">
                {listingsCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => navigateTab("instagram", "/listings?tab=instagram")}
            aria-current={displayedTab === "instagram" ? "page" : undefined}
            className={`inline-flex cursor-pointer items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-semibold transition-colors ${
              displayedTab === "instagram"
                ? "border-accent text-accent"
                : "border-transparent text-muted hover:text-ink"
            }`}
          >
            <PlatformIcon platform="instagram" size={15} />
            <span>Instagram posts</span>
            {instagramCount !== null && (
              <span className="rounded-full bg-mist px-2 py-0.5 text-[0.72rem] font-semibold tabular-nums text-ink/80">
                {instagramCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => navigateTab("youtube", "/listings?tab=youtube")}
            aria-current={displayedTab === "youtube" ? "page" : undefined}
            className={`inline-flex cursor-pointer items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-semibold transition-colors ${
              displayedTab === "youtube"
                ? "border-accent text-accent"
                : "border-transparent text-muted hover:text-ink"
            }`}
          >
            <PlatformIcon platform="youtube" size={15} />
            <span>YouTube</span>
            {youtubeCount !== null && (
              <span className="rounded-full bg-mist px-2 py-0.5 text-[0.72rem] font-semibold tabular-nums text-ink/80">
                {youtubeCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => navigateTab("facebook", "/listings?tab=facebook")}
            aria-current={displayedTab === "facebook" ? "page" : undefined}
            className={`inline-flex cursor-pointer items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-semibold transition-colors ${
              displayedTab === "facebook"
                ? "border-accent text-accent"
                : "border-transparent text-muted hover:text-ink"
            }`}
          >
            <PlatformIcon platform="facebook" size={15} />
            <span>Facebook</span>
            {facebookCount !== null && (
              <span className="rounded-full bg-mist px-2 py-0.5 text-[0.72rem] font-semibold tabular-nums text-ink/80">
                {facebookCount}
              </span>
            )}
          </button>
        </nav>

        {refreshHref && refreshLabel && !isPending && (
          <button
            type="button"
            onClick={() => navigateTab(activeTab, refreshHref)}
            className={`${ui.btnSecondary} mb-2`}
          >
            {refreshLabel}
          </button>
        )}
      </div>

      {isPending ? (
        <CardsGridSkeleton aspect={displayedTab === "youtube" ? "video" : "square"} />
      ) : (
        children
      )}
    </>
  );
}
