import { useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { ExternalLink } from 'lucide-react';
import { useMatchData } from '../hooks/useMatchData.js';
import { ScoreboardCard } from '../components/ScoreboardCard.jsx';
import { CommentaryList } from '../components/CommentaryList.jsx';
import { PredictionPanel } from '../components/PredictionPanel.jsx';
import { LeaderboardTable } from '../components/LeaderboardTable.jsx';
import { ChatPanel } from '../components/ChatPanel.jsx';
import { AskMatchPanel } from '../components/AskMatchPanel.jsx';
import { MatchSkeleton } from '../components/Skeletons.jsx';
import { ErrorState } from '../components/ErrorState.jsx';

export function LiveMatchPage() {
  const { id = 'demo' } = useParams();
  const {
    match,
    balls,
    leaderboard,
    chatMessages,
    myPredictions,
    loading,
    error,
    wsStatus,
    reload,
    appendMyPrediction,
    addLocalChatMessage,
  } = useMatchData(id);

  const [rightTab, setRightTab] = useState('predict');

  if (loading) return <MatchSkeleton />;
  if (error || !match) {
    return <ErrorState message={error || 'Match not found.'} onRetry={reload} />;
  }

  return (
    <div className="space-y-5">
      <ScoreboardCard match={match} balls={balls} wsStatus={wsStatus} />

      {/* Sub-navigation pills */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {[
          { to: `/match/${id}/commentary`, label: 'Full Commentary' },
          { to: `/match/${id}/predictions`, label: 'Predictions' },
          { to: `/match/${id}/leaderboard`, label: 'Leaderboard' },
          { to: `/match/${id}/chat`, label: 'Fan Chat' },
          { to: `/match/${id}/ask`, label: 'Ask the Match' },
        ].map((link) => (
          <Link
            key={link.to}
            to={link.to}
            className="inline-flex shrink-0 items-center gap-1 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-800"
          >
            {link.label}
            <ExternalLink className="h-3 w-3 opacity-60" />
          </Link>
        ))}
      </div>

      {/* Main 2-column dashboard */}
      <div className="grid gap-5 lg:grid-cols-3">
        {/* Left: Commentary & Ask AI */}
        <div className="space-y-5 lg:col-span-2">
          <CommentaryList balls={balls} maxItems={20} />
          <AskMatchPanel matchId={id} />
        </div>

        {/* Right: Tabbed interactive rail */}
        <div className="space-y-5">
          <div className="grid grid-cols-3 rounded-xl bg-slate-200/80 p-1">
            {[
              { key: 'predict', label: 'Predict' },
              { key: 'chat', label: 'Chat' },
              { key: 'leaders', label: 'Leaders' },
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setRightTab(tab.key)}
                className={`rounded-lg py-2 text-xs font-bold transition ${
                  rightTab === tab.key
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {rightTab === 'predict' && (
            <PredictionPanel
              match={match}
              myPredictions={myPredictions}
              onSubmitted={appendMyPrediction}
            />
          )}
          {rightTab === 'chat' && (
            <ChatPanel
              matchId={id}
              messages={chatMessages}
              onLocalSend={addLocalChatMessage}
              compact
            />
          )}
          {rightTab === 'leaders' && <LeaderboardTable leaderboard={leaderboard} />}

          {/* Quick Top Performers */}
          {(match.stats?.topScorer || match.stats?.topBowler) && (
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Top Performers (Innings {match.currentInnings})
              </h3>
              <div className="mt-3 space-y-2.5 text-sm">
                {match.stats.topScorer && (
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="font-semibold text-slate-900">
                        {match.stats.topScorer.name}
                      </div>
                      <div className="text-xs text-slate-500">
                        {match.stats.topScorer.fours}×4 • {match.stats.topScorer.sixes}×6 • SR{' '}
                        {match.stats.topScorer.strikeRate}
                      </div>
                    </div>
                    <span className="font-mono font-extrabold text-emerald-700 tabular-nums">
                      {match.stats.topScorer.runs}({match.stats.topScorer.balls})
                    </span>
                  </div>
                )}
                {match.stats.topBowler && (
                  <div className="flex items-center justify-between border-t border-slate-100 pt-2.5">
                    <div>
                      <div className="font-semibold text-slate-900">
                        {match.stats.topBowler.name}
                      </div>
                      <div className="text-xs text-slate-500">
                        {match.stats.topBowler.overs} ov • Econ {match.stats.topBowler.economy}
                      </div>
                    </div>
                    <span className="font-mono font-extrabold text-rose-700 tabular-nums">
                      {match.stats.topBowler.wickets}/{match.stats.topBowler.runsConceded}
                    </span>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
