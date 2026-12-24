import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatOvers,
  calculateRunRate,
  calculateRequiredRunRate,
  computeScoreboardFromBalls,
} from '../../src/services/scoreboard.js';

test('formatOvers converts legal balls to cricket overs notation', () => {
  assert.equal(formatOvers(0), '0.0');
  assert.equal(formatOvers(1), '0.1');
  assert.equal(formatOvers(5), '0.5');
  assert.equal(formatOvers(6), '1.0');
  assert.equal(formatOvers(13), '2.1');
  assert.equal(formatOvers(120), '20.0');
});

test('calculateRunRate computes runs per over accurately', () => {
  assert.equal(calculateRunRate(0, 0), 0);
  assert.equal(calculateRunRate(12, 6), 12);
  assert.equal(calculateRunRate(45, 30), 9);
  assert.equal(calculateRunRate(10, 8), 7.5);
});

test('calculateRequiredRunRate handles chasing scenarios', () => {
  assert.equal(calculateRequiredRunRate(null, 50, 30), null);
  assert.equal(calculateRequiredRunRate(100, 100, 60), 0);
  assert.equal(calculateRequiredRunRate(150, 90, 60, 20), 6);
  assert.equal(calculateRequiredRunRate(150, 140, 120, 20), null);
});

test('computeScoreboardFromBalls ignores wides/no-balls in legal overs count', () => {
  const balls = [
    { innings: 1, totalRuns: 4, runsOffBat: 4, extraRuns: 0, isLegal: true, isWicket: false },
    { innings: 1, totalRuns: 1, runsOffBat: 0, extraRuns: 1, isLegal: false, isWicket: false }, // wide
    { innings: 1, totalRuns: 7, runsOffBat: 6, extraRuns: 1, isLegal: false, isWicket: false }, // no-ball + 6
    { innings: 1, totalRuns: 0, runsOffBat: 0, extraRuns: 0, isLegal: true, isWicket: true }, // wicket
    { innings: 1, totalRuns: 2, runsOffBat: 2, extraRuns: 0, isLegal: true, isWicket: false },
    { innings: 2, totalRuns: 6, runsOffBat: 6, extraRuns: 0, isLegal: true, isWicket: false }, // other innings ignored
  ];

  const sb = computeScoreboardFromBalls(balls, { innings: 1, target: null, maxOvers: 20 });
  assert.equal(sb.runs, 14);
  assert.equal(sb.wickets, 1);
  assert.equal(sb.legalBalls, 3);
  assert.equal(sb.overs, '0.3');
  assert.equal(sb.extras, 2);
  assert.equal(sb.fours, 1);
  assert.equal(sb.sixes, 1);
  assert.equal(sb.runRate, 28);
});
