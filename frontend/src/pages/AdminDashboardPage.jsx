import { useEffect, useState, useCallback } from 'react';
import {
  Shield,
  Zap,
  Users,
  Database,
  Sparkles,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { matchApi } from '../api/endpoints.js';
import { extractApiError } from '../api/client.js';
import { BallPill } from '../components/BallPill.jsx';
import { CardSkeleton } from '../components/Skeletons.jsx';
import { ErrorState } from '../components/ErrorState.jsx';

export function AdminDashboardPage() {
  const [status, setStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [triggering, setTriggering] = useState(false);
  const [recentSimulated, setRecentSimulated] = useState([]);
  const [feedback, setFeedback] = useState(null);

  const loadStatus = useCallback(async () => {
    try {
      const data = await matchApi.adminStatus();
      setStatus(data);
      setError(null);
    } catch (err) {
      setError(extractApiError(err, 'Failed to fetch admin status.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStatus();
    const timer = setInterval(loadStatus, 4000);
    return () => clearInterval(timer);
  }, [loadStatus]);

  const triggerDelivery = async (matchId = 'demo', preset = null) => {
    setTriggering(true);
    setFeedback(null);
    try {
      const res = await matchApi.simulate(matchId, preset);
      setRecentSimulated((prev) => [res.ball, ...prev].slice(0, 10));
      setFeedback({
        type: 'success',
        text: `Delivered seq #${res.ball.seq} (${res.ball.overLabel}: ${res.ball.outcomeLabel}) — Score: ${res.scoreboard.runs}/${res.scoreboard.wickets}`,
      });
      await loadStatus();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: extractApiError(err, 'Manual simulation failed.'),
      });
    } finally {
      setTriggering(false);
    }
  };

  if (loading && !status) {
    return (
      <div className="space-y-4">
        <CardSkeleton height="h-32" />
        <CardSkeleton height="h-64" />
      </div>
    );
  }
  if (error && !status) return <ErrorState message={error} onRetry={loadStatus} />;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
            <Shield className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-extrabold text-slate-900 sm:text-2xl">
              Admin Match Control
            </h1>
            <p className="text-xs text-slate-500">
              Server-verified admin console • Manual simulation & live telemetry
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={loadStatus}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh
        </button>
      </div>

      {/* Telemetry Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
            <Zap className="h-4 w-4 text-emerald-600" />
            Simulator
          </div>
          <div className="mt-2 text-lg font-extrabold text-slate-900">
            {status?.simulator?.running ? 'Running' : 'Stopped'}
          </div>
          <div className="mt-0.5 font-mono text-xs text-slate-500">
            Interval: {status?.simulator?.intervalMs}ms
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
            <Users className="h-4 w-4 text-sky-600" />
            WS Clients
          </div>
          <div className="mt-2 font-mono text-2xl font-extrabold text-slate-900 tabular-nums">
            {status?.websocket?.totalConnections ?? 0}
          </div>
          <div className="mt-0.5 text-xs text-slate-500">Active live sockets</div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
            <Database className="h-4 w-4 text-indigo-600" />
            Persisted Balls
          </div>
          <div className="mt-2 font-mono text-2xl font-extrabold text-slate-900 tabular-nums">
            {status?.totalBallsPersisted ?? 0}
          </div>
          <div className="mt-0.5 text-xs text-slate-500">Stored permanently in MongoDB</div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
            <Sparkles className="h-4 w-4 text-violet-600" />
            AI Provider
          </div>
          <div className="mt-2 text-lg font-extrabold capitalize text-slate-900">
            {status?.ai?.provider || 'fallback'}
          </div>
          <div className="mt-0.5 truncate font-mono text-xs text-slate-500">
            {status?.ai?.model}
          </div>
        </div>
      </div>

      {/* Manual Simulation Controls */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-base font-bold text-slate-900">Manual Ball Trigger (demo)</h2>
        <p className="mt-0.5 text-xs text-slate-500">
          Executes <code className="rounded bg-slate-100 px-1 py-0.5 font-mono">POST /api/matches/demo/simulate</code> (admin-only). Persists to DB before broadcasting to all connected fans.
        </p>

        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            disabled={triggering}
            onClick={() => triggerDelivery('demo')}
            className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-60"
          >
            {triggering ? 'Delivering...' : 'Deliver Random Ball'}
          </button>
          <button
            type="button"
            disabled={triggering}
            onClick={() =>
              triggerDelivery('demo', {
                eventType: 'four',
                outcomeLabel: '4',
                runsOffBat: 4,
                extraRuns: 0,
                totalRuns: 4,
                isLegal: true,
                isWicket: false,
              })
            }
            className="rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-blue-700 disabled:opacity-60"
          >
            Trigger FOUR (4)
          </button>
          <button
            type="button"
            disabled={triggering}
            onClick={() =>
              triggerDelivery('demo', {
                eventType: 'six',
                outcomeLabel: '6',
                runsOffBat: 6,
                extraRuns: 0,
                totalRuns: 6,
                isLegal: true,
                isWicket: false,
              })
            }
            className="rounded-xl bg-emerald-800 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-emerald-900 disabled:opacity-60"
          >
            Trigger SIX (6)
          </button>
          <button
            type="button"
            disabled={triggering}
            onClick={() =>
              triggerDelivery('demo', {
                eventType: 'wicket',
                outcomeLabel: 'W',
                runsOffBat: 0,
                extraRuns: 0,
                totalRuns: 0,
                isLegal: true,
                isWicket: true,
                wicketType: 'bowled',
              })
            }
            className="rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-rose-700 disabled:opacity-60"
          >
            Trigger WICKET (W)
          </button>
          <button
            type="button"
            disabled={triggering}
            onClick={() =>
              triggerDelivery('demo', {
                eventType: 'wide',
                outcomeLabel: 'Wd',
                runsOffBat: 0,
                extraRuns: 1,
                totalRuns: 1,
                isLegal: false,
                isWicket: false,
              })
            }
            className="rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-bold text-amber-950 transition hover:bg-amber-600 disabled:opacity-60"
          >
            Trigger Wide (Wd)
          </button>
        </div>

        {feedback && (
          <div
            role="alert"
            className={`mt-4 flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-xs font-medium ${
              feedback.type === 'success'
                ? 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200'
                : 'bg-rose-50 text-rose-800 ring-1 ring-rose-200'
            }`}
          >
            {feedback.type === 'success' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}

        {recentSimulated.length > 0 && (
          <div className="mt-5 border-t border-slate-100 pt-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Recent Manual Deliveries
            </h3>
            <ul className="mt-2 space-y-2">
              {recentSimulated.map((ball) => (
                <li
                  key={ball.seq}
                  className="flex items-center gap-3 rounded-lg bg-slate-50 px-3 py-2 text-xs"
                >
                  <BallPill ball={ball} size="sm" />
                  <span className="font-mono font-bold text-slate-700">#{ball.seq}</span>
                  <span className="font-mono text-slate-500">{ball.overLabel}</span>
                  <span className="truncate text-slate-700">{ball.commentary}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
