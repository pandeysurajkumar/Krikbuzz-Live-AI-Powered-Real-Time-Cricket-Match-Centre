import rateLimit from 'express-rate-limit';

export const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => process.env.NODE_ENV === 'test',
  message: { error: 'Too many requests, please slow down.', code: 'RATE_LIMITED' },
});

export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 50,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => process.env.NODE_ENV === 'test',
  message: { error: 'Too many auth attempts, please try again later.', code: 'RATE_LIMITED' },
});

/**
 * Per-user sliding-window rate limiter for chat:
 * max 5 messages per 10 seconds per user.
 * Keyed strictly by authenticated userId so tests and multi-user sessions are isolated.
 */
export function createUserSlidingWindowLimiter({ max = 5, windowMs = 10_000 } = {}) {
  const buckets = new Map();

  function checkAndRecord(key, now = Date.now()) {
    const cutoff = now - windowMs;
    const timestamps = (buckets.get(key) || []).filter((ts) => ts > cutoff);
    if (timestamps.length >= max) {
      buckets.set(key, timestamps);
      const retryAfterMs = Math.max(0, timestamps[0] + windowMs - now);
      return { allowed: false, retryAfterMs, remaining: 0 };
    }
    timestamps.push(now);
    buckets.set(key, timestamps);
    return { allowed: true, retryAfterMs: 0, remaining: Math.max(0, max - timestamps.length) };
  }

  function reset() {
    buckets.clear();
  }

  // Periodic cleanup so memory doesn't grow unbounded
  const cleanupTimer = setInterval(() => {
    const cutoff = Date.now() - windowMs;
    for (const [key, list] of buckets.entries()) {
      const pruned = list.filter((ts) => ts > cutoff);
      if (pruned.length === 0) {
        buckets.delete(key);
      } else {
        buckets.set(key, pruned);
      }
    }
  }, windowMs * 6);
  cleanupTimer.unref?.();

  const middleware = (req, res, next) => {
    const key = req.user?.id || req.ip;
    const result = checkAndRecord(key);
    if (!result.allowed) {
      const retrySec = Math.ceil(result.retryAfterMs / 1000) || 1;
      res.setHeader('Retry-After', String(retrySec));
      return res.status(429).json({
        error: `Rate limit exceeded. Maximum ${max} messages per ${windowMs / 1000} seconds.`,
        code: 'CHAT_RATE_LIMITED',
        retryAfterSeconds: retrySec,
      });
    }
    return next();
  };

  return { middleware, checkAndRecord, reset };
}

export const chatRateLimiter = createUserSlidingWindowLimiter({ max: 5, windowMs: 10_000 });
