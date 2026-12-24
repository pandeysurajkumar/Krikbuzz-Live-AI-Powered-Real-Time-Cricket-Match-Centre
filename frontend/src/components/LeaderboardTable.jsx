import { Trophy, Medal } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';

export function LeaderboardTable({ leaderboard = [] }) {
  const { user } = useAuth();

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3 sm:px-5">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-100 text-amber-700">
            <Trophy className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-slate-900 sm:text-base">Live Leaderboard</h2>
            <p className="text-xs text-slate-500">Updated after every completed over</p>
          </div>
        </div>
        <span className="font-mono text-xs text-slate-500">{leaderboard.length} fans</span>
      </div>

      {leaderboard.length === 0 ? (
        <div className="px-6 py-10 text-center">
          <Medal className="mx-auto h-8 w-8 text-slate-300" />
          <p className="mt-2 text-sm font-medium text-slate-600">No scored predictions yet</p>
          <p className="mt-0.5 text-xs text-slate-400">
            Submit a prediction for an upcoming over to claim the top spot!
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-2.5">Rank</th>
                <th className="px-4 py-2.5">Fan</th>
                <th className="px-4 py-2.5 text-right">Exact</th>
                <th className="px-4 py-2.5 text-right">Points</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {leaderboard.map((row) => {
                const isMe = user && row.userId === user.id;
                return (
                  <tr
                    key={row.userId}
                    className={`transition-colors ${
                      isMe ? 'bg-emerald-50/70' : 'hover:bg-slate-50'
                    }`}
                  >
                    <td className="px-4 py-3 font-mono font-bold tabular-nums">
                      {row.rank === 1 ? (
                        <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-amber-100 text-xs text-amber-800">
                          1
                        </span>
                      ) : row.rank === 2 ? (
                        <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-slate-200 text-xs text-slate-700">
                          2
                        </span>
                      ) : row.rank === 3 ? (
                        <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-orange-100 text-xs text-orange-800">
                          3
                        </span>
                      ) : (
                        <span className="pl-1.5 text-xs text-slate-500">{row.rank}</span>
                      )}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-900">
                      {row.name}
                      {isMe && (
                        <span className="ml-2 rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700">
                          YOU
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs text-slate-600 tabular-nums">
                      {row.exactHits}/{row.predictionsCount}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-sm font-extrabold text-emerald-700 tabular-nums">
                      {row.totalPoints}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
