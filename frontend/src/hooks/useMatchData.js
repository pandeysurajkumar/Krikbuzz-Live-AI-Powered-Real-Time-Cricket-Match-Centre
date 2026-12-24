import { useState, useEffect, useCallback, useRef } from 'react';
import { matchApi } from '../api/endpoints.js';
import { extractApiError } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useMatchSocket } from './useMatchSocket.js';

/**
 * Combined REST bootstrap + realtime WebSocket state hook for a match.
 * Keeps scoreboard, ball history, commentary, leaderboard, chat, and prediction locks live.
 */
export function useMatchData(matchId = 'demo') {
  const { token, isAuthenticated } = useAuth();
  const [match, setMatch] = useState(null);
  const [balls, setBalls] = useState([]);
  const [leaderboard, setLeaderboard] = useState([]);
  const [chatMessages, setChatMessages] = useState([]);
  const [myPredictions, setMyPredictions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [initialSeq, setInitialSeq] = useState(0);
  const [readyForWs, setReadyForWs] = useState(false);

  const seenSeqsRef = useRef(new Set());
  const seenChatIdsRef = useRef(new Set());

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    setReadyForWs(false);
    try {
      const [matchRes, ballsRes, lbRes, chatRes] = await Promise.all([
        matchApi.get(matchId),
        matchApi.balls(matchId, 0, 500),
        matchApi.leaderboard(matchId),
        matchApi.chatHistory(matchId, 100),
      ]);

      const fetchedBalls = ballsRes.balls || [];
      seenSeqsRef.current = new Set(fetchedBalls.map((b) => b.seq));
      const maxSeq = fetchedBalls.reduce((max, b) => Math.max(max, b.seq), ballsRes.lastSeq || 0);

      const fetchedChats = chatRes.messages || [];
      seenChatIdsRef.current = new Set(fetchedChats.map((m) => m.id));

      setMatch(matchRes.match);
      setBalls(fetchedBalls);
      setLeaderboard(lbRes.leaderboard || []);
      setChatMessages(fetchedChats);
      setInitialSeq(maxSeq);

      if (isAuthenticated) {
        try {
          const predRes = await matchApi.myPredictions(matchId);
          setMyPredictions(predRes.predictions || []);
        } catch {
          setMyPredictions([]);
        }
      } else {
        setMyPredictions([]);
      }

      setReadyForWs(true);
    } catch (err) {
      setError(extractApiError(err, 'Failed to load live match data.'));
    } finally {
      setLoading(false);
    }
  }, [matchId, isAuthenticated]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const refreshStatsAndPredictions = useCallback(async () => {
    try {
      const [matchRes] = await Promise.all([matchApi.get(matchId)]);
      setMatch(matchRes.match);
      if (isAuthenticated) {
        const predRes = await matchApi.myPredictions(matchId);
        setMyPredictions(predRes.predictions || []);
      }
    } catch {
      // background refresh best-effort
    }
  }, [matchId, isAuthenticated]);

  const handleBall = useCallback(
    (ball) => {
      if (seenSeqsRef.current.has(ball.seq)) return;
      seenSeqsRef.current.add(ball.seq);

      setBalls((prev) => {
        const next = [...prev, ball];
        next.sort((a, b) => a.seq - b.seq);
        return next;
      });

      setMatch((prev) => {
        if (!prev) return prev;
        const isNewInningsOrCycle =
          ball.cycle !== prev.cycle || ball.innings !== prev.currentInnings;
        const nextOverNum = ball.over + 1;
        const nextPredictable = isNewInningsOrCycle
          ? nextOverNum
          : Math.max(prev.nextPredictableOver ?? 0, nextOverNum);
        return {
          ...prev,
          cycle: ball.cycle,
          currentInnings: ball.innings,
          lastSeq: Math.max(prev.lastSeq || 0, ball.seq),
          lastBallAt: ball.timestamp,
          nextPredictableOver: nextPredictable,
          stats: prev.stats
            ? {
                ...prev.stats,
                battingTeam: ball.battingTeam,
                bowlingTeam: ball.bowlingTeam,
                scoreboard: {
                  ...prev.stats.scoreboard,
                  ...ball.scoreboard,
                },
                nextPredictableOver: nextPredictable,
                lastSeq: Math.max(prev.stats.lastSeq || 0, ball.seq),
              }
            : prev.stats,
        };
      });

      // Keep top scorer/bowler stats synced after every wicket or completed over
      if (ball.isWicket || (ball.isLegal && ball.legalBallInInnings % 6 === 0)) {
        refreshStatsAndPredictions();
      }
    },
    [refreshStatsAndPredictions]
  );

  const handleCommentary = useCallback((evt) => {
    setBalls((prev) =>
      prev.map((b) =>
        b.seq === evt.seq
          ? { ...b, aiCommentary: evt.aiCommentary, commentarySource: evt.commentarySource }
          : b
      )
    );
  }, []);

  const handleChat = useCallback((message) => {
    if (!message || seenChatIdsRef.current.has(message.id)) return;
    seenChatIdsRef.current.add(message.id);
    setChatMessages((prev) => [...prev.slice(-199), message]);
  }, []);

  const handleLeaderboard = useCallback(
    (evt) => {
      if (Array.isArray(evt.leaderboard)) {
        setLeaderboard(evt.leaderboard);
      }
      refreshStatsAndPredictions();
    },
    [refreshStatsAndPredictions]
  );

  const handlePredictionLocked = useCallback((evt) => {
    setMatch((prev) => {
      if (!prev) return prev;
      const lockedNext = evt.over + 1;
      const isNewCycle = evt.cycle !== undefined && evt.cycle !== prev.cycle;
      return {
        ...prev,
        nextPredictableOver:
          isNewCycle || evt.innings !== prev.currentInnings
            ? lockedNext
            : Math.max(prev.nextPredictableOver ?? 0, lockedNext),
      };
    });
  }, []);

  const { status: wsStatus } = useMatchSocket({
    matchId,
    initialSeq,
    enabled: readyForWs,
    token,
    onBall: handleBall,
    onCommentary: handleCommentary,
    onChat: handleChat,
    onLeaderboard: handleLeaderboard,
    onPredictionLocked: handlePredictionLocked,
  });

  const appendMyPrediction = useCallback((prediction) => {
    setMyPredictions((prev) => [prediction, ...prev]);
  }, []);

  return {
    match,
    balls,
    leaderboard,
    chatMessages,
    myPredictions,
    loading,
    error,
    wsStatus,
    reload: loadAll,
    refreshStats: refreshStatsAndPredictions,
    appendMyPrediction,
    addLocalChatMessage: handleChat,
  };
}
