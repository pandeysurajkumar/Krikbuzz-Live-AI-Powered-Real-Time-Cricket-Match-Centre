import test from 'node:test';
import assert from 'node:assert/strict';
import { getPredictionBucket, scorePrediction } from '../../src/services/scoreboard.js';

test('getPredictionBucket maps run totals to exact buckets', () => {
  assert.equal(getPredictionBucket(0), '0-5');
  assert.equal(getPredictionBucket(5), '0-5');
  assert.equal(getPredictionBucket(6), '6-10');
  assert.equal(getPredictionBucket(10), '6-10');
  assert.equal(getPredictionBucket(11), '11+');
  assert.equal(getPredictionBucket(24), '11+');
});

test('scorePrediction awards 10 for exact, 3 for adjacent, and 0 otherwise', () => {
  // Exact hits
  assert.deepEqual(scorePrediction('0-5', 3), { actualRuns: 3, actualBucket: '0-5', points: 10 });
  assert.deepEqual(scorePrediction('6-10', 8), { actualRuns: 8, actualBucket: '6-10', points: 10 });
  assert.deepEqual(scorePrediction('11+', 15), { actualRuns: 15, actualBucket: '11+', points: 10 });

  // Adjacent hits
  assert.deepEqual(scorePrediction('0-5', 7), { actualRuns: 7, actualBucket: '6-10', points: 3 });
  assert.deepEqual(scorePrediction('6-10', 4), { actualRuns: 4, actualBucket: '0-5', points: 3 });
  assert.deepEqual(scorePrediction('6-10', 12), { actualRuns: 12, actualBucket: '11+', points: 3 });
  assert.deepEqual(scorePrediction('11+', 9), { actualRuns: 9, actualBucket: '6-10', points: 3 });

  // Misses
  assert.deepEqual(scorePrediction('0-5', 14), { actualRuns: 14, actualBucket: '11+', points: 0 });
  assert.deepEqual(scorePrediction('11+', 2), { actualRuns: 2, actualBucket: '0-5', points: 0 });
});
