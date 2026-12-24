export default function WorkspaceLoading() {
  return (
    <section className="animate-pulse" aria-busy="true" aria-label="Loading page">
      <div className="mb-6">
        <div className="h-9 w-48 rounded-lg bg-line/70" />
        <div className="mt-2 h-4 w-72 max-w-full rounded-md bg-line/50" />
      </div>
      <div className="mb-6 h-32 rounded-2xl border border-line bg-paper p-5" />
      <div className="grid gap-3">
        <div className="h-20 rounded-2xl border border-line bg-paper" />
        <div className="h-20 rounded-2xl border border-line bg-paper" />
      </div>
    </section>
  );
}
