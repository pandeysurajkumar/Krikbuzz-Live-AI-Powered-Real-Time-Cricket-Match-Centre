import { Sparkles, Clock } from 'lucide-react';
import { BallPill } from './BallPill.jsx';

export function CommentaryList({ balls = [], maxItems = 25, showHeader = true }) {
  const ordered = [...balls].reverse().slice(0, maxItems);

  return (
    <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
      {showHeader && (
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3 sm:px-5">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-bold text-slate-900 sm:text-base">
              Ball-by-Ball Commentary
            </h2>
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
              <Sparkles className="h-3 w-3" />
              AI Enhanced
            </span>
          </div>
          <span className="font-mono text-xs text-slate-500 tabular-nums">
            {balls.length} balls
          </span>
        </div>
      )}

      {ordered.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-2 px-6 py-12 text-center">
          <Clock className="h-8 w-8 text-slate-300" />
          <p className="text-sm font-medium text-slate-600">No deliveries recorded yet</p>
          <p className="text-xs text-slate-400">
            Live commentary will stream automatically as soon as the next ball is bowled.
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-slate-100" aria-label="Ball by ball commentary feed">
          {ordered.map((ball) => {
            const isAI = ball.commentarySource === 'ai' && Boolean(ball.aiCommentary);
            const displayText = ball.aiCommentary || ball.commentary;

            return (
              <li
                key={ball.seq}
                className="animate-ball-enter flex items-start gap-3 px-4 py-3.5 transition-colors hover:bg-slate-50/70 sm:gap-4 sm:px-5"
              >
                <div className="flex shrink-0 flex-col items-center gap-1 pt-0.5">
                  <span className="font-mono text-xs font-bold text-slate-700 tabular-nums">
                    {ball.overLabel}
                  </span>
                  <BallPill ball={ball} size="sm" />
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-slate-800">
                      {ball.bowler} <span className="font-normal text-slate-400">to</span>{' '}
                      {ball.batsman}
                    </span>
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-500 tabular-nums">
                      seq #{ball.seq}
                    </span>
                    {isAI ? (
                      <span className="inline-flex items-center gap-1 rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                        <Sparkles className="h-2.5 w-2.5" />
                        AI
                      </span>
                    ) : ball.commentarySource === 'pending' ? (
                      <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-700">
                        Generating AI...
                      </span>
                    ) : null}
                  </div>

                  <p className="mt-1 text-sm leading-relaxed text-slate-700">
                    {displayText}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
