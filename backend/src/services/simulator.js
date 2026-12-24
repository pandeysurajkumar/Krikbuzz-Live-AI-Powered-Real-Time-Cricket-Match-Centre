import { Ball, Match } from '../models/index.js';
import { env } from '../config/env.js';
import { generateDeliveryEvent } from '../utils/cricketData.js';
import { formatOvers, calculateRunRate, calculateRequiredRunRate } from './scoreboard.js';
import { buildFreshInnings, ensureDemoMatch } from './seedService.js';
import { scoreCompletedOver } from './predictionService.js';
import { buildFallbackCommentary, generateBallCommentary } from './aiService.js';
import { pubsub } from './pubsub.js';
import { logger } from '../utils/logger.js';

/**
 * Per-match async queue/mutex to guarantee strictly serialized sequence allocation,
 * persistence, and ordered broadcast even under concurrent admin/timer triggers.
 */
const matchLocks = new Map();

function withMatchLock(matchId, fn) {
  const previous = matchLocks.get(matchId) || Promise.resolve();
  const next = previous.then(fn, fn);
  matchLocks.set(matchId, next.catch(() => {}));
  return next;
}

function getTeamByName(match, teamName) {
  return match.teams.home.name === teamName ? match.teams.home : match.teams.away;
}

export function serializeBall(ballDoc) {
  return {
    type: 'ball',
    matchId: ballDoc.matchId,
    seq: ballDoc.seq,
    cycle: ballDoc.cycle,
    innings: ballDoc.innings,
    over: ballDoc.over,
    ball: ballDoc.ball,
    overLabel: ballDoc.overLabel,
    legalBallInInnings: ballDoc.legalBallInInnings,
    isLegal: ballDoc.isLegal,
    eventType: ballDoc.eventType,
    outcomeLabel: ballDoc.outcomeLabel,
    runsOffBat: ballDoc.runsOffBat,
    extraRuns: ballDoc.extraRuns,
    totalRuns: ballDoc.totalRuns,
    isWicket: ballDoc.isWicket,
    wicketType: ballDoc.wicketType,
    batsman: ballDoc.batsman,
    nonStriker: ballDoc.nonStriker,
    bowler: ballDoc.bowler,
    battingTeam: ballDoc.battingTeam,
    bowlingTeam: ballDoc.bowlingTeam,
    scoreboard: ballDoc.scoreboard,
    commentary: ballDoc.commentary,
    aiCommentary: ballDoc.aiCommentary,
    commentarySource: ballDoc.commentarySource,
    timestamp: ballDoc.timestamp instanceof Date ? ballDoc.timestamp.toISOString() : ballDoc.timestamp,
  };
}

/**
 * Fire-and-forget asynchronous AI commentary generator.
 * NEVER blocks or delays ball persistence or WebSocket broadcast.
 */
function triggerAsyncAICommentary(ballDoc) {
  setImmediate(async () => {
    try {
      const { text, source } = await generateBallCommentary(ballDoc);
      await Ball.updateOne(
        { matchId: ballDoc.matchId, seq: ballDoc.seq },
        { $set: { aiCommentary: text, commentarySource: source } }
      );
      await pubsub.publish(ballDoc.matchId, {
        type: 'commentary',
        matchId: ballDoc.matchId,
        seq: ballDoc.seq,
        aiCommentary: text,
        commentarySource: source,
      });
    } catch (err) {
      logger.error('Async AI commentary pipeline error', {
        matchId: ballDoc.matchId,
        seq: ballDoc.seq,
        error: err.message,
      });
    }
  });
}

/**
 * Delivers exactly one ball for the given match:
 * 1. Serialized per match via lock
 * 2. Rolls innings/cycle cleanly if previous innings/match ended (NEVER resets seq!)
 * 3. Atomically increments match.lastSeq in MongoDB
 * 4. Persists Ball document to MongoDB FIRST
 * 5. Updates Match scoreboard snapshot in MongoDB
 * 6. Broadcasts ball message over Pub/Sub -> WebSockets
 * 7. Scores completed-over predictions (if legal ball #6 finished the over)
 * 8. Triggers non-blocking AI commentary generation
 */
export async function deliverNextBall(matchId = env.demoMatchId, options = {}) {
  return withMatchLock(matchId, async () => {
    const match = await Match.findOne({ matchId });
    if (!match) {
      throw new Error(`Match "${matchId}" not found`);
    }

    let currentInningsIdx = match.currentInnings - 1;
    let inn = match.innings[currentInningsIdx];

    // If innings already completed (or match completed), transition cleanly while preserving seq
    if (!inn || inn.isComplete || match.status === 'completed') {
      if (match.currentInnings === 1) {
        match.currentInnings = 2;
        match.target = (match.innings[0]?.runs || 0) + 1;
        match.strikerIndex = 0;
        match.nonStrikerIndex = 1;
        match.nextBatterIndex = 2;
        match.bowlerIndex = 0;
        match.status = 'live';
      } else {
        // Start a fresh cycle so demo match stays live indefinitely while keeping all historical balls and seq strictly increasing
        match.cycle += 1;
        match.currentInnings = 1;
        match.target = null;
        match.innings = buildFreshInnings(match.teams, match.cycle);
        match.strikerIndex = 0;
        match.nonStrikerIndex = 1;
        match.nextBatterIndex = 2;
        match.bowlerIndex = 0;
        match.status = 'live';
      }
      currentInningsIdx = match.currentInnings - 1;
      inn = match.innings[currentInningsIdx];
    }

    const battingTeamObj = getTeamByName(match, inn.battingTeam);
    const bowlingTeamObj = getTeamByName(match, inn.bowlingTeam);
    const squad = battingTeamObj.squad;
    const bowlers = bowlingTeamObj.bowlers?.length ? bowlingTeamObj.bowlers : bowlingTeamObj.squad;

    const batsman = squad[match.strikerIndex % squad.length];
    const nonStriker = squad[match.nonStrikerIndex % squad.length];
    const bowler = bowlers[match.bowlerIndex % bowlers.length];

    const delivery = options.forcedEvent || generateDeliveryEvent(options.rng);

    const prevLegalBalls = inn.legalBalls;
    const over = Math.floor(prevLegalBalls / 6);
    const ballSlot = (prevLegalBalls % 6) + 1;
    const overLabel = `${over}.${ballSlot}`;

    const newRuns = inn.runs + delivery.totalRuns;
    const newWickets = inn.wickets + (delivery.isWicket ? 1 : 0);
    const newLegalBalls = prevLegalBalls + (delivery.isLegal ? 1 : 0);
    const newExtras = inn.extras + delivery.extraRuns;
    const newFours = inn.fours + (delivery.runsOffBat === 4 ? 1 : 0);
    const newSixes = inn.sixes + (delivery.runsOffBat === 6 ? 1 : 0);
    const oversFormatted = formatOvers(newLegalBalls);
    const runRate = calculateRunRate(newRuns, newLegalBalls);
    const requiredRunRate = calculateRequiredRunRate(match.target, newRuns, newLegalBalls, match.maxOvers);

    const scoreboard = {
      runs: newRuns,
      wickets: newWickets,
      legalBalls: newLegalBalls,
      overs: oversFormatted,
      runRate,
      innings: match.currentInnings,
      target: match.target,
      requiredRunRate,
    };

    // Atomic sequence number allocation inside MongoDB (safe even across multiple nodes)
    const seqDoc = await Match.findOneAndUpdate(
      { matchId: match.matchId },
      { $inc: { lastSeq: 1 } },
      { new: true, projection: { lastSeq: 1 } }
    );
    const seq = seqDoc.lastSeq;

    const baseBall = {
      matchId: match.matchId,
      seq,
      cycle: match.cycle,
      innings: match.currentInnings,
      over,
      ball: ballSlot,
      overLabel,
      legalBallInInnings: newLegalBalls,
      isLegal: delivery.isLegal,
      eventType: delivery.eventType,
      outcomeLabel: delivery.outcomeLabel,
      runsOffBat: delivery.runsOffBat,
      extraRuns: delivery.extraRuns,
      totalRuns: delivery.totalRuns,
      isWicket: delivery.isWicket,
      wicketType: delivery.wicketType,
      batsman,
      nonStriker,
      bowler,
      battingTeam: inn.battingTeam,
      bowlingTeam: inn.bowlingTeam,
      scoreboard,
      timestamp: new Date(),
    };
    const fallbackCommentary = buildFallbackCommentary(baseBall);

    // CRITICAL: Persist Ball BEFORE broadcasting
    const ballDoc = await Ball.create({
      ...baseBall,
      commentary: fallbackCommentary,
      aiCommentary: null,
      commentarySource: 'pending',
    });

    // Update innings snapshot and rotation pointers
    inn.runs = newRuns;
    inn.wickets = newWickets;
    inn.legalBalls = newLegalBalls;
    inn.extras = newExtras;
    inn.fours = newFours;
    inn.sixes = newSixes;
    inn.oversFormatted = oversFormatted;
    inn.runRate = runRate;

    const overCompleted = delivery.isLegal && newLegalBalls > 0 && newLegalBalls % 6 === 0;
    const isFirstBallOfOver = prevLegalBalls % 6 === 0;

    // Strike rotation on odd runs off the bat
    if (delivery.runsOffBat % 2 === 1 && !delivery.isWicket) {
      const tmp = match.strikerIndex;
      match.strikerIndex = match.nonStrikerIndex;
      match.nonStrikerIndex = tmp;
    }

    // Bring in next batter on wicket
    if (delivery.isWicket && newWickets < match.maxWickets) {
      match.strikerIndex = match.nextBatterIndex % squad.length;
      match.nextBatterIndex += 1;
    }

    // Rotate bowler & strike at end of over
    if (overCompleted) {
      const tmp = match.strikerIndex;
      match.strikerIndex = match.nonStrikerIndex;
      match.nonStrikerIndex = tmp;
      match.bowlerIndex = (match.bowlerIndex + 1) % bowlers.length;
    }

    // Check innings / match completion
    const allOut = newWickets >= match.maxWickets;
    const oversUp = newLegalBalls >= match.maxOvers * 6;
    const targetChased = match.currentInnings === 2 && match.target !== null && newRuns >= match.target;

    if (allOut || oversUp || targetChased) {
      inn.isComplete = true;
      if (match.currentInnings === 1) {
        match.target = newRuns + 1;
        match.recentResult = `${inn.battingTeam} posted ${newRuns}/${newWickets} (${oversFormatted} ov). Target: ${match.target}.`;
      } else {
        if (targetChased) {
          const wktsLeft = match.maxWickets - newWickets;
          match.recentResult = `${inn.battingTeam} won by ${wktsLeft} wicket${wktsLeft === 1 ? '' : 's'} (Cycle #${match.cycle}).`;
        } else if (newRuns === (match.target || 0) - 1) {
          match.recentResult = `Match tied! (Cycle #${match.cycle}).`;
        } else {
          const margin = (match.target || 0) - 1 - newRuns;
          match.recentResult = `${inn.bowlingTeam} won by ${margin} run${margin === 1 ? '' : 's'} (Cycle #${match.cycle}).`;
        }
      }
    }

    match.lastSeq = seq;
    match.lastBallAt = ballDoc.timestamp;
    match.markModified('innings');
    await match.save();

    const payload = serializeBall(ballDoc);

    // Notify subscribers that predictions for this over are now locked
    if (isFirstBallOfOver) {
      await pubsub.publish(match.matchId, {
        type: 'prediction_locked',
        matchId: match.matchId,
        cycle: match.cycle,
        innings: ballDoc.innings,
        over: ballDoc.over,
      });
    }

    // Broadcast persisted ball immediately to all connected clients
    await pubsub.publish(match.matchId, payload);

    // Score completed over predictions and broadcast leaderboard update
    let scoringResult = null;
    if (overCompleted) {
      scoringResult = await scoreCompletedOver({
        matchId: match.matchId,
        cycle: ballDoc.cycle,
        innings: ballDoc.innings,
        over: ballDoc.over,
      });
    }

    // Non-blocking AI commentary generation
    if (!options.skipAI) {
      triggerAsyncAICommentary(ballDoc);
    }

    return {
      ball: payload,
      scoreboard,
      overCompleted,
      scoringResult,
      matchStatus: match.status,
      recentResult: match.recentResult,
    };
  });
}

class BallSimulator {
  constructor() {
    this.timer = null;
    this.running = false;
    this.inFlight = false;
    this.matchId = env.demoMatchId;
    this.intervalMs = env.ballIntervalMs;
  }

  async start(matchId = env.demoMatchId, intervalMs = env.ballIntervalMs) {
    if (this.running) return;
    this.matchId = matchId;
    this.intervalMs = intervalMs;
    await ensureDemoMatch(this.matchId);
    this.running = true;

    this.timer = setInterval(async () => {
      if (this.inFlight || !this.running) return;
      this.inFlight = true;
      try {
        await deliverNextBall(this.matchId);
      } catch (err) {
        logger.error('Simulator tick failed', { matchId: this.matchId, error: err.message });
      } finally {
        this.inFlight = false;
      }
    }, this.intervalMs);
    this.timer.unref?.();

    logger.info('Live ball simulator started', {
      matchId: this.matchId,
      intervalMs: this.intervalMs,
    });
  }

  stop() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.running = false;
    logger.info('Live ball simulator stopped');
  }

  getStatus() {
    return {
      running: this.running,
      matchId: this.matchId,
      intervalMs: this.intervalMs,
    };
  }
}

export const ballSimulator = new BallSimulator();
