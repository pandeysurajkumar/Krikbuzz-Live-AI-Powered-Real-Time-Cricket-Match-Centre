import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import WebSocket from 'ws';
import { startTestDB, stopTestDB } from '../helpers/testEnv.js';
import { createApp } from '../../src/app.js';
import { pubsub } from '../../src/services/pubsub.js';
import { wsServer } from '../../src/ws/wsServer.js';
import { deliverNextBall } from '../../src/services/simulator.js';

function openClient(port, matchId = 'demo', since = null) {
  return new Promise((resolve, reject) => {
    const query =
      since !== null ? `matchId=${matchId}&since=${since}` : `matchId=${matchId}`;
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws?${query}`);
    const received = [];

    ws.on('message', (data) => {
      const msg = JSON.parse(String(data));
      if (msg.type === 'ball') {
        received.push({ seq: msg.seq, ts: Date.now(), msg });
      }
    });

    ws.once('open', () => resolve({ ws, received }));
    ws.once('error', reject);
  });
}

function waitFor(conditionFn, timeoutMs = 3000) {
  return new Promise((resolve, reject) => {
    const start = Date.now();
    const timer = setInterval(() => {
      if (conditionFn()) {
        clearInterval(timer);
        resolve();
      } else if (Date.now() - start > timeoutMs) {
        clearInterval(timer);
        reject(new Error('Timed out waiting for WebSocket condition'));
      }
    }, 15);
  });
}

describe('WebSocket 50-Client Fan-Out & Reconnect Replay Tests', () => {
  let server;
  let port;

  before(async () => {
    await startTestDB();
    await pubsub.init();
    const app = createApp();
    server = http.createServer(app);
    wsServer.attach(server);

    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    port = server.address().port;
  });

  after(async () => {
    await wsServer.close();
    await pubsub.close();
    await new Promise((resolve) => server.close(resolve));
    await stopTestDB();
  });

  it('broadcasts every delivery to 50 concurrent clients within 1 second without drops or duplicates', async () => {
    const CLIENT_COUNT = 50;
    const clients = await Promise.all(
      Array.from({ length: CLIENT_COUNT }, () => openClient(port, 'demo', 0))
    );

    const TOTAL_BALLS = 5;
    for (let i = 0; i < TOTAL_BALLS; i += 1) {
      const sendTs = Date.now();
      await deliverNextBall('demo', { skipAI: true });
      const expectedSeq = i + 1;

      await waitFor(
        () => clients.every((c) => c.received.some((r) => r.seq === expectedSeq)),
        1000
      );

      for (const client of clients) {
        const matchEntry = client.received.find((r) => r.seq === expectedSeq);
        assert.ok(matchEntry, `Client missing seq ${expectedSeq}`);
        assert.ok(
          matchEntry.ts - sendTs < 1000,
          `Delivery latency exceeded 1s: ${matchEntry.ts - sendTs}ms`
        );
      }
    }

    for (const client of clients) {
      const seqs = client.received.map((r) => r.seq);
      assert.deepEqual(seqs, [1, 2, 3, 4, 5]);
      client.ws.close();
    }
  });

  it('replays missed balls in exact sequence order on reconnect before live deliveries', async () => {
    // Current lastSeq is 5. Client disconnects at seq=5.
    const missedCount = 4;
    for (let i = 0; i < missedCount; i += 1) {
      await deliverNextBall('demo', { skipAI: true });
    }
    // Balls 6, 7, 8, 9 are now persisted while client is offline

    const reconnecting = await openClient(port, 'demo', 5);
    // Deliver a live ball (seq=10) immediately after reconnect
    await deliverNextBall('demo', { skipAI: true });

    await waitFor(() => reconnecting.received.length >= 5, 2000);

    const seqs = reconnecting.received.map((r) => r.seq);
    assert.deepEqual(seqs, [6, 7, 8, 9, 10]);

    // Verify no duplicates arrive even if we wait briefly
    await new Promise((r) => setTimeout(r, 150));
    assert.deepEqual(
      reconnecting.received.map((r) => r.seq),
      [6, 7, 8, 9, 10]
    );

    reconnecting.ws.close();
  });
});
