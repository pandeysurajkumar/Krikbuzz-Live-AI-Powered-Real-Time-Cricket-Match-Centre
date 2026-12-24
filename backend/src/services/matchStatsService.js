import { Ball, Match } from '../models/index.js';
import { formatOvers, calculateRunRate, calculateRequiredRunRate } from './scoreboard.js';

/**
 * Builds verified, DB-grounded statistics for a match's active cycle and innings.
 * This is the single source of truth used by both REST endpoints and "Ask the Match".
 */
export async function computeMatchFacts(matchId) {
  const match = await Match.findOne({ matchId }).lean();
  if (!match) return null;

  const balls = await Ball.find({
    matchId: match.matchId,
    cycle: match.cycle,
    innings: match.currentInnings,
  })
    .sort({ seq: 1 })
    .lean();

  const currentInningsObj =
    match.innings.find((i) => i.inningsNumber === match.currentInnings) || match.innings[0];

  const batterMap = new Map();
  const bowlerMap = new Map();
  const overMap = new Map();

  let runs = 0;
  let wickets = 0;
  let legalBalls = 0;
  let extras = 0;
  let fours = 0;
  let sixes = 0;

  for (const ball of balls) {
    runs += ball.totalRuns;
    extras += ball.extraRuns;
    if (ball.isWicket) wickets += 1;
    if (ball.isLegal) legalBalls += 1;
    if (ball.runsOffBat === 4) fours += 1;
    if (ball.runsOffBat === 6) sixes += 1;

    // Batter stats
    if (!batterMap.has(ball.batsman)) {
      batterMap.set(ball.batsman, {
        name: ball.batsman,
        runs: 0,
        balls: 0,
        fours: 0,
        sixes: 0,
        isOut: false,
        dismissal: null,
      });
    }
    const bat = batterMap.get(ball.batsman);
    bat.runs += ball.runsOffBat;
    if (ball.eventType !== 'wide') {
      bat.balls += 1;
    }
    if (ball.runsOffBat === 4) bat.fours += 1;
    if (ball.runsOffBat === 6) bat.sixes += 1;
    if (ball.isWicket) {
      bat.isOut = true;
      bat.dismissal = `${ball.wicketType || 'out'} b ${ball.bowler}`;
    }

    // Bowler stats
    if (!bowlerMap.has(ball.bowler)) {
      bowlerMap.set(ball.bowler, {
        name: ball.bowler,
        legalBalls: 0,
        runsConceded: 0,
        wickets: 0,
        wides: 0,
        noBalls: 0,
        dots: 0,
      });
    }
    const bowl = bowlerMap.get(ball.bowler);
    bowl.runsConceded += ball.totalRuns;
    if (ball.isLegal) bowl.legalBalls += 1;
    if (ball.isWicket) bowl.wickets += 1;
    if (ball.eventType === 'wide') bowl.wides += 1;
    if (ball.eventType === 'noball') bowl.noBalls += 1;
    if (ball.eventType === 'dot') bowl.dots += 1;

    // Over breakdown
    if (!overMap.has(ball.over)) {
      overMap.set(ball.over, {
        over: ball.over,
        bowler: ball.bowler,
        totalRuns: 0,
        wickets: 0,
        legalBalls: 0,
        balls: [],
      });
    }
    const ov = overMap.get(ball.over);
    ov.totalRuns += ball.totalRuns;
    if (ball.isWicket) ov.wickets += 1;
    if (ball.isLegal) ov.legalBalls += 1;
    ov.balls.push({
      seq: ball.seq,
      overLabel: ball.overLabel,
      outcomeLabel: ball.outcomeLabel,
      eventType: ball.eventType,
      totalRuns: ball.totalRuns,
      isLegal: ball.isLegal,
      isWicket: ball.isWicket,
      batsman: ball.batsman,
      bowler: ball.bowler,
    });
  }

  const batters = [...batterMap.values()]
    .map((b) => ({
      ...b,
      strikeRate: b.balls > 0 ? Number(((b.runs * 100) / b.balls).toFixed(1)) : 0,
    }))
    .sort((a, b) => b.runs - a.runs || a.balls - b.balls);

  const bowlers = [...bowlerMap.values()]
    .map((b) => ({
      name: b.name,
      overs: formatOvers(b.legalBalls),
      legalBalls: b.legalBalls,
      runsConceded: b.runsConceded,
      wickets: b.wickets,
      wides: b.wides,
      noBalls: b.noBalls,
      dots: b.dots,
      economy: calculateRunRate(b.runsConceded, b.legalBalls),
    }))
    .sort((a, b) => b.wickets - a.wickets || a.economy - b.economy);

  const overKeys = [...overMap.keys()].sort((a, b) => a - b);
  const completedOvers = overKeys.filter((k) => overMap.get(k).legalBalls >= 6);
  const lastCompletedOver = completedOvers.length
    ? overMap.get(completedOvers[completedOvers.length - 1])
    : null;
  const activeOver = overKeys.length ? overMap.get(overKeys[overKeys.length - 1]) : null;
  const lastOver = lastCompletedOver || activeOver || null;

  const currentOverNumber = Math.floor(legalBalls / 6);
  const currentOverHasBalls = overMap.has(currentOverNumber) && overMap.get(currentOverNumber).balls.length > 0;
  // Predictions lock as soon as the first delivery of an over is bowled
  const nextPredictableOver = currentOverHasBalls ? currentOverNumber + 1 : currentOverNumber;

  const recentWickets = balls
    .filter((b) => b.isWicket)
    .slice(-5)
    .map((b) => ({
      overLabel: b.overLabel,
      batsman: b.batsman,
      bowler: b.bowler,
      wicketType: b.wicketType,
    }));

  const scoreboard = {
    innings: match.currentInnings,
    runs,
    wickets,
    legalBalls,
    extras,
    fours,
    sixes,
    overs: formatOvers(legalBalls),
    runRate: calculateRunRate(runs, legalBalls),
    target: match.target,
    requiredRunRate: calculateRequiredRunRate(match.target, runs, legalBalls, match.maxOvers),
  };

  return {
    matchId: match.matchId,
    title: match.title,
    cycle: match.cycle,
    status: match.status,
    venue: match.venue,
    battingTeam: currentInningsObj?.battingTeam || match.teams.home.name,
    bowlingTeam: currentInningsObj?.bowlingTeam || match.teams.away.name,
    scoreboard,
    totalDeliveriesInMatch: match.lastSeq,
    currentInningsDeliveries: balls.length,
    topScorer: batters[0] || null,
    topBowler: bowlers[0] || null,
    batters,
    bowlers,
    lastOver,
    currentOver: activeOver,
    nextPredictableOver,
    recentWickets,
    recentBalls: balls.slice(-12).map((b) => ({
      seq: b.seq,
      overLabel: b.overLabel,
      outcomeLabel: b.outcomeLabel,
      eventType: b.eventType,
      totalRuns: b.totalRuns,
      isWicket: b.isWicket,
      isLegal: b.isLegal,
    })),
    inningsSummary: match.innings,
    lastSeq: match.lastSeq,
  };
}
