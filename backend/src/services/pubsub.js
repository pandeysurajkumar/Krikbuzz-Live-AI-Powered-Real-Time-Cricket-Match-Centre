import { EventEmitter } from 'node:events';
import { createClient } from 'redis';
import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';

const CHANNEL_PREFIX = 'krikbuzz:match:';

/**
 * Pub/Sub abstraction for WebSocket fan-out.
 * - Uses Redis Pub/Sub automatically when REDIS_URL is set (for horizontal multi-node scaling).
 * - Uses an in-process EventEmitter otherwise with zero extra overhead.
 */
class MatchPubSub {
  constructor() {
    this.localEmitter = new EventEmitter();
    this.localEmitter.setMaxListeners(0);
    this.publisher = null;
    this.subscriber = null;
    this.redisEnabled = false;
    this.subscribedMatches = new Set();
  }

  async init() {
    if (!env.redisUrl) {
      logger.info('Pub/Sub initialized in local EventEmitter mode (set REDIS_URL for multi-instance scaling)');
      return;
    }

    try {
      this.publisher = createClient({ url: env.redisUrl });
      this.subscriber = this.publisher.duplicate();

      this.publisher.on('error', (err) => logger.error('Redis publisher error', { error: err.message }));
      this.subscriber.on('error', (err) => logger.error('Redis subscriber error', { error: err.message }));

      await Promise.all([this.publisher.connect(), this.subscriber.connect()]);
      this.redisEnabled = true;

      await this.subscriber.pSubscribe(`${CHANNEL_PREFIX}*`, (rawMessage, channel) => {
        const matchId = channel.slice(CHANNEL_PREFIX.length);
        try {
          const event = JSON.parse(rawMessage);
          this.localEmitter.emit(matchId, event);
        } catch (err) {
          logger.error('Failed to parse Redis pub/sub payload', { error: err.message });
        }
      });

      logger.info('Pub/Sub initialized with Redis adapter');
    } catch (err) {
      logger.warn('Redis unavailable, falling back to local EventEmitter pub/sub', {
        error: err.message,
      });
      this.redisEnabled = false;
    }
  }

  async publish(matchId, event) {
    if (this.redisEnabled && this.publisher?.isOpen) {
      try {
        await this.publisher.publish(`${CHANNEL_PREFIX}${matchId}`, JSON.stringify(event));
        return;
      } catch (err) {
        logger.error('Redis publish failed, emitting locally', { error: err.message });
      }
    }
    this.localEmitter.emit(matchId, event);
  }

  subscribe(matchId, listener) {
    this.localEmitter.on(matchId, listener);
    return () => {
      this.localEmitter.off(matchId, listener);
    };
  }

  async close() {
    if (this.redisEnabled) {
      await Promise.allSettled([
        this.subscriber?.quit(),
        this.publisher?.quit(),
      ]);
      this.redisEnabled = false;
    }
    this.localEmitter.removeAllListeners();
  }
}

export const pubsub = new MatchPubSub();
