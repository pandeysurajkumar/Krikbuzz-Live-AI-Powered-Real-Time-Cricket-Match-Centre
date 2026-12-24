export function BallPill({ ball, size = 'md' }) {
  const label = ball?.outcomeLabel ?? String(ball?.totalRuns ?? '0');
  const eventType = ball?.eventType || 'dot';

  let style = 'bg-slate-200 text-slate-700 border-slate-300';
  if (eventType === 'four') {
    style = 'bg-blue-600 text-white border-blue-500 shadow-sm shadow-blue-900/20';
  } else if (eventType === 'six') {
    style = 'bg-emerald-600 text-white border-emerald-500 shadow-sm shadow-emerald-900/20';
  } else if (eventType === 'wicket') {
    style = 'bg-rose-600 text-white border-rose-500 shadow-sm shadow-rose-900/20';
  } else if (eventType === 'wide' || eventType === 'noball') {
    style = 'bg-amber-500 text-amber-950 border-amber-400';
  } else if (eventType === 'run') {
    style = 'bg-slate-800 text-white border-slate-700';
  }

  const dims =
    size === 'sm'
      ? 'h-7 min-w-7 px-1.5 text-xs'
      : 'h-9 min-w-9 px-2 text-xs sm:text-sm';

  return (
    <span
      title={ball?.overLabel ? `${ball.overLabel}: ${ball.commentary || label}` : label}
      className={`inline-flex shrink-0 items-center justify-center rounded-full border font-mono font-bold tabular-nums transition-transform hover:scale-105 ${dims} ${style}`}
    >
      {label}
    </span>
  );
}
