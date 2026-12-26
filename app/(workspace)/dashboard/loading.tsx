export default function DashboardLoading() {
  return (
    <section aria-busy="true" aria-label="Loading overview" className="space-y-5">
      {/* Page heading */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-line pb-5">
        <div className="space-y-2">
          <div className="skeleton-shimmer h-7 w-48 rounded-lg" />
          <div className="skeleton-shimmer h-3.5 w-72 max-w-[70vw] rounded-md" />
        </div>
        <div className="flex items-center gap-2.5">
          <div className="skeleton-shimmer h-9 w-28 rounded-lg" />
          <div className="skeleton-shimmer h-9 w-28 rounded-lg" />
        </div>
      </div>

      {/* 4-column KPI grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="flex flex-col justify-between gap-4 rounded-xl border border-line bg-paper p-5">
            <div className="skeleton-shimmer h-3.5 w-28 rounded-md" />
            <div className="skeleton-shimmer h-8 w-24 rounded-lg" />
            <div className="skeleton-shimmer h-3.5 w-20 rounded-md" />
          </div>
        ))}
      </div>

      {/* Onboarding / secondary cards */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="space-y-3 rounded-xl border border-line bg-paper p-5">
          <div className="skeleton-shimmer h-5 w-40 rounded-md" />
          <div className="skeleton-shimmer h-3.5 w-full rounded-md" />
          <div className="skeleton-shimmer h-3.5 w-4/5 rounded-md" />
          <div className="skeleton-shimmer mt-2 h-9 w-36 rounded-lg" />
        </div>
        <div className="space-y-3 rounded-xl border border-line bg-paper p-5">
          <div className="skeleton-shimmer h-5 w-36 rounded-md" />
          <div className="skeleton-shimmer h-12 w-full rounded-lg" />
          <div className="skeleton-shimmer h-12 w-full rounded-lg" />
        </div>
      </div>
    </section>
  );
}
