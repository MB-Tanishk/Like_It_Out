export default function ProfileLoading() {
  return (
    <section aria-busy="true" aria-label="Loading profile" className="space-y-5">
      {/* Profile hero card */}
      <div className="rounded-2xl border border-line bg-paper p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="skeleton-shimmer size-14 shrink-0 rounded-2xl" />
            <div className="space-y-2">
              <div className="skeleton-shimmer h-6 w-44 rounded-lg" />
              <div className="skeleton-shimmer h-3.5 w-56 rounded-md" />
            </div>
          </div>
          <div className="flex items-center gap-2.5">
            <div className="skeleton-shimmer h-9 w-24 rounded-xl" />
            <div className="skeleton-shimmer h-9 w-32 rounded-lg" />
          </div>
        </div>
      </div>

      {/* 2-column settings grid */}
      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,0.85fr)]">
        {/* Left: Profile details form */}
        <div className="overflow-hidden rounded-2xl border border-line bg-paper">
          <div className="space-y-1.5 border-b border-line px-6 py-4">
            <div className="skeleton-shimmer h-5 w-32 rounded-md" />
            <div className="skeleton-shimmer h-3 w-64 rounded-md" />
          </div>
          <div className="grid gap-4 p-6">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="skeleton-shimmer h-16 w-full rounded-lg" />
              <div className="skeleton-shimmer h-16 w-full rounded-lg" />
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="skeleton-shimmer h-16 w-full rounded-lg" />
              <div className="skeleton-shimmer h-16 w-full rounded-lg" />
            </div>
            <div className="skeleton-shimmer h-14 w-full rounded-xl" />
          </div>
        </div>

        {/* Right: Connected accounts + Password */}
        <div className="grid gap-5">
          <div className="overflow-hidden rounded-2xl border border-line bg-paper">
            <div className="space-y-1.5 border-b border-line px-6 py-4">
              <div className="skeleton-shimmer h-5 w-40 rounded-md" />
              <div className="skeleton-shimmer h-3 w-56 rounded-md" />
            </div>
            <div className="divide-y divide-line">
              {Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="flex items-center justify-between gap-3 px-6 py-4">
                  <div className="flex items-center gap-3">
                    <div className="skeleton-shimmer size-10 rounded-xl" />
                    <div className="space-y-1.5">
                      <div className="skeleton-shimmer h-4 w-24 rounded-md" />
                      <div className="skeleton-shimmer h-3 w-36 rounded-md" />
                    </div>
                  </div>
                  <div className="skeleton-shimmer h-9 w-24 rounded-lg" />
                </div>
              ))}
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-line bg-paper p-6 space-y-3">
            <div className="skeleton-shimmer h-5 w-36 rounded-md" />
            <div className="skeleton-shimmer h-10 w-full rounded-lg" />
            <div className="skeleton-shimmer h-10 w-full rounded-lg" />
          </div>
        </div>
      </div>
    </section>
  );
}
