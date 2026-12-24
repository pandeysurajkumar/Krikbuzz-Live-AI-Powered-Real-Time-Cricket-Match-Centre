import { computeMatchFacts } from '../services/matchStatsService.js';
import { answerMatchQuestion } from '../services/aiService.js';
import { AppError } from '../utils/AppError.js';

export async function askMatch(req, res, next) {
  try {
    const { id } = req.params;
    const { question } = req.validatedBody;

    const facts = await computeMatchFacts(id);
    if (!facts) {
      return next(new AppError(404, `Match "${id}" not found`, 'MATCH_NOT_FOUND'));
    }

    const { answer, source } = await answerMatchQuestion(question, facts);

    return res.status(200).json({
      matchId: id,
      question,
      answer,
      source,
      grounded: true,
      facts: {
        battingTeam: facts.battingTeam,
        bowlingTeam: facts.bowlingTeam,
        scoreboard: facts.scoreboard,
        topScorer: facts.topScorer,
        topBowler: facts.topBowler,
        lastOver: facts.lastOver,
        totalDeliveriesInMatch: facts.totalDeliveriesInMatch,
      },
    });
  } catch (err) {
    return next(err);
  }
}
