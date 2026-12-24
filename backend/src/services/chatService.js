import mongoose from 'mongoose';
import { ChatMessage, Match } from '../models/index.js';
import { moderateChatMessage } from './aiService.js';
import { pubsub } from './pubsub.js';
import { AppError } from '../utils/AppError.js';

export async function postChatMessage({ matchId, user, text }) {
  const match = await Match.findOne({ matchId }).lean();
  if (!match) {
    throw new AppError(404, `Match "${matchId}" not found`, 'MATCH_NOT_FOUND');
  }

  const cleaned = String(text || '').trim();
  if (!cleaned) {
    throw new AppError(400, 'Message cannot be empty', 'EMPTY_MESSAGE');
  }
  if (cleaned.length > 500) {
    throw new AppError(400, 'Message cannot exceed 500 characters', 'MESSAGE_TOO_LONG');
  }

  const moderation = await moderateChatMessage(cleaned);
  if (!moderation.allowed) {
    const err = new AppError(
      422,
      moderation.reason || 'Message blocked by moderation policy.',
      'CONTENT_MODERATION_BLOCKED'
    );
    err.reason = moderation.reason;
    err.categories = moderation.categories;
    throw err;
  }

  const saved = await ChatMessage.create({
    matchId,
    userId: new mongoose.Types.ObjectId(user.id),
    userName: user.name,
    userRole: user.role,
    text: cleaned,
    moderationStatus: 'approved',
    moderationSource: moderation.source,
    timestamp: new Date(),
  });

  const payload = {
    id: String(saved._id),
    matchId: saved.matchId,
    userId: String(saved.userId),
    userName: saved.userName,
    userRole: saved.userRole,
    text: saved.text,
    moderationStatus: saved.moderationStatus,
    moderationSource: saved.moderationSource,
    timestamp: saved.timestamp.toISOString(),
  };

  await pubsub.publish(matchId, {
    type: 'chat',
    matchId,
    message: payload,
  });

  return payload;
}

export async function getChatMessages(matchId, limit = 50) {
  const safeLimit = Math.min(Math.max(1, Number(limit) || 50), 200);
  const messages = await ChatMessage.find({ matchId })
    .sort({ timestamp: -1 })
    .limit(safeLimit)
    .lean();

  return messages
    .reverse()
    .map((m) => ({
      id: String(m._id),
      matchId: m.matchId,
      userId: String(m.userId),
      userName: m.userName,
      userRole: m.userRole,
      text: m.text,
      moderationStatus: m.moderationStatus,
      moderationSource: m.moderationSource,
      timestamp: m.timestamp instanceof Date ? m.timestamp.toISOString() : m.timestamp,
    }));
}
