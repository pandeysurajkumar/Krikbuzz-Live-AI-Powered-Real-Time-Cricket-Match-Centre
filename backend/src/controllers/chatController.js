import { postChatMessage, getChatMessages } from '../services/chatService.js';
import { Match } from '../models/index.js';
import { AppError } from '../utils/AppError.js';

export async function createChatMessage(req, res, next) {
  try {
    const { id } = req.params;
    const { text } = req.validatedBody;
    const message = await postChatMessage({
      matchId: id,
      user: req.user,
      text,
    });
    return res.status(201).json({ message });
  } catch (err) {
    return next(err);
  }
}

export async function listChatMessages(req, res, next) {
  try {
    const { id } = req.params;
    const match = await Match.findOne({ matchId: id }).lean();
    if (!match) {
      return next(new AppError(404, `Match "${id}" not found`, 'MATCH_NOT_FOUND'));
    }
    const limit = Number.parseInt(req.query.limit, 10) || 50;
    const messages = await getChatMessages(id, limit);
    return res.status(200).json({ matchId: id, messages });
  } catch (err) {
    return next(err);
  }
}
