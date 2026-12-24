import { useState } from 'react';
import { Sparkles, Send, Database, AlertCircle } from 'lucide-react';
import { matchApi } from '../api/endpoints.js';
import { extractApiError } from '../api/client.js';

const SUGGESTED_QUESTIONS = [
  'Who is the top scorer?',
  'How many wickets have fallen?',
  'What is the current run rate?',
  'What happened in the last over?',
];

export function AskMatchPanel({ matchId = 'demo' }) {
  const [question, setQuestion] = useState('');
  const [history, setHistory] = useState([]);
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState(null);

  const runQuestion = async (q) => {
    const cleaned = q.trim();
    if (!cleaned || asking) return;
    setAsking(true);
    setError(null);
    setQuestion('');
    try {
      const res = await matchApi.ask(matchId, cleaned);
      setHistory((prev) => [
        {
          id: `${Date.now()}`,
          question: cleaned,
          answer: res.answer,
          source: res.source,
          scoreboard: res.facts?.scoreboard,
        },
        ...prev,
      ]);
    } catch (err) {
      setError(extractApiError(err, 'Could not answer your question right now.'));
    } finally {
      setAsking(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    runQuestion(question);
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-100 text-violet-700">
            <Sparkles className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-slate-900 sm:text-base">Ask the Match</h2>
            <p className="flex items-center gap-1 text-[11px] text-slate-500">
              <Database className="h-3 w-3 text-emerald-600" />
              Grounded strictly in live database stats
            </p>
          </div>
        </div>
      </div>

      {/* Quick suggestions */}
      <div className="mt-3 flex flex-wrap gap-1.5">
        {SUGGESTED_QUESTIONS.map((q) => (
          <button
            key={q}
            type="button"
            disabled={asking}
            onClick={() => runQuestion(q)}
            className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700 transition hover:bg-violet-50 hover:text-violet-700 disabled:opacity-50"
          >
            {q}
          </button>
        ))}
      </div>

      <form onSubmit={handleSubmit} className="mt-3 flex items-center gap-2">
        <label htmlFor={`ask-input-${matchId}`} className="sr-only">
          Ask a question about the live match
        </label>
        <input
          id={`ask-input-${matchId}`}
          type="text"
          value={question}
          maxLength={400}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask about top scorer, wickets, run rate, last over..."
          className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-violet-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-violet-500/20"
        />
        <button
          type="submit"
          disabled={asking || question.trim().length < 2}
          className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-violet-600 px-4 text-sm font-semibold text-white transition hover:bg-violet-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Send className="h-4 w-4" />
          <span className="hidden sm:inline">{asking ? 'Thinking...' : 'Ask'}</span>
        </button>
      </form>

      {error && (
        <div
          role="alert"
          className="mt-3 flex items-start gap-2 rounded-xl bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800 ring-1 ring-rose-200"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="mt-4 space-y-3">
        {asking && (
          <div className="animate-pulse rounded-xl bg-violet-50 p-3.5 text-xs text-violet-700">
            Querying verified match facts from database...
          </div>
        )}

        {history.length === 0 && !asking ? (
          <p className="rounded-xl bg-slate-50 px-4 py-5 text-center text-xs text-slate-500">
            Ask any question above. Answers are generated solely from recorded match events — zero hallucinations.
          </p>
        ) : (
          history.map((item) => (
            <div
              key={item.id}
              className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5"
            >
              <div className="flex items-start justify-between gap-2">
                <p className="text-xs font-semibold text-slate-900">Q: {item.question}</p>
                <span className="shrink-0 rounded bg-white px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 ring-1 ring-emerald-200">
                  {item.source === 'ai' ? 'AI Grounded' : 'Verified DB'}
                </span>
              </div>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-700">{item.answer}</p>
              {item.scoreboard && (
                <p className="mt-2 font-mono text-[10px] text-slate-400">
                  Snapshot: {item.scoreboard.runs}/{item.scoreboard.wickets} ({item.scoreboard.overs} ov, RR {item.scoreboard.runRate})
                </p>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
