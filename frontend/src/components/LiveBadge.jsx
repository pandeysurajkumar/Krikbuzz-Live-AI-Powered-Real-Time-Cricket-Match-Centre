import { Radio, WifiOff, RefreshCw } from 'lucide-react';

export function LiveBadge({ status = 'connected', label = 'LIVE' }) {
  if (status === 'reconnecting' || status === 'connecting') {
    return (
      <span
        className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 px-2.5 py-1 text-xs font-bold tracking-wider text-amber-300 ring-1 ring-amber-400/30"
        role="status"
      >
        <RefreshCw className="h-3 w-3 animate-spin" />
        {status === 'connecting' ? 'SYNCING' : 'RECONNECTING'}
      </span>
    );
  }

  if (status === 'offline') {
    return (
      <span
        className="inline-flex items-center gap-1.5 rounded-full bg-slate-500/20 px-2.5 py-1 text-xs font-bold tracking-wider text-slate-300 ring-1 ring-slate-400/30"
        role="status"
      >
        <WifiOff className="h-3 w-3" />
        OFFLINE
      </span>
    );
  }

  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full bg-rose-500/20 px-2.5 py-1 text-xs font-bold tracking-wider text-rose-300 ring-1 ring-rose-400/40"
      role="status"
    >
      <span className="h-2 w-2 rounded-full bg-rose-400 animate-live-dot" />
      <Radio className="h-3 w-3 hidden sm:inline" />
      {label}
    </span>
  );
}
