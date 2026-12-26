"use client";

import { useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";

export type OrderTab = "all" | "active" | "completed";

function OrdersListSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading orders" className="grid gap-3">
      {Array.from({ length: 4 }).map((_, i) => (
        <div key={i} className="flex flex-wrap items-center gap-4 rounded-2xl border border-line bg-paper p-4">
          <div className="skeleton-shimmer size-14 shrink-0 rounded-xl" />
          <div className="min-w-[180px] flex-1 space-y-2">
            <div className="skeleton-shimmer h-4 w-56 rounded" />
            <div className="skeleton-shimmer h-3 w-36 rounded" />
            <div className="skeleton-shimmer h-2 w-full max-w-[260px] rounded-full" />
          </div>
          <div className="flex items-center gap-3">
            <div className="skeleton-shimmer h-6 w-20 rounded-full" />
            <div className="skeleton-shimmer h-6 w-16 rounded-full" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function OrdersTabs({
  activeTab,
  counts,
  children,
}: {
  activeTab: OrderTab;
  counts: { all: number; active: number; completed: number };
  children: ReactNode;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [pendingTab, setPendingTab] = useState<OrderTab | null>(null);

  const displayedTab = isPending && pendingTab ? pendingTab : activeTab;

  const tabs: Array<{ key: OrderTab; label: string; count: number }> = [
    { key: "all", label: "All orders", count: counts.all },
    { key: "active", label: "Active", count: counts.active },
    { key: "completed", label: "Completed", count: counts.completed },
  ];

  function selectTab(next: OrderTab) {
    if (next === displayedTab) return;
    setPendingTab(next);
    startTransition(() => {
      router.push(next === "all" ? "/orders" : `/orders?tab=${next}`);
    });
  }

  return (
    <div className="space-y-4">
      <div className="border-b border-line">
        <nav
          aria-label="Order status filter"
          className="-mb-px flex items-center gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {tabs.map((tab) => {
            const active = displayedTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                aria-current={active ? "page" : undefined}
                onClick={() => selectTab(tab.key)}
                className={`inline-flex shrink-0 cursor-pointer items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-semibold whitespace-nowrap transition-colors ${
                  active
                    ? "border-accent text-accent"
                    : "border-transparent text-muted hover:text-ink"
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[11px] font-bold tabular-nums ${
                    active ? "bg-lavender text-accent" : "bg-page text-muted"
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </nav>
      </div>

      {isPending ? <OrdersListSkeleton /> : children}
    </div>
  );
}
