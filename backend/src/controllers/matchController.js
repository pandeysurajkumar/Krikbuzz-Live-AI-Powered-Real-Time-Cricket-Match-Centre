import { Ball, Match } from '../models/index.js';
import { computeMatchFacts } from '../services/matchStatsService.js';
import { deliverNextBall, serializeBall, ballSimulator } from '../services/simulator.js';
import { getAIProviderStatus } from '../services/aiService.js';
import { wsServer } from '../ws/wsServer.js';
import { AppError } from '../utils/AppError.js';

export async function listMatches(_req, res, next) {
  try {
    const matches = await Match.find({}).sort({ createdAt: 1 }).lean();
    const enriched = await Promise.all(
      matches.map(async (m) => {
        const facts = await computeMatchFacts(m.matchId);
        return {
          id: m.matchId,
          matchId: m.matchId,
          title: m.title,
          series: m.series,
          format: m.format,
          venue: m.venue,
          status: m.status,
          maxOvers: m.maxOvers,
          maxWickets: m.maxWickets,
          cycle: m.cycle,
          currentInnings: m.currentInnings,
          target: m.target,
          teams: m.teams,
          innings: m.innings,
          scoreboard: facts?.scoreboard || null,
          nextPredictableOver: facts?.nextPredictableOver ?? 0,
          recentBalls: facts?.recentBalls || [],
          recentResult: m.recentResult,
          lastSeq: m.lastSeq,
          lastBallAt: m.lastBallAt,
        };
      })
    );

    return res.status(200).json({ matches: enriched });
  } catch (err) {
    return next(err);
  }
}

export async function getMatch(req, res, next) {
  try {
    const { id } = req.params;
    const match = await Match.findOne({ matchId: id }).lean();
    if (!match) {
      return next(new AppError(404, `Match "${id}" not found`, 'MATCH_NOT_FOUND'));
    }
    const facts = await computeMatchFacts(id);
    return res.status(200).json({
      match: {
        id: match.matchId,
        matchId: match.matchId,
        title: match.title,
        series: match.series,
        format: match.format,
        venue: match.venue,
        status: match.status,
        maxOvers: match.maxOvers,
        maxWickets: match.maxWickets,
        cycle: match.cycle,
        currentInnings: match.currentInnings,
        target: match.target,
        teams: match.teams,
        innings: match.innings,
        recentResult: match.recentResult,
        lastSeq: match.lastSeq,
        lastBallAt: match.lastBallAt,
        stats: facts,
        nextPredictableOver: facts?.nextPredictableOver ?? 0,
      },
    });
  } catch (err) {
    return next(err);
  }
}

export async function getMatchBalls(req, res, next) {
  try {
    const { id } = req.params;
    const match = await Match.findOne({ matchId: id }).lean();
    if (!match) {
      return next(new AppError(404, `Match "${id}" not found`, 'MATCH_NOT_FOUND'));
    }

    const rawSince = req.query.since;
    const since =
      rawSince !== undefined && rawSince !== ''
        ? Number.parseInt(rawSince, 10)
        : 0;

    if (!Number.isFinite(since) || since < 0) {
      return next(new AppError(400, '"since" query parameter must be a non-negative integer', 'INVALID_SINCE'));
    }

    const rawLimit = req.query.limit;
    const limit =
      rawLimit !== undefined && rawLimit !== ''
        ? Math.min(Math.max(1, Number.parseInt(rawLimit, 10) || 200), 1000)
        : 500;

    const docs = await Ball.find({
      matchId: id,
      seq: { $gt: since },
    })
      .sort({ seq: 1 })
      .limit(limit)
      .lean();

    const balls = docs.map(serializeBall);
    return res.status(200).json({
      matchId: id,
      since,
      lastSeq: match.lastSeq || 0,
      balls,
    });
  } catch (err) {
    return next(err);
  }
}

export async function getMatchStats(req, res, next) {
  try {
    const { id } = req.params;
    const facts = await computeMatchFacts(id);
    if (!facts) {
      return next(new AppError(404, `Match "${id}" not found`, 'MATCH_NOT_FOUND'));
    }
    return res.status(200).json({ stats: facts });
  } catch (err) {
    return next(err);
  }
}

export async function simulateBall(req, res, next) {
  try {
    const { id } = req.params;
    const match = await Match.findOne({ matchId: id }).lean();
    if (!match) {
      return next(new AppError(404, `Match "${id}" not found`, 'MATCH_NOT_FOUND'));
    }

    const forcedEvent = req.validatedBody?.event || undefined;
    const result = await deliverNextBall(id, { forcedEvent });
    return res.status(201).json({
      ball: result.ball,
      scoreboard: result.scoreboard,
      overCompleted: result.overCompleted,
      matchStatus: result.matchStatus,
      recentResult: result.recentResult,
    });
  } catch (err) {
    return next(err);
  }
}

export async function getAdminStatus(_req, res, next) {
  try {
    const matches = await Match.find({}).lean();
    const totalBalls = await Ball.countDocuments({});
    return res.status(200).json({
      simulator: ballSimulator.getStatus(),
      websocket: wsServer.getStats(),
      ai: getAIProviderStatus(),
      matchesCount: matches.length,
      totalBallsPersisted: totalBalls,
      matches: matches.map((m) => ({
        matchId: m.matchId,
        title: m.title,
        status: m.status,
        cycle: m.cycle,
        currentInnings: m.currentInnings,
        lastSeq: m.lastSeq,
        lastBallAt: m.lastBallAt,
      })),
    });
  } catch (err) {
    return next(err);
  }
}
