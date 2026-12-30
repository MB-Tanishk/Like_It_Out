export default function WorkspaceLoading() {
  return (
    <section aria-busy="true" aria-label="Loading page" className="space-y-4">
      {/* Header row skeleton */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-line pb-4">
        <div className="space-y-2">
          <div className="skeleton-shimmer h-7 w-44 rounded-lg" />
          <div className="skeleton-shimmer h-3.5 w-72 max-w-[70vw] rounded-md" />
        </div>
        <div className="flex items-center gap-2.5">
          <div className="skeleton-shimmer h-8 w-24 rounded-full" />
          <div className="skeleton-shimmer h-9 w-28 rounded-lg" />
        </div>
      </div>

      {/* Tabs / filter bar skeleton */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="skeleton-shimmer h-9 w-24 rounded-full" />
        <div className="skeleton-shimmer h-9 w-28 rounded-full" />
        <div className="skeleton-shimmer h-9 w-24 rounded-full" />
      </div>

      {/* Content cards grid skeleton */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {Array.from({ length: 8 }).map((_, index) => (
          <div
            key={index}
            className="flex flex-col gap-3 rounded-xl border border-line bg-paper p-4"
          >
            <div className="skeleton-shimmer aspect-[4/3] w-full rounded-xl" />
            <div className="flex items-center justify-between gap-2">
              <div className="skeleton-shimmer h-5 w-20 rounded-full" />
              <div className="skeleton-shimmer h-5 w-16 rounded-full" />
            </div>
            <div className="space-y-1.5">
              <div className="skeleton-shimmer h-4 w-full rounded-md" />
              <div className="skeleton-shimmer h-3.5 w-2/3 rounded-md" />
            </div>
            <div className="mt-1 grid grid-cols-2 gap-2">
              <div className="skeleton-shimmer h-9 w-full rounded-lg" />
              <div className="skeleton-shimmer h-9 w-full rounded-lg" />
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
