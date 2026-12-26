export default function DiscoverLoading() {
  return (
    <section aria-busy="true" aria-label="Loading discover feed">
      {/* Header */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-4 border-b border-line pb-4">
        <div className="space-y-1.5">
          <div className="skeleton-shimmer h-7 w-40 rounded-lg" />
          <div className="skeleton-shimmer h-3.5 w-72 max-w-[70vw] rounded-md" />
        </div>
        <div className="flex items-center gap-2.5">
          <div className="skeleton-shimmer h-8 w-24 rounded-full" />
          <div className="skeleton-shimmer h-9 w-28 rounded-lg" />
        </div>
      </div>

      {/* Platform underline tabs */}
      <div className="mb-3 flex items-center gap-3 border-b border-line pb-2.5">
        <div className="skeleton-shimmer h-6 w-14 rounded-md" />
        <div className="skeleton-shimmer h-6 w-24 rounded-md" />
        <div className="skeleton-shimmer h-6 w-24 rounded-md" />
        <div className="skeleton-shimmer h-6 w-24 rounded-md" />
      </div>

      {/* Service filter pills */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {Array.from({ length: 7 }).map((_, i) => (
          <div key={i} className="skeleton-shimmer h-[34px] w-20 rounded-full" />
        ))}
      </div>

      {/* Post cards grid */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
        {Array.from({ length: 10 }).map((_, i) => (
          <div key={i} className="flex flex-col gap-3 rounded-xl border border-line bg-paper p-3">
            <div className="flex items-center gap-2">
              <div className="skeleton-shimmer size-7 rounded-full" />
              <div className="space-y-1">
                <div className="skeleton-shimmer h-3 w-20 rounded" />
                <div className="skeleton-shimmer h-2.5 w-14 rounded" />
              </div>
            </div>
            <div className="skeleton-shimmer aspect-square w-full rounded-lg" />
            <div className="skeleton-shimmer h-3.5 w-4/5 rounded" />
          </div>
        ))}
      </div>
    </section>
  );
}
