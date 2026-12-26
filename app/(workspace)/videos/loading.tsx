export default function VideosLoading() {
  return (
    <section aria-busy="true" aria-label="Loading videos">
      {/* Compact heading */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-4 border-b border-line pb-3">
        <div className="space-y-1.5">
          <div className="skeleton-shimmer h-7 w-28 rounded-lg" />
          <div className="skeleton-shimmer h-3.5 w-64 max-w-[70vw] rounded-md" />
        </div>
        <div className="flex items-center gap-2.5">
          <div className="skeleton-shimmer h-8 w-24 rounded-full" />
          <div className="skeleton-shimmer h-9 w-28 rounded-lg" />
        </div>
      </div>

      {/* Centered 9:16 Reel player + right action rail */}
      <div className="mx-auto flex w-full max-w-[460px] items-end justify-center gap-3 py-2">
        <div className="relative aspect-[9/16] max-h-[calc(100dvh-210px)] w-full max-w-[380px] overflow-hidden rounded-2xl border border-line bg-paper">
          <div className="skeleton-shimmer h-full w-full" />
          <div className="absolute inset-x-4 bottom-4 space-y-2">
            <div className="h-3.5 w-32 rounded-full bg-white/60" />
            <div className="h-3 w-48 rounded-full bg-white/50" />
          </div>
        </div>

        {/* Right-side floating action rail */}
        <div className="flex shrink-0 flex-col items-center gap-4 pb-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="flex flex-col items-center gap-1.5">
              <div className="skeleton-shimmer size-11 rounded-full" />
              {i < 3 && <div className="skeleton-shimmer h-2.5 w-5 rounded" />}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
