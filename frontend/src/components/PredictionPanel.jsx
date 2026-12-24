import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Target, Lock, CheckCircle2, AlertCircle } from 'lucide-react';
import { matchApi } from '../api/endpoints.js';
import { extractApiError } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';

const BUCKETS = [
  { value: '0-5', label: '0–5 Runs', desc: 'Tight over / wicket' },
  { value: '6-10', label: '6–10 Runs', desc: 'Balanced over' },
  { value: '11+', label: '11+ Runs', desc: 'Big hitting over' },
];

export function PredictionPanel({ match, myPredictions = [], onSubmitted }) {
  const { isAuthenticated } = useAuth();
  const matchId = match?.matchId || 'demo';
  const currentInnings = match?.currentInnings || 1;
  const maxOvers = match?.maxOvers || 20;
  const nextOpenOver = Math.min(match?.nextPredictableOver ?? 0, maxOvers - 1);

  const [selectedOver, setSelectedOver] = useState(nextOpenOver);
  const [selectedBucket, setSelectedBucket] = useState('6-10');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState(null);

  useEffect(() => {
    setSelectedOver((prev) => (prev < nextOpenOver ? nextOpenOver : prev));
  }, [nextOpenOver]);

  const existingForSelected = myPredictions.find(
    (p) =>
      p.cycle === match?.cycle &&
      p.innings === currentInnings &&
      p.over === selectedOver
  );

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await matchApi.submitPrediction(matchId, {
        innings: currentInnings,
        over: selectedOver,
        bucket: selectedBucket,
      });
      onSubmitted?.(res.prediction);
      setFeedback({
        type: 'success',
        text: `Locked in "${selectedBucket}" for Innings ${currentInnings}, Over ${selectedOver + 1}!`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: extractApiError(err, 'Could not submit prediction.'),
      });
    } finally {
      setSubmitting(false);
    }
  };

  const availableOvers = [];
  for (let ov = nextOpenOver; ov < Math.min(nextOpenOver + 5, maxOvers); ov += 1) {
    availableOvers.push(ov);
  }

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700">
            <Target className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-slate-900 sm:text-base">Over Predictions</h2>
            <p className="text-xs text-slate-500">10 pts exact • 3 pts adjacent</p>
          </div>
        </div>
        <span className="rounded-full bg-slate-100 px-2.5 py-1 font-mono text-xs font-semibold text-slate-700">
          Innings {currentInnings}
        </span>
      </div>

      {!isAuthenticated ? (
        <div className="mt-4 rounded-xl bg-slate-50 p-4 text-center ring-1 ring-slate-200">
          <Lock className="mx-auto h-5 w-5 text-slate-400" />
          <p className="mt-1.5 text-sm font-medium text-slate-700">Sign in to make predictions</p>
          <p className="mt-0.5 text-xs text-slate-500">
            Predict total runs before each over starts and climb the leaderboard.
          </p>
          <Link
            to="/login"
            className="mt-3 inline-flex items-center rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-emerald-700"
          >
            Login to Predict
          </Link>
        </div>
      ) : availableOvers.length === 0 ? (
        <div className="mt-4 rounded-xl bg-amber-50 p-4 text-center text-sm text-amber-800">
          All overs in this innings have started. Next innings predictions will open shortly!
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label htmlFor="pred-over" className="block text-xs font-semibold text-slate-700">
              Select Upcoming Over
            </label>
            <div className="mt-1.5 flex flex-wrap gap-2" id="pred-over">
              {availableOvers.map((ov) => (
                <button
                  key={ov}
                  type="button"
                  onClick={() => {
                    setSelectedOver(ov);
                    setFeedback(null);
                  }}
                  className={`rounded-lg px-3 py-1.5 font-mono text-xs font-semibold transition ${
                    selectedOver === ov
                      ? 'bg-slate-900 text-white shadow-sm'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  Over {ov + 1}
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className="block text-xs font-semibold text-slate-700">
              Predicted Total Runs
            </span>
            <div className="mt-1.5 grid grid-cols-3 gap-2">
              {BUCKETS.map((b) => (
                <button
                  key={b.value}
                  type="button"
                  onClick={() => setSelectedBucket(b.value)}
                  className={`rounded-xl border p-2.5 text-center transition ${
                    selectedBucket === b.value
                      ? 'border-emerald-600 bg-emerald-50 text-emerald-900 ring-1 ring-emerald-600'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <div className="font-mono text-sm font-bold">{b.value}</div>
                  <div className="mt-0.5 text-[10px] text-slate-500">{b.desc}</div>
                </button>
              ))}
            </div>
          </div>

          {existingForSelected ? (
            <div className="flex items-center gap-2 rounded-xl bg-emerald-50 px-3 py-2.5 text-xs font-medium text-emerald-800 ring-1 ring-emerald-200">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
              You already predicted <strong className="font-mono">{existingForSelected.bucket}</strong> for Over {selectedOver + 1}.
            </div>
          ) : (
            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting ? 'Submitting...' : `Lock Prediction for Over ${selectedOver + 1}`}
            </button>
          )}

          {feedback && (
            <div
              role="alert"
              className={`flex items-start gap-2 rounded-xl px-3 py-2.5 text-xs font-medium ${
                feedback.type === 'success'
                  ? 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200'
                  : 'bg-rose-50 text-rose-800 ring-1 ring-rose-200'
              }`}
            >
              {feedback.type === 'success' ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              ) : (
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              )}
              <span>{feedback.text}</span>
            </div>
          )}
        </form>
      )}

      {/* User's recent predictions */}
      {isAuthenticated && myPredictions.length > 0 && (
        <div className="mt-5 border-t border-slate-100 pt-4">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Your Predictions
          </h3>
          <ul className="mt-2 space-y-1.5">
            {myPredictions.slice(0, 6).map((p) => (
              <li
                key={p.id}
                className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-xs"
              >
                <span className="font-medium text-slate-700">
                  Inn {p.innings} • Over {p.over + 1} •{' '}
                  <span className="font-mono font-bold">{p.bucket}</span>
                </span>
                {p.status === 'scored' ? (
                  <span
                    className={`rounded-full px-2 py-0.5 font-mono font-bold ${
                      p.points === 10
                        ? 'bg-emerald-100 text-emerald-800'
                        : p.points === 3
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-slate-200 text-slate-600'
                    }`}
                  >
                    +{p.points} pts ({p.actualRuns} runs)
                  </span>
                ) : (
                  <span className="rounded-full bg-blue-50 px-2 py-0.5 font-medium text-blue-700">
                    Pending
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
