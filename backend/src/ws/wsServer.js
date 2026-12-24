import { WebSocketServer, WebSocket } from 'ws';
import { Ball, Match } from '../models/index.js';
import { env } from '../config/env.js';
import { pubsub } from '../services/pubsub.js';
import { serializeBall } from '../services/simulator.js';
import { verifyToken, extractBearerToken } from '../middleware/auth.js';
import { logger } from '../utils/logger.js';

const HEARTBEAT_INTERVAL_MS = 30_000;
const REPLAY_BATCH_SIZE = 500;

export class MatchWebSocketServer {
  constructor() {
    this.wss = null;
    /** Map<matchId, Set<ClientState>> */
    this.rooms = new Map();
    /** Map<matchId, () => void> */
    this.unsubscribers = new Map();
    this.heartbeatTimer = null;
  }

  attach(httpServer) {
    this.wss = new WebSocketServer({
      server: httpServer,
      path: '/ws',
      maxPayload: 64 * 1024,
      verifyClient: (info, done) => {
        try {
          if (this.getTotalConnections() >= env.wsMaxConnections) {
            return done(false, 503, 'Server connection capacity reached');
          }

          const url = new URL(info.req.url || '/ws', 'http://localhost');
          const token =
            url.searchParams.get('token') || extractBearerToken(info.req.headers.authorization);

          if (!token) {
            if (env.wsRequireAuth) {
              return done(false, 401, 'WebSocket authentication required');
            }
            info.req.wsUser = null;
            return done(true);
          }

          const payload = verifyToken(token);
          info.req.wsUser = {
            id: payload.sub,
            role: payload.role,
            name: payload.name,
            email: payload.email,
          };
          return done(true);
        } catch (_err) {
          return done(false, 401, 'Invalid or expired WebSocket token');
        }
      },
    });

    this.wss.on('connection', (ws, req) => {
      this.handleConnection(ws, req).catch((err) => {
        logger.error('WS connection setup failed', { error: err.message });
        try {
          ws.close(1011, 'Internal server error');
        } catch (_e) {
          // ignore
        }
      });
    });

    this.heartbeatTimer = setInterval(() => {
      if (!this.wss) return;
      for (const ws of this.wss.clients) {
        if (ws.isAlive === false) {
          ws.terminate();
          continue;
        }
        ws.isAlive = false;
        ws.ping();
      }
    }, HEARTBEAT_INTERVAL_MS);
    this.heartbeatTimer.unref?.();

    logger.info('WebSocket server attached at /ws');
  }

  ensureRoomSubscribed(matchId) {
    if (this.unsubscribers.has(matchId)) return;
    const unsubscribe = pubsub.subscribe(matchId, (event) => {
      this.broadcastToRoom(matchId, event);
    });
    this.unsubscribers.set(matchId, unsubscribe);
  }

  cleanupRoomIfEmpty(matchId) {
    const room = this.rooms.get(matchId);
    if (room && room.size === 0) {
      this.rooms.delete(matchId);
      const unsub = this.unsubscribers.get(matchId);
      if (unsub) {
        unsub();
        this.unsubscribers.delete(matchId);
      }
    }
  }

  async handleConnection(ws, req) {
    const url = new URL(req.url || '/ws', 'http://localhost');
    const matchId = (url.searchParams.get('matchId') || env.demoMatchId).trim();
    const rawSince = url.searchParams.get('since');
    const hasSinceParam = rawSince !== null && rawSince !== '';
    const parsedSince = hasSinceParam ? Number.parseInt(rawSince, 10) : null;
    const since =
      hasSinceParam && Number.isFinite(parsedSince) && parsedSince >= 0 ? parsedSince : null;

    ws.isAlive = true;
    ws.on('pong', () => {
      ws.isAlive = true;
    });

    const match = await Match.findOne({ matchId }).lean();
    if (!match) {
      this.safeSend(ws, { type: 'error', code: 'MATCH_NOT_FOUND', message: `Match "${matchId}" not found` });
      ws.close(1008, 'Match not found');
      return;
    }

    const client = {
      ws,
      matchId,
      user: req.wsUser || null,
      // Starts in 'replaying' mode so live events are buffered until DB replay finishes
      state: 'replaying',
      lastSentSeq: since !== null ? since : 0,
      liveBuffer: [],
      connectedAt: Date.now(),
    };

    if (!this.rooms.has(matchId)) {
      this.rooms.set(matchId, new Set());
    }
    this.rooms.get(matchId).add(client);
    this.ensureRoomSubscribed(matchId);

    ws.on('close', () => {
      const room = this.rooms.get(matchId);
      if (room) {
        room.delete(client);
      }
      this.cleanupRoomIfEmpty(matchId);
    });

    ws.on('error', (err) => {
      logger.warn('WS client error', { matchId, error: err.message });
    });

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(String(raw));
        if (msg?.type === 'ping') {
          this.safeSend(ws, { type: 'pong', ts: Date.now() });
        }
      } catch (_err) {
        // Ignore malformed client frames
      }
    });

    // If `since` query parameter is provided (including since=0), replay all missed deliveries in ascending seq order
    if (since !== null) {
      let cursorSeq = since;
      while (ws.readyState === WebSocket.OPEN) {
        const missedBalls = await Ball.find({
          matchId,
          seq: { $gt: cursorSeq },
        })
          .sort({ seq: 1 })
          .limit(REPLAY_BATCH_SIZE)
          .lean();

        if (missedBalls.length === 0) break;

        for (const ballDoc of missedBalls) {
          if (ws.readyState !== WebSocket.OPEN) break;
          if (ballDoc.seq <= client.lastSentSeq) continue;
          client.lastSentSeq = ballDoc.seq;
          cursorSeq = ballDoc.seq;
          this.safeSend(ws, serializeBall(ballDoc));
        }

        if (missedBalls.length < REPLAY_BATCH_SIZE) break;
      }
    } else {
      // No `since` provided: align cursor to latest persisted seq to avoid unexpected old floods
      client.lastSentSeq = match.lastSeq || 0;
    }

    // Flush any live events buffered during DB replay, preserving strict sequence order & deduplication
    if (client.liveBuffer.length > 0) {
      const bufferedBalls = client.liveBuffer
        .filter((e) => e.type === 'ball')
        .sort((a, b) => a.seq - b.seq);
      const bufferedOthers = client.liveBuffer.filter((e) => e.type !== 'ball');
      client.liveBuffer = [];

      for (const ballEvent of bufferedBalls) {
        if (ballEvent.seq <= client.lastSentSeq) continue;
        client.lastSentSeq = ballEvent.seq;
        this.safeSend(ws, ballEvent);
      }
      for (const otherEvent of bufferedOthers) {
        this.safeSend(ws, otherEvent);
      }
    }

    client.state = 'live';
  }

  broadcastToRoom(matchId, event) {
    const room = this.rooms.get(matchId);
    if (!room || room.size === 0) return;

    const isBall = event.type === 'ball';
    const serialized = JSON.stringify(event);

    for (const client of room) {
      if (client.ws.readyState !== WebSocket.OPEN) continue;

      if (client.state === 'replaying') {
        // Buffer live events until replay finishes so order is guaranteed with zero drops/duplicates
        client.liveBuffer.push(event);
        continue;
      }

      if (isBall) {
        if (event.seq <= client.lastSentSeq) continue;
        client.lastSentSeq = event.seq;
      }

      try {
        client.ws.send(serialized);
      } catch (_err) {
        // Socket closing
      }
    }
  }

  safeSend(ws, payload) {
    if (ws.readyState !== WebSocket.OPEN) return;
    try {
      ws.send(JSON.stringify(payload));
    } catch (_err) {
      // Ignore send failure on closing socket
    }
  }

  getTotalConnections() {
    let total = 0;
    for (const room of this.rooms.values()) {
      total += room.size;
    }
    return total;
  }

  getStats() {
    const perMatch = {};
    for (const [matchId, room] of this.rooms.entries()) {
      perMatch[matchId] = room.size;
    }
    return {
      totalConnections: this.getTotalConnections(),
      rooms: perMatch,
    };
  }

  async close() {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    for (const unsub of this.unsubscribers.values()) {
      unsub();
    }
    this.unsubscribers.clear();
    this.rooms.clear();

    if (this.wss) {
      await new Promise((resolve) => {
        for (const ws of this.wss.clients) {
          try {
            ws.terminate();
          } catch (_e) {
            // ignore
          }
        }
        this.wss.close(() => resolve());
      });
      this.wss = null;
    }
  }
}

export const wsServer = new MatchWebSocketServer();
