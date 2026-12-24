import { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { Send, MessageSquare, ShieldCheck, AlertTriangle, Lock } from 'lucide-react';
import { matchApi } from '../api/endpoints.js';
import { extractApiError } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';

export function ChatPanel({ matchId = 'demo', messages = [], onLocalSend, compact = false }) {
  const { isAuthenticated, user } = useAuth();
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState(null);
  const endRef = useRef(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const cleaned = text.trim();
    if (!cleaned || sending) return;

    setSending(true);
    setError(null);
    try {
      const res = await matchApi.sendChat(matchId, cleaned);
      onLocalSend?.(res.message);
      setText('');
    } catch (err) {
      const status = err?.response?.status;
      if (status === 422) {
        setError(`Blocked by moderation: ${extractApiError(err, 'Inappropriate content.')}`);
      } else if (status === 429) {
        setError('Slow down! Maximum 5 messages per 10 seconds.');
      } else {
        setError(extractApiError(err, 'Failed to send message.'));
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3 sm:px-5">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-100 text-sky-700">
            <MessageSquare className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-slate-900 sm:text-base">Fan Chat</h2>
            <p className="flex items-center gap-1 text-[11px] text-slate-500">
              <ShieldCheck className="h-3 w-3 text-emerald-600" />
              AI-moderated • 5 msgs / 10s
            </p>
          </div>
        </div>
        <span className="font-mono text-xs text-slate-400">{messages.length}</span>
      </div>

      <div
        className={`flex-1 overflow-y-auto px-4 py-3 space-y-2.5 ${
          compact ? 'max-h-72 min-h-[14rem]' : 'max-h-[28rem] min-h-[20rem]'
        }`}
        aria-live="polite"
      >
        {messages.length === 0 ? (
          <div className="flex h-full min-h-[12rem] flex-col items-center justify-center text-center">
            <MessageSquare className="h-8 w-8 text-slate-200" />
            <p className="mt-2 text-sm font-medium text-slate-600">Quiet in the stands</p>
            <p className="text-xs text-slate-400">Be the first fan to cheer for your team!</p>
          </div>
        ) : (
          messages.map((msg) => {
            const isMine = user && msg.userId === user.id;
            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
              >
                <div className="mb-0.5 flex items-center gap-1.5 text-[11px] text-slate-500">
                  <span className="font-semibold text-slate-700">{msg.userName}</span>
                  {msg.userRole === 'admin' && (
                    <span className="rounded bg-slate-900 px-1 py-0.2 text-[9px] font-bold uppercase text-white">
                      Admin
                    </span>
                  )}
                  <span className="font-mono text-[10px] text-slate-400">
                    {new Date(msg.timestamp).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
                <div
                  className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-sm leading-snug ${
                    isMine
                      ? 'rounded-tr-sm bg-emerald-600 text-white'
                      : 'rounded-tl-sm bg-slate-100 text-slate-800'
                  }`}
                >
                  {msg.text}
                </div>
              </div>
            );
          })
        )}
        <div ref={endRef} />
      </div>

      <div className="border-t border-slate-100 bg-slate-50/70 p-3">
        {error && (
          <div
            role="alert"
            className="mb-2 flex items-start gap-2 rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800 ring-1 ring-rose-200"
          >
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {isAuthenticated ? (
          <form onSubmit={handleSubmit} className="flex items-center gap-2">
            <label htmlFor={`chat-input-${matchId}`} className="sr-only">
              Send a fan chat message
            </label>
            <input
              id={`chat-input-${matchId}`}
              type="text"
              value={text}
              maxLength={500}
              onChange={(e) => {
                setText(e.target.value);
                if (error) setError(null);
              }}
              placeholder="React to the match..."
              className="flex-1 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
            />
            <button
              type="submit"
              disabled={sending || !text.trim()}
              aria-label="Send message"
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        ) : (
          <div className="flex items-center justify-between gap-2 rounded-xl bg-white px-3 py-2 ring-1 ring-slate-200">
            <span className="flex items-center gap-1.5 text-xs text-slate-600">
              <Lock className="h-3.5 w-3.5 text-slate-400" />
              Login to join the fan chat
            </span>
            <Link
              to="/login"
              className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              Login
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
