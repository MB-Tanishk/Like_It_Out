export default function ListingsLoading() {
  return (
    <section aria-busy="true" aria-label="Loading listings">
      {/* Page heading */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-line pb-5">
        <div className="space-y-2">
          <div className="skeleton-shimmer h-7 w-36 rounded-lg" />
          <div className="skeleton-shimmer h-3.5 w-80 max-w-[70vw] rounded-md" />
        </div>
        <div className="skeleton-shimmer h-8 w-24 rounded-full" />
      </div>

      {/* Underline tab bar: My listings / Instagram posts / YouTube */}
      <div className="mb-6 flex items-center gap-2 border-b border-line pb-2.5">
        <div className="skeleton-shimmer h-6 w-28 rounded-md" />
        <div className="skeleton-shimmer h-6 w-36 rounded-md" />
        <div className="skeleton-shimmer h-6 w-24 rounded-md" />
      </div>

      {/* 4-column listing cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="flex flex-col overflow-hidden rounded-xl border border-line bg-paper">
            <div className="skeleton-shimmer aspect-square w-full" />
            <div className="space-y-2.5 p-4">
              <div className="flex items-center justify-between">
                <div className="skeleton-shimmer h-5 w-16 rounded-full" />
                <div className="skeleton-shimmer h-5 w-16 rounded-full" />
              </div>
              <div className="skeleton-shimmer h-4 w-4/5 rounded-md" />
              <div className="skeleton-shimmer h-9 w-full rounded-lg" />
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
