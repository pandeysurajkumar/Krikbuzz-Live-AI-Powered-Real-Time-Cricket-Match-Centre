/**
 * Pure, deterministic cricket scoreboard calculation helpers.
 * Never depends on AI or external state.
 */

export function formatOvers(legalBalls) {
  const safeBalls = Math.max(0, Number(legalBalls) || 0);
  const completedOvers = Math.floor(safeBalls / 6);
  const remainingBalls = safeBalls % 6;
  return `${completedOvers}.${remainingBalls}`;
}

export function calculateRunRate(runs, legalBalls) {
  const safeRuns = Math.max(0, Number(runs) || 0);
  const safeBalls = Math.max(0, Number(legalBalls) || 0);
  if (safeBalls === 0) return 0;
  return Number(((safeRuns * 6) / safeBalls).toFixed(2));
}

export function calculateRequiredRunRate(target, currentRuns, legalBalls, maxOvers = 20) {
  if (target === null || target === undefined) return null;
  const runsNeeded = Math.max(0, Number(target) - (Number(currentRuns) || 0));
  if (runsNeeded === 0) return 0;
  const ballsRemaining = Math.max(0, maxOvers * 6 - (Number(legalBalls) || 0));
  if (ballsRemaining === 0) return null;
  return Number(((runsNeeded * 6) / ballsRemaining).toFixed(2));
}

export function computeScoreboardFromBalls(balls, { innings = 1, target = null, maxOvers = 20 } = {}) {
  let runs = 0;
  let wickets = 0;
  let legalBalls = 0;
  let extras = 0;
  let fours = 0;
  let sixes = 0;

  for (const ball of balls) {
    if (ball.innings !== innings) continue;
    runs += Number(ball.totalRuns ?? ((ball.runsOffBat || 0) + (ball.extraRuns || 0)));
    extras += Number(ball.extraRuns || 0);
    if (ball.isWicket) wickets += 1;
    if (ball.isLegal) legalBalls += 1;
    if (ball.runsOffBat === 4) fours += 1;
    if (ball.runsOffBat === 6) sixes += 1;
  }

  return {
    innings,
    runs,
    wickets,
    legalBalls,
    extras,
    fours,
    sixes,
    overs: formatOvers(legalBalls),
    runRate: calculateRunRate(runs, legalBalls),
    target,
    requiredRunRate: calculateRequiredRunRate(target, runs, legalBalls, maxOvers),
  };
}

export function getPredictionBucket(runs) {
  const safeRuns = Math.max(0, Number(runs) || 0);
  if (safeRuns <= 5) return '0-5';
  if (safeRuns <= 10) return '6-10';
  return '11+';
}

export const BUCKET_ORDER = ['0-5', '6-10', '11+'];

export function scorePrediction(predictedBucket, actualRuns) {
  const actualBucket = getPredictionBucket(actualRuns);
  const predIdx = BUCKET_ORDER.indexOf(predictedBucket);
  const actualIdx = BUCKET_ORDER.indexOf(actualBucket);

  if (predIdx === -1 || actualIdx === -1) {
    return { actualRuns, actualBucket, points: 0 };
  }

  const distance = Math.abs(predIdx - actualIdx);
  const points = distance === 0 ? 10 : distance === 1 ? 3 : 0;
  return { actualRuns, actualBucket, points };
}
