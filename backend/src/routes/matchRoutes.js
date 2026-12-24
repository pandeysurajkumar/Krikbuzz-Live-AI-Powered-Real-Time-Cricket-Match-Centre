import { Router } from 'express';
import { z } from 'zod';
import {
  listMatches,
  getMatch,
  getMatchBalls,
  getMatchStats,
  simulateBall,
} from '../controllers/matchController.js';
import {
  createPrediction,
  listLeaderboard,
  listMyPredictions,
} from '../controllers/predictionController.js';
import { createChatMessage, listChatMessages } from '../controllers/chatController.js';
import { askMatch } from '../controllers/askController.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { chatRateLimiter } from '../middleware/rateLimiter.js';

const predictionSchema = z.object({
  innings: z.coerce.number().int().min(1).max(2).optional(),
  over: z.coerce.number().int().min(0).max(49),
  bucket: z.enum(['0-5', '6-10', '11+']),
});

const chatSchema = z
  .object({
    text: z.string().trim().min(1).max(500).optional(),
    message: z.string().trim().min(1).max(500).optional(),
  })
  .refine((data) => Boolean(data.text || data.message), {
    message: 'Message text is required',
  })
  .transform((data) => ({ text: data.text || data.message }));

const askSchema = z.object({
  question: z.string().trim().min(2, 'Please ask a question').max(400),
});

const simulateEventSchema = z
  .object({
    event: z
      .object({
        eventType: z.enum(['dot', 'run', 'four', 'six', 'wicket', 'wide', 'noball']),
        outcomeLabel: z.string().min(1).max(8),
        runsOffBat: z.number().int().min(0).max(6),
        extraRuns: z.number().int().min(0).max(5),
        totalRuns: z.number().int().min(0).max(7),
        isLegal: z.boolean(),
        isWicket: z.boolean(),
        wicketType: z.string().nullable().optional(),
      })
      .optional(),
  })
  .optional();

const router = Router();

// Public match reads
router.get('/', listMatches);
router.get('/:id', getMatch);
router.get('/:id/balls', getMatchBalls);
router.get('/:id/stats', getMatchStats);
router.get('/:id/leaderboard', listLeaderboard);
router.get('/:id/chat', listChatMessages);

// Authenticated fan actions
router.post('/:id/predictions', requireAuth, validateBody(predictionSchema), createPrediction);
router.get('/:id/predictions/me', requireAuth, listMyPredictions);
router.post(
  '/:id/chat',
  requireAuth,
  chatRateLimiter.middleware,
  validateBody(chatSchema),
  createChatMessage
);

// Grounded AI Q&A
router.post('/:id/ask', validateBody(askSchema), askMatch);

// Admin-only simulation trigger
router.post(
  '/:id/simulate',
  requireAuth,
  requireRole('admin'),
  validateBody(simulateEventSchema),
  simulateBall
);

export default router;
