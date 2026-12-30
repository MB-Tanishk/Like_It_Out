export default function WalletLoading() {
  return (
    <section aria-busy="true" aria-label="Loading wallet">
      {/* Page heading */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-line pb-5">
        <div className="space-y-2">
          <div className="skeleton-shimmer h-7 w-28 rounded-lg" />
          <div className="skeleton-shimmer h-3.5 w-64 max-w-[70vw] rounded-md" />
        </div>
      </div>

      {/* Balance + stats + schedule row */}
      <div className="mb-6 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        <div className="space-y-3 rounded-xl border border-line bg-paper p-5 xl:col-span-2">
          <div className="skeleton-shimmer h-3.5 w-28 rounded-md" />
          <div className="skeleton-shimmer h-10 w-44 rounded-lg" />
        </div>
        <div className="space-y-3 rounded-xl border border-line bg-paper p-5">
          <div className="skeleton-shimmer h-3.5 w-32 rounded-md" />
          <div className="skeleton-shimmer h-8 w-20 rounded-lg" />
          <div className="skeleton-shimmer h-3 w-20 rounded-md" />
        </div>
        <div className="space-y-2 rounded-xl border border-line bg-paper p-5">
          <div className="skeleton-shimmer h-3.5 w-24 rounded-md" />
          <div className="skeleton-shimmer h-3.5 w-full rounded-md" />
          <div className="skeleton-shimmer h-3.5 w-5/6 rounded-md" />
          <div className="skeleton-shimmer h-3.5 w-4/5 rounded-md" />
        </div>
      </div>

      {/* Coin flow chart card */}
      <div className="mb-6 rounded-xl border border-line bg-paper p-5">
        <div className="mb-4 flex items-center justify-between">
          <div className="space-y-1.5">
            <div className="skeleton-shimmer h-5 w-28 rounded-md" />
            <div className="skeleton-shimmer h-3 w-56 rounded-md" />
          </div>
          <div className="skeleton-shimmer h-4 w-36 rounded-md" />
        </div>
        <div className="grid grid-cols-4 gap-3 sm:grid-cols-7">
          {Array.from({ length: 7 }).map((_, i) => (
            <div key={i} className="flex flex-col items-center gap-2">
              <div className="skeleton-shimmer h-32 w-full rounded-lg" />
              <div className="skeleton-shimmer h-3 w-10 rounded" />
            </div>
          ))}
        </div>
      </div>

      {/* Recent ledger rows */}
      <div className="space-y-2.5">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="flex items-center justify-between rounded-xl border border-line bg-paper px-5 py-4">
            <div className="space-y-1.5">
              <div className="skeleton-shimmer h-4 w-44 rounded-md" />
              <div className="skeleton-shimmer h-3 w-28 rounded-md" />
            </div>
            <div className="skeleton-shimmer h-5 w-16 rounded-full" />
          </div>
        ))}
      </div>
    </section>
  );
}
