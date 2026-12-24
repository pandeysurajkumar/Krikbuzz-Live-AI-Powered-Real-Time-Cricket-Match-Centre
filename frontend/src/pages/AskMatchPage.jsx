import { useParams, Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { useMatchData } from '../hooks/useMatchData.js';
import { ScoreboardCard } from '../components/ScoreboardCard.jsx';
import { AskMatchPanel } from '../components/AskMatchPanel.jsx';
import { MatchSkeleton } from '../components/Skeletons.jsx';
import { ErrorState } from '../components/ErrorState.jsx';

export function AskMatchPage() {
  const { id = 'demo' } = useParams();
  const { match, balls, loading, error, wsStatus, reload } = useMatchData(id);

  if (loading) return <MatchSkeleton />;
  if (error || !match) return <ErrorState message={error || 'Match not found.'} onRetry={reload} />;

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <Link
        to={`/match/${id}`}
        className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to Live Match Centre
      </Link>

      <ScoreboardCard match={match} balls={balls} wsStatus={wsStatus} />

      <AskMatchPanel matchId={id} />

      {/* Grounded quick stats reference */}
      {(match.stats?.batters?.length > 0 || match.stats?.bowlers?.length > 0) && (
        <div className="grid gap-4 md:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <h2 className="text-sm font-bold text-slate-900">Batting Scorecard (Live DB)</h2>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="text-[10px] uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="py-1.5">Batter</th>
                    <th className="py-1.5 text-right">R</th>
                    <th className="py-1.5 text-right">B</th>
                    <th className="py-1.5 text-right">4s/6s</th>
                    <th className="py-1.5 text-right">SR</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {match.stats.batters.slice(0, 8).map((b) => (
                    <tr key={b.name}>
                      <td className="py-2 font-medium text-slate-800">{b.name}</td>
                      <td className="py-2 text-right font-mono font-bold tabular-nums">{b.runs}</td>
                      <td className="py-2 text-right font-mono text-slate-500 tabular-nums">{b.balls}</td>
                      <td className="py-2 text-right font-mono text-slate-500 tabular-nums">
                        {b.fours}/{b.sixes}
                      </td>
                      <td className="py-2 text-right font-mono text-slate-600 tabular-nums">
                        {b.strikeRate}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <h2 className="text-sm font-bold text-slate-900">Bowling Figures (Live DB)</h2>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="text-[10px] uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="py-1.5">Bowler</th>
                    <th className="py-1.5 text-right">O</th>
                    <th className="py-1.5 text-right">R</th>
                    <th className="py-1.5 text-right">W</th>
                    <th className="py-1.5 text-right">Econ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {match.stats.bowlers.slice(0, 8).map((b) => (
                    <tr key={b.name}>
                      <td className="py-2 font-medium text-slate-800">{b.name}</td>
                      <td className="py-2 text-right font-mono text-slate-500 tabular-nums">{b.overs}</td>
                      <td className="py-2 text-right font-mono text-slate-600 tabular-nums">{b.runsConceded}</td>
                      <td className="py-2 text-right font-mono font-bold text-rose-700 tabular-nums">{b.wickets}</td>
                      <td className="py-2 text-right font-mono text-slate-600 tabular-nums">{b.economy}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
