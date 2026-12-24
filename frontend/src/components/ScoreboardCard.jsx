import { Trophy, Target, Activity, MapPin } from 'lucide-react';
import { LiveBadge } from './LiveBadge.jsx';
import { BallPill } from './BallPill.jsx';

export function ScoreboardCard({ match, balls = [], wsStatus = 'connected' }) {
  const stats = match?.stats;
  const scoreboard = stats?.scoreboard || {
    runs: 0,
    wickets: 0,
    overs: '0.0',
    runRate: 0,
    innings: match?.currentInnings || 1,
    target: match?.target || null,
    requiredRunRate: null,
  };

  const recentBalls = balls.slice(-12);
  const battingTeam = stats?.battingTeam || match?.teams?.home?.name || 'Batting';
  const bowlingTeam = stats?.bowlingTeam || match?.teams?.away?.name || 'Bowling';
  const latestBall = balls[balls.length - 1];

  return (
    <section
      aria-label="Live scoreboard"
      className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-pitch-950 via-pitch-900 to-slate-900 p-5 text-white shadow-xl ring-1 ring-emerald-500/20 sm:p-7"
    >
      {/* Subtle pitch lines overlay */}
      <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-emerald-500/10 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-24 -left-24 h-64 w-64 rounded-full bg-blue-500/10 blur-3xl" />

      <div className="relative flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <LiveBadge status={wsStatus} />
            <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-xs font-medium text-emerald-200">
              {match?.format || 'T20'} • Innings {scoreboard.innings}
            </span>
            {match?.cycle > 1 && (
              <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-xs font-medium text-slate-300">
                Match #{match.cycle}
              </span>
            )}
          </div>
          <h1 className="mt-2 truncate text-lg font-bold tracking-tight sm:text-xl">
            {match?.title}
          </h1>
          <p className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-300">
            <MapPin className="h-3.5 w-3.5 text-emerald-400" />
            {match?.venue}
          </p>
        </div>

        <div className="text-right">
          <div className="text-xs font-medium uppercase tracking-wider text-slate-400">
            Sequence
          </div>
          <div className="font-mono text-sm font-semibold text-emerald-300 tabular-nums">
            #{match?.lastSeq ?? 0}
          </div>
        </div>
      </div>

      {/* Main score display */}
      <div className="relative mt-5 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
            {battingTeam} batting
          </p>
          <div className="mt-1 flex items-baseline gap-3">
            <span className="font-mono text-5xl font-extrabold tracking-tight tabular-nums sm:text-6xl">
              {scoreboard.runs}
              <span className="text-emerald-400">/</span>
              {scoreboard.wickets}
            </span>
            <span className="font-mono text-xl font-semibold text-slate-300 tabular-nums sm:text-2xl">
              ({scoreboard.overs} ov)
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-400">vs {bowlingTeam}</p>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <div className="rounded-xl bg-white/5 px-3.5 py-2.5 ring-1 ring-white/10">
            <div className="flex items-center gap-1 text-[11px] font-medium uppercase tracking-wider text-slate-400">
              <Activity className="h-3 w-3 text-emerald-400" />
              CRR
            </div>
            <div className="mt-1 font-mono text-lg font-bold tabular-nums">
              {Number(scoreboard.runRate || 0).toFixed(2)}
            </div>
          </div>

          {scoreboard.target !== null && scoreboard.target !== undefined ? (
            <>
              <div className="rounded-xl bg-white/5 px-3.5 py-2.5 ring-1 ring-white/10">
                <div className="flex items-center gap-1 text-[11px] font-medium uppercase tracking-wider text-slate-400">
                  <Target className="h-3 w-3 text-amber-400" />
                  Target
                </div>
                <div className="mt-1 font-mono text-lg font-bold text-amber-300 tabular-nums">
                  {scoreboard.target}
                </div>
              </div>
              <div className="col-span-2 rounded-xl bg-white/5 px-3.5 py-2.5 ring-1 ring-white/10 sm:col-span-1">
                <div className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                  RRR
                </div>
                <div className="mt-1 font-mono text-lg font-bold text-sky-300 tabular-nums">
                  {scoreboard.requiredRunRate !== null ? Number(scoreboard.requiredRunRate).toFixed(2) : '—'}
                </div>
              </div>
            </>
          ) : (
            <div className="rounded-xl bg-white/5 px-3.5 py-2.5 ring-1 ring-white/10">
              <div className="flex items-center gap-1 text-[11px] font-medium uppercase tracking-wider text-slate-400">
                <Trophy className="h-3 w-3 text-amber-400" />
                Fours / Sixes
              </div>
              <div className="mt-1 font-mono text-lg font-bold tabular-nums">
                {scoreboard.fours ?? stats?.scoreboard?.fours ?? 0} / {scoreboard.sixes ?? stats?.scoreboard?.sixes ?? 0}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Latest delivery highlight */}
      {latestBall && (
        <div className="relative mt-5 flex items-center gap-3 rounded-xl bg-white/5 px-3.5 py-2.5 ring-1 ring-white/10">
          <BallPill ball={latestBall} size="sm" />
          <p className="min-w-0 flex-1 truncate text-xs text-slate-200 sm:text-sm">
            {latestBall.aiCommentary || latestBall.commentary}
          </p>
        </div>
      )}

      {/* Recent ball sequence */}
      <div className="relative mt-5">
        <div className="mb-2 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          <span>Recent Deliveries</span>
          <span className="font-mono">Last {recentBalls.length}</span>
        </div>
        {recentBalls.length === 0 ? (
          <p className="text-xs text-slate-400">Waiting for the opening delivery...</p>
        ) : (
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {recentBalls.map((ball) => (
              <BallPill key={ball.seq} ball={ball} />
            ))}
          </div>
        )}
      </div>

      {match?.recentResult && (
        <div className="relative mt-4 rounded-lg bg-emerald-500/15 px-3 py-2 text-xs font-medium text-emerald-200 ring-1 ring-emerald-400/25">
          {match.recentResult}
        </div>
      )}
    </section>
  );
}
