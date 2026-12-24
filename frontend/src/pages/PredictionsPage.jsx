import { useParams, Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { useMatchData } from '../hooks/useMatchData.js';
import { PredictionPanel } from '../components/PredictionPanel.jsx';
import { LeaderboardTable } from '../components/LeaderboardTable.jsx';
import { ScoreboardCard } from '../components/ScoreboardCard.jsx';
import { MatchSkeleton } from '../components/Skeletons.jsx';
import { ErrorState } from '../components/ErrorState.jsx';

export function PredictionsPage() {
  const { id = 'demo' } = useParams();
  const {
    match,
    balls,
    leaderboard,
    myPredictions,
    loading,
    error,
    wsStatus,
    reload,
    appendMyPrediction,
  } = useMatchData(id);

  if (loading) return <MatchSkeleton />;
  if (error || !match) return <ErrorState message={error || 'Match not found.'} onRetry={reload} />;

  return (
    <div className="space-y-5">
      <Link
        to={`/match/${id}`}
        className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to Live Match Centre
      </Link>

      <ScoreboardCard match={match} balls={balls} wsStatus={wsStatus} />

      <div className="grid gap-5 lg:grid-cols-2">
        <PredictionPanel
          match={match}
          myPredictions={myPredictions}
          onSubmitted={appendMyPrediction}
        />
        <LeaderboardTable leaderboard={leaderboard} />
      </div>
    </div>
  );
}
