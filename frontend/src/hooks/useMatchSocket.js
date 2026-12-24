import { useEffect, useRef, useState } from 'react';
import { getWsBaseUrl } from '../api/client.js';

/**
 * Reliable WebSocket hook with:
 * - Exact /ws?matchId=<id>&since=<seq> contract
 * - Automatic exponential backoff reconnect
 * - Sequence tracking for zero-gap, zero-duplicate replay
 * - Optional JWT token forwarding
 */
export function useMatchSocket({
  matchId,
  initialSeq = 0,
  enabled = true,
  token = null,
  onBall,
  onCommentary,
  onChat,
  onLeaderboard,
  onPredictionLocked,
}) {
  const [status, setStatus] = useState('connecting');
  const lastSeqRef = useRef(initialSeq);
  const callbacksRef = useRef({
    onBall,
    onCommentary,
    onChat,
    onLeaderboard,
    onPredictionLocked,
  });

  useEffect(() => {
    callbacksRef.current = {
      onBall,
      onCommentary,
      onChat,
      onLeaderboard,
      onPredictionLocked,
    };
  }, [onBall, onCommentary, onChat, onLeaderboard, onPredictionLocked]);

  useEffect(() => {
    if (initialSeq > lastSeqRef.current) {
      lastSeqRef.current = initialSeq;
    }
  }, [initialSeq]);

  useEffect(() => {
    if (!enabled || !matchId) return;

    let ws = null;
    let reconnectTimer = null;
    let closedByEffect = false;
    let attempt = 0;

    const connect = () => {
      if (closedByEffect) return;
      setStatus(attempt === 0 ? 'connecting' : 'reconnecting');

      const base = getWsBaseUrl();
      const params = new URLSearchParams({
        matchId,
        since: String(lastSeqRef.current || 0),
      });
      if (token) {
        params.set('token', token);
      }

      ws = new WebSocket(`${base}?${params.toString()}`);

      ws.onopen = () => {
        attempt = 0;
        setStatus('connected');
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (!msg || typeof msg !== 'object') return;

          if (msg.type === 'ball') {
            if (msg.seq <= lastSeqRef.current) return;
            lastSeqRef.current = msg.seq;
            callbacksRef.current.onBall?.(msg);
          } else if (msg.type === 'commentary') {
            callbacksRef.current.onCommentary?.(msg);
          } else if (msg.type === 'chat') {
            callbacksRef.current.onChat?.(msg.message);
          } else if (msg.type === 'leaderboard') {
            callbacksRef.current.onLeaderboard?.(msg);
          } else if (msg.type === 'prediction_locked') {
            callbacksRef.current.onPredictionLocked?.(msg);
          }
        } catch {
          // ignore invalid frame
        }
      };

      ws.onerror = () => {
        // onclose handles retry
      };

      ws.onclose = () => {
        if (closedByEffect) return;
        setStatus('reconnecting');
        const delay = Math.min(1000 * 2 ** Math.min(attempt, 4), 10000);
        attempt += 1;
        reconnectTimer = setTimeout(connect, delay);
      };
    };

    connect();

    return () => {
      closedByEffect = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
        ws.close();
      }
    };
  }, [matchId, enabled, token]);

  return { status, lastSeqRef };
}
