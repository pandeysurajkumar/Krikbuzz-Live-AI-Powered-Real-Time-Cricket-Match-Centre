import { useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { useMatchData } from '../hooks/useMatchData.js';
import { LiveBadge } from '../components/LiveBadge.jsx';
import { CommentaryList } from '../components/CommentaryList.jsx';
import { MatchSkeleton } from '../components/Skeletons.jsx';
import { ErrorState } from '../components/ErrorState.jsx';

export function CommentaryPage() {
  const { id = 'demo' } = useParams();
  const { match, balls, loading, error, wsStatus, reload } = useMatchData(id);
  const [filter, setFilter] = useState('all');

  if (loading) return <MatchSkeleton />;
  if (error || !match) return <ErrorState message={error || 'Match not found.'} onRetry={reload} />;

  const filtered = balls.filter((b) => {
    if (filter === 'boundaries') return b.eventType === 'four' || b.eventType === 'six';
    if (filter === 'wickets') return b.isWicket;
    if (filter === 'extras') return b.eventType === 'wide' || b.eventType === 'noball';
    return true;
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            to={`/match/${id}`}
            className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Live Match Centre
          </Link>
          <h1 className="mt-1 text-xl font-extrabold text-slate-900 sm:text-2xl">
            Ball-by-Ball Commentary — {match.title}
          </h1>
        </div>
        <LiveBadge status={wsStatus} />
      </div>

      <div className="flex flex-wrap gap-2">
        {[
          { key: 'all', label: `All (${balls.length})` },
          { key: 'boundaries', label: '4s & 6s' },
          { key: 'wickets', label: 'Wickets' },
          { key: 'extras', label: 'Extras' },
        ].map((f) => (
          <button
            key={f.key}
            type="button"
            onClick={() => setFilter(f.key)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
              filter === f.key
                ? 'bg-slate-900 text-white'
                : 'bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      <CommentaryList balls={filtered} maxItems={500} showHeader={false} />
    </div>
  );
}
