import mongoose from 'mongoose';
import { Ball, Match, Prediction } from '../models/index.js';
import { scorePrediction } from './scoreboard.js';
import { pubsub } from './pubsub.js';
import { AppError } from '../utils/AppError.js';

/**
 * Computes and returns the leaderboard for a match sorted by:
 *   1. totalPoints descending
 *   2. exactHits descending
 *   3. totalPredictions ascending
 */
export async function getLeaderboard(matchId) {
  const rows = await Prediction.aggregate([
    { $match: { matchId, status: 'scored' } },
    {
      $group: {
        _id: '$userId',
        userName: { $last: '$userName' },
        totalPoints: { $sum: '$points' },
        predictionsCount: { $sum: 1 },
        exactHits: {
          $sum: { $cond: [{ $eq: ['$points', 10] }, 1, 0] },
        },
        adjacentHits: {
          $sum: { $cond: [{ $eq: ['$points', 3] }, 1, 0] },
        },
      },
    },
    { $sort: { totalPoints: -1, exactHits: -1, predictionsCount: 1, userName: 1 } },
    { $limit: 100 },
  ]);

  return rows.map((row, idx) => ({
    rank: idx + 1,
    userId: String(row._id),
    name: row.userName,
    totalPoints: row.totalPoints,
    points: row.totalPoints,
    predictionsCount: row.predictionsCount,
    exactHits: row.exactHits,
    adjacentHits: row.adjacentHits,
  }));
}

/**
 * Submits a prediction for the upcoming over.
 * Strictly enforces on backend:
 *  - match exists
 *  - over has NOT started yet (no balls persisted for that cycle/innings/over)
 *  - innings is not already completed
 *  - one prediction per user per innings per over (unique DB index + 409)
 */
export async function submitPrediction({ matchId, user, innings, over, bucket }) {
  const match = await Match.findOne({ matchId }).lean();
  if (!match) {
    throw new AppError(404, `Match "${matchId}" not found`, 'MATCH_NOT_FOUND');
  }

  const targetInnings = innings ?? match.currentInnings;
  if (targetInnings !== 1 && targetInnings !== 2) {
    throw new AppError(400, 'Innings must be 1 or 2', 'INVALID_INNINGS');
  }

  if (targetInnings < match.currentInnings) {
    throw new AppError(409, 'Predictions are closed for a completed innings', 'PREDICTION_LOCKED');
  }

  if (over < 0 || over >= match.maxOvers) {
    throw new AppError(400, `Over must be between 0 and ${match.maxOvers - 1}`, 'INVALID_OVER');
  }

  // Lock predictions as soon as any ball (legal or extra) in that over has been recorded
  const existingBallInOver = await Ball.findOne({
    matchId: match.matchId,
    cycle: match.cycle,
    innings: targetInnings,
    over,
  }).lean();

  if (existingBallInOver) {
    throw new AppError(
      409,
      `Predictions for innings ${targetInnings}, over ${over + 1} are locked because the over has already started.`,
      'PREDICTION_LOCKED'
    );
  }

  // Also reject past overs in the same innings (safety check)
  if (targetInnings === match.currentInnings) {
    const activeInnings = match.innings.find((i) => i.inningsNumber === targetInnings);
    const currentOverIndex = Math.floor((activeInnings?.legalBalls || 0) / 6);
    if (over < currentOverIndex) {
      throw new AppError(
        409,
        `Predictions for innings ${targetInnings}, over ${over + 1} are closed.`,
        'PREDICTION_LOCKED'
      );
    }
  }

  const userIdObj = new mongoose.Types.ObjectId(user.id);

  const duplicate = await Prediction.findOne({
    matchId: match.matchId,
    cycle: match.cycle,
    userId: userIdObj,
    innings: targetInnings,
    over,
  }).lean();

  if (duplicate) {
    throw new AppError(
      409,
      `You have already submitted a prediction for innings ${targetInnings}, over ${over + 1}.`,
      'DUPLICATE_PREDICTION'
    );
  }

  try {
    const prediction = await Prediction.create({
      matchId: match.matchId,
      cycle: match.cycle,
      userId: userIdObj,
      userName: user.name,
      innings: targetInnings,
      over,
      bucket,
      status: 'pending',
    });

    return {
      id: String(prediction._id),
      matchId: prediction.matchId,
      cycle: prediction.cycle,
      userId: String(prediction.userId),
      userName: prediction.userName,
      innings: prediction.innings,
      over: prediction.over,
      bucket: prediction.bucket,
      status: prediction.status,
      points: prediction.points,
      createdAt: prediction.createdAt,
    };
  } catch (err) {
    if (err.code === 11000) {
      throw new AppError(
        409,
        `You have already submitted a prediction for innings ${targetInnings}, over ${over + 1}.`,
        'DUPLICATE_PREDICTION'
      );
    }
    throw err;
  }
}

/**
 * Scores all pending predictions for a completed over and broadcasts updated leaderboard.
 */
export async function scoreCompletedOver({ matchId, cycle, innings, over }) {
  const overBalls = await Ball.find({ matchId, cycle, innings, over }).lean();
  const actualRuns = overBalls.reduce((sum, b) => sum + (b.totalRuns || 0), 0);

  const pendingPredictions = await Prediction.find({
    matchId,
    cycle,
    innings,
    over,
    status: 'pending',
  });

  if (pendingPredictions.length === 0) {
    return { actualRuns, scoredCount: 0 };
  }

  const scoredAt = new Date();
  const bulkOps = pendingPredictions.map((pred) => {
    const { actualBucket, points } = scorePrediction(pred.bucket, actualRuns);
    return {
      updateOne: {
        filter: { _id: pred._id, status: 'pending' },
        update: {
          $set: {
            actualRuns,
            actualBucket,
            points,
            status: 'scored',
            scoredAt,
          },
        },
      },
    };
  });

  await Prediction.bulkWrite(bulkOps);
  const leaderboard = await getLeaderboard(matchId);

  await pubsub.publish(matchId, {
    type: 'leaderboard',
    matchId,
    innings,
    over,
    actualRuns,
    leaderboard,
    timestamp: scoredAt.toISOString(),
  });

  return { actualRuns, scoredCount: pendingPredictions.length, leaderboard };
}

export async function getUserPredictions(matchId, userId) {
  const match = await Match.findOne({ matchId }).lean();
  if (!match) {
    throw new AppError(404, `Match "${matchId}" not found`, 'MATCH_NOT_FOUND');
  }

  const predictions = await Prediction.find({
    matchId,
    userId: new mongoose.Types.ObjectId(userId),
  })
    .sort({ createdAt: -1 })
    .limit(50)
    .lean();

  return predictions.map((p) => ({
    id: String(p._id),
    matchId: p.matchId,
    cycle: p.cycle,
    innings: p.innings,
    over: p.over,
    bucket: p.bucket,
    actualRuns: p.actualRuns,
    actualBucket: p.actualBucket,
    points: p.points,
    status: p.status,
    scoredAt: p.scoredAt,
    createdAt: p.createdAt,
  }));
}
