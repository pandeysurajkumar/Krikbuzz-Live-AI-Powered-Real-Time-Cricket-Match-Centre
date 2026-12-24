import { useParams, Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { useMatchData } from '../hooks/useMatchData.js';
import { LiveBadge } from '../components/LiveBadge.jsx';
import { ChatPanel } from '../components/ChatPanel.jsx';
import { MatchSkeleton } from '../components/Skeletons.jsx';
import { ErrorState } from '../components/ErrorState.jsx';

export function ChatPage() {
  const { id = 'demo' } = useParams();
  const { match, chatMessages, loading, error, wsStatus, reload, addLocalChatMessage } =
    useMatchData(id);

  if (loading) return <MatchSkeleton />;
  if (error || !match) return <ErrorState message={error || 'Match not found.'} onRetry={reload} />;

  return (
    <div className="mx-auto max-w-3xl space-y-4">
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
            Live Fan Chat — {match.title}
          </h1>
        </div>
        <LiveBadge status={wsStatus} />
      </div>

      <ChatPanel matchId={id} messages={chatMessages} onLocalSend={addLocalChatMessage} />
    </div>
  );
}
