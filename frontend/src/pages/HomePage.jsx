import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Sparkles, Target, MessageSquare, Zap, MapPin } from 'lucide-react';
import { matchApi } from '../api/endpoints.js';
import { extractApiError } from '../api/client.js';
import { LiveBadge } from '../components/LiveBadge.jsx';
import { BallPill } from '../components/BallPill.jsx';
import { CardSkeleton } from '../components/Skeletons.jsx';
import { ErrorState } from '../components/ErrorState.jsx';

export function HomePage() {
  const [matches, setMatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadMatches = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await matchApi.list();
      setMatches(data.matches || []);
    } catch (err) {
      setError(extractApiError(err, 'Could not fetch live matches.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMatches();
    const poll = setInterval(loadMatches, 6000);
    return () => clearInterval(poll);
  }, []);

  return (
    <div className="space-y-6">
      {/* Hero */}
      <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-pitch-950 via-pitch-900 to-slate-900 px-6 py-8 text-white shadow-xl sm:px-10 sm:py-10">
        <div className="pointer-events-none absolute -right-20 -top-20 h-64 w-64 rounded-full bg-emerald-500/15 blur-3xl" />
        <div className="relative max-w-2xl">
          <div className="inline-flex items-center gap-2 rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-300 ring-1 ring-emerald-400/30">
            <Zap className="h-3.5 w-3.5" />
            Real-Time WebSocket Match Centre
          </div>
          <h1 className="mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl">
            Every Ball Live.{' '}
            <span className="text-emerald-400">Powered by AI.</span>
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-300 sm:text-base">
            Follow ball-by-ball commentary synced via WebSockets, predict over totals, chat safely with fans, and ask grounded AI questions backed by live database facts.
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link
              to="/match/demo"
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-bold text-pitch-950 shadow-sm transition hover:bg-emerald-400"
            >
              Open Live Match Centre
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              to="/match/demo/predictions"
              className="inline-flex items-center gap-2 rounded-xl bg-white/10 px-4 py-2.5 text-sm font-semibold text-white ring-1 ring-white/15 transition hover:bg-white/15"
            >
              Play Predictions
            </Link>
          </div>
        </div>
      </section>

      {/* Matches Grid */}
      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-900">Live Matches</h2>
          <span className="text-xs font-medium text-slate-500">Auto-refreshes every 6s</span>
        </div>

        {loading && matches.length === 0 ? (
          <div className="grid gap-4 md:grid-cols-2">
            <CardSkeleton height="h-52" />
          </div>
        ) : error ? (
          <ErrorState message={error} onRetry={loadMatches} />
        ) : matches.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
            No live matches available right now.
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {matches.map((match) => {
              const sb = match.scoreboard || { runs: 0, wickets: 0, overs: '0.0', runRate: 0 };
              const inn1 = match.innings?.[0];
              const inn2 = match.innings?.[1];
              return (
                <Link
                  key={match.matchId}
                  to={`/match/${match.matchId}`}
                  className="group flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-emerald-300 hover:shadow-md"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-500">
                      {match.series} • {match.format}
                    </span>
                    <LiveBadge status="connected" />
                  </div>

                  <h3 className="mt-2 text-lg font-bold text-slate-900 group-hover:text-emerald-700">
                    {match.title}
                  </h3>
                  <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-500">
                    <MapPin className="h-3.5 w-3.5" />
                    {match.venue}
                  </p>

                  <div className="mt-4 space-y-2 rounded-xl bg-slate-50 p-3.5">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold text-slate-800">
                        {inn1?.battingTeam || match.teams.home.name}
                      </span>
                      <span className="font-mono text-base font-extrabold text-slate-900 tabular-nums">
                        {inn1 ? `${inn1.runs}/${inn1.wickets}` : `${sb.runs}/${sb.wickets}`}{' '}
                        <span className="text-xs font-medium text-slate-500">
                          ({inn1?.oversFormatted || sb.overs})
                        </span>
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold text-slate-700">
                        {inn2?.battingTeam || match.teams.away.name}
                      </span>
                      <span className="font-mono text-sm font-bold text-slate-600 tabular-nums">
                        {match.currentInnings === 2 && inn2
                          ? `${inn2.runs}/${inn2.wickets} (${inn2.oversFormatted})`
                          : 'Yet to bat'}
                      </span>
                    </div>
                  </div>

                  {match.recentBalls?.length > 0 && (
                    <div className="mt-4 flex items-center gap-1.5 overflow-x-auto">
                      {match.recentBalls.slice(-6).map((b) => (
                        <BallPill key={b.seq} ball={b} size="sm" />
                      ))}
                    </div>
                  )}

                  <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs font-semibold text-emerald-700">
                    <span className="font-mono text-slate-500">
                      CRR {Number(sb.runRate || 0).toFixed(2)} • Seq #{match.lastSeq}
                    </span>
                    <span className="inline-flex items-center gap-1 group-hover:translate-x-0.5 transition-transform">
                      Watch Live <ArrowRight className="h-3.5 w-3.5" />
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>

      {/* Feature Highlights */}
      <section className="grid gap-4 sm:grid-cols-3">
        {[
          {
            icon: Sparkles,
            title: 'Grounded AI Commentary & Q&A',
            desc: 'Every delivery gets async AI commentary. Ask the Match answers exclusively from verified MongoDB stats.',
            to: '/match/demo/ask',
            color: 'bg-violet-100 text-violet-700',
          },
          {
            icon: Target,
            title: 'Over Run Predictions',
            desc: 'Predict 0–5, 6–10, or 11+ before each over begins. Earn 10 pts exact, 3 pts adjacent, updated live.',
            to: '/match/demo/predictions',
            color: 'bg-emerald-100 text-emerald-700',
          },
          {
            icon: MessageSquare,
            title: 'AI-Moderated Fan Chat',
            desc: 'Real-time match room with rate limiting (5 msgs / 10s) and instant abuse moderation.',
            to: '/match/demo/chat',
            color: 'bg-sky-100 text-sky-700',
          },
        ].map(({ icon: Icon, title, desc, to, color }) => (
          <Link
            key={title}
            to={to}
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-slate-300 hover:shadow"
          >
            <div className={`flex h-9 w-9 items-center justify-center rounded-xl ${color}`}>
              <Icon className="h-4.5 w-4.5" />
            </div>
            <h3 className="mt-3 text-sm font-bold text-slate-900">{title}</h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-500">{desc}</p>
          </Link>
        ))}
      </section>
    </div>
  );
}
