import {
  submitPrediction,
  getLeaderboard,
  getUserPredictions,
} from '../services/predictionService.js';
import { Match } from '../models/index.js';
import { AppError } from '../utils/AppError.js';

export async function createPrediction(req, res, next) {
  try {
    const { id } = req.params;
    const { innings, over, bucket } = req.validatedBody;
    const prediction = await submitPrediction({
      matchId: id,
      user: req.user,
      innings,
      over,
      bucket,
    });
    return res.status(201).json({ prediction });
  } catch (err) {
    return next(err);
  }
}

export async function listLeaderboard(req, res, next) {
  try {
    const { id } = req.params;
    const match = await Match.findOne({ matchId: id }).lean();
    if (!match) {
      return next(new AppError(404, `Match "${id}" not found`, 'MATCH_NOT_FOUND'));
    }
    const leaderboard = await getLeaderboard(id);
    return res.status(200).json({ matchId: id, leaderboard });
  } catch (err) {
    return next(err);
  }
}

export async function listMyPredictions(req, res, next) {
  try {
    const { id } = req.params;
    const predictions = await getUserPredictions(id, req.user.id);
    return res.status(200).json({ matchId: id, predictions });
  } catch (err) {
    return next(err);
  }
}
