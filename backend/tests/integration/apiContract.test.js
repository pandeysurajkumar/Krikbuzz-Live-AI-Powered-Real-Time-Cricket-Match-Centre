import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { startTestDB, stopTestDB } from '../helpers/testEnv.js';
import { createApp } from '../../src/app.js';
import { env } from '../../src/config/env.js';
import { chatRateLimiter } from '../../src/middleware/rateLimiter.js';

describe('Mandatory API Contract & Authorization Tests', () => {
  let app;
  let fanToken;
  let fan2Token;
  let adminToken;

  before(async () => {
    process.env.AI_PROVIDER = 'none';
    env.aiProvider = 'none';
    await startTestDB();
    app = createApp();
    chatRateLimiter.reset();
  });

  after(async () => {
    await stopTestDB();
  });

  it('GET /api/health returns { status: "ok" }', async () => {
    const res = await request(app).get('/api/health');
    assert.equal(res.status, 200);
    assert.deepEqual(res.body, { status: 'ok' });
  });

  it('POST /api/auth/signup creates a fan user and never escalates role to admin', async () => {
    const res = await request(app).post('/api/auth/signup').send({
      name: 'Alice Fan',
      email: 'alice@test.dev',
      password: 'Password123',
      role: 'admin',
    });
    assert.equal(res.status, 201);
    assert.ok(res.body.token);
    assert.equal(res.body.user.role, 'fan');
    fanToken = res.body.token;

    const res2 = await request(app).post('/api/auth/signup').send({
      name: 'Bob Fan',
      email: 'bob@test.dev',
      password: 'Password123',
    });
    assert.equal(res2.status, 201);
    fan2Token = res2.body.token;
  });

  it('POST /api/auth/login authenticates fan and seeded admin', async () => {
    const badRes = await request(app).post('/api/auth/login').send({
      email: 'alice@test.dev',
      password: 'WrongPassword',
    });
    assert.equal(badRes.status, 401);

    const adminRes = await request(app).post('/api/auth/login').send({
      email: env.adminEmail,
      password: env.adminPassword,
    });
    assert.equal(adminRes.status, 200);
    assert.equal(adminRes.body.user.role, 'admin');
    adminToken = adminRes.body.token;
  });

  it('GET /api/matches includes demo match', async () => {
    const res = await request(app).get('/api/matches');
    assert.equal(res.status, 200);
    assert.ok(Array.isArray(res.body.matches));
    const demo = res.body.matches.find((m) => m.matchId === 'demo');
    assert.ok(demo);
    assert.equal(demo.id, 'demo');
  });

  it('POST /api/matches/:id/simulate enforces admin-only access server-side', async () => {
    const unauthRes = await request(app).post('/api/matches/demo/simulate').send({});
    assert.equal(unauthRes.status, 401);

    const fanRes = await request(app)
      .post('/api/matches/demo/simulate')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({});
    assert.equal(fanRes.status, 403);
  });

  it('Predictions lock on over start, reject duplicates, and score leaderboard accurately', async () => {
    // Both fans predict over 0 before first ball
    const p1 = await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ innings: 1, over: 0, bucket: '6-10' }); // exact when over totals 8
    assert.equal(p1.status, 201);

    const p2 = await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${fan2Token}`)
      .send({ innings: 1, over: 0, bucket: '0-5' }); // adjacent when over totals 8
    assert.equal(p2.status, 201);

    // Duplicate prediction rejected
    const dup = await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ innings: 1, over: 0, bucket: '11+' });
    assert.equal(dup.status, 409);

    // Admin simulates 6 legal balls totaling 8 runs (4 + 1 + 1 + 0 + 2 + W)
    const scripted = [
      { eventType: 'four', outcomeLabel: '4', runsOffBat: 4, extraRuns: 0, totalRuns: 4, isLegal: true, isWicket: false },
      { eventType: 'run', outcomeLabel: '1', runsOffBat: 1, extraRuns: 0, totalRuns: 1, isLegal: true, isWicket: false },
      { eventType: 'run', outcomeLabel: '1', runsOffBat: 1, extraRuns: 0, totalRuns: 1, isLegal: true, isWicket: false },
      { eventType: 'dot', outcomeLabel: '0', runsOffBat: 0, extraRuns: 0, totalRuns: 0, isLegal: true, isWicket: false },
      { eventType: 'run', outcomeLabel: '2', runsOffBat: 2, extraRuns: 0, totalRuns: 2, isLegal: true, isWicket: false },
      { eventType: 'wicket', outcomeLabel: 'W', runsOffBat: 0, extraRuns: 0, totalRuns: 0, isLegal: true, isWicket: true, wicketType: 'bowled' },
    ];

    for (let i = 0; i < scripted.length; i += 1) {
      const simRes = await request(app)
        .post('/api/matches/demo/simulate')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ event: scripted[i] });
      assert.equal(simRes.status, 201);
      assert.equal(simRes.body.ball.seq, i + 1);
      assert.equal(simRes.body.ball.type, 'ball');

      // Late prediction after over 0 started must fail
      if (i === 0) {
        const late = await request(app)
          .post('/api/matches/demo/predictions')
          .set('Authorization', `Bearer ${adminToken}`)
          .send({ innings: 1, over: 0, bucket: '6-10' });
        assert.equal(late.status, 409);
      }
    }

    // Check balls replay API
    const ballsRes = await request(app).get('/api/matches/demo/balls?since=3');
    assert.equal(ballsRes.status, 200);
    assert.deepEqual(
      ballsRes.body.balls.map((b) => b.seq),
      [4, 5, 6]
    );

    // Check leaderboard scoring: Alice=10 (exact 6-10), Bob=3 (adjacent 0-5)
    const lbRes = await request(app).get('/api/matches/demo/leaderboard');
    assert.equal(lbRes.status, 200);
    assert.equal(lbRes.body.leaderboard.length, 2);
    assert.equal(lbRes.body.leaderboard[0].name, 'Alice Fan');
    assert.equal(lbRes.body.leaderboard[0].totalPoints, 10);
    assert.equal(lbRes.body.leaderboard[1].name, 'Bob Fan');
    assert.equal(lbRes.body.leaderboard[1].totalPoints, 3);
  });

  it('POST /api/matches/:id/ask answers using grounded DB facts', async () => {
    const res = await request(app)
      .post('/api/matches/demo/ask')
      .send({ question: 'How many wickets have fallen?' });
    assert.equal(res.status, 200);
    assert.equal(res.body.grounded, true);
    assert.match(res.body.answer, /1 wicket/);
    assert.equal(res.body.facts.scoreboard.runs, 8);
    assert.equal(res.body.facts.scoreboard.wickets, 1);
    assert.equal(res.body.facts.scoreboard.overs, '1.0');
  });

  it('POST /api/matches/:id/chat blocks abusive content (422) and enforces 5 msgs / 10s rate limit (429)', async () => {
    chatRateLimiter.reset();

    // Unauthenticated rejected
    const noAuth = await request(app).post('/api/matches/demo/chat').send({ text: 'Hello!' });
    assert.equal(noAuth.status, 401);

    // Abusive message returns 422
    const blocked = await request(app)
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ text: 'Shut up you asshole!' });
    assert.equal(blocked.status, 422);

    // First 5 clean messages succeed (use fan2Token so clean bucket)
    for (let i = 1; i <= 5; i += 1) {
      const ok = await request(app)
        .post('/api/matches/demo/chat')
        .set('Authorization', `Bearer ${fan2Token}`)
        .send({ text: `Great match message #${i}!` });
      assert.equal(ok.status, 201);
    }

    // 6th message within 10 seconds returns 429
    const limited = await request(app)
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${fan2Token}`)
      .send({ text: 'Message #6 should be rate limited' });
    assert.equal(limited.status, 429);
  });
});
