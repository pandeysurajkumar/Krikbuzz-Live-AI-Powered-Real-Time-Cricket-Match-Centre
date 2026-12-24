export function MatchSkeleton() {
  return (
    <div className="animate-pulse space-y-5" aria-busy="true" aria-label="Loading match">
      <div className="h-56 rounded-2xl bg-slate-200" />
      <div className="grid gap-5 lg:grid-cols-3">
        <div className="h-80 rounded-2xl bg-slate-200 lg:col-span-2" />
        <div className="h-80 rounded-2xl bg-slate-200" />
      </div>
    </div>
  );
}

export function CardSkeleton({ height = 'h-48' }) {
  return <div className={`animate-pulse rounded-2xl bg-slate-200 ${height}`} />;
}
