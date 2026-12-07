export default function StaffLoading() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading">
      <div className="h-8 w-56 animate-pulse rounded-lg bg-line/60" />
      <div className="grid gap-4 sm:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-24 animate-pulse rounded-2xl bg-line/40" />
        ))}
      </div>
      <div className="h-72 animate-pulse rounded-2xl bg-line/40" />
    </div>
  );
}
