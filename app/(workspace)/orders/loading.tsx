export default function OrdersLoading() {
  return (
    <section aria-busy="true" aria-label="Loading orders">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-2">
          <div className="skeleton-shimmer h-8 w-36 rounded-lg" />
          <div className="skeleton-shimmer h-4 w-64 rounded" />
        </div>
        <div className="skeleton-shimmer h-9 w-28 rounded-full" />
      </div>
      <div className="mb-5 flex gap-4 border-b border-line pb-2.5">
        <div className="skeleton-shimmer h-5 w-24 rounded" />
        <div className="skeleton-shimmer h-5 w-20 rounded" />
        <div className="skeleton-shimmer h-5 w-24 rounded" />
      </div>
      <div className="grid gap-3">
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
    </section>
  );
}
