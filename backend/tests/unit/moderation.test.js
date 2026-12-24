import test from 'node:test';
import assert from 'node:assert/strict';
import {
  runRuleBasedModeration,
  buildFallbackCommentary,
  buildGroundedFallbackAnswer,
} from '../../src/services/aiService.js';

test('runRuleBasedModeration blocks abuse and allows normal cricket banter', () => {
  assert.equal(runRuleBasedModeration('What a brilliant six! Go Mumbai!').allowed, true);
  assert.equal(runRuleBasedModeration('Bowler needs to hit a good length here.').allowed, true);

  assert.equal(runRuleBasedModeration('You are a total idiot and asshole').allowed, false);
  assert.equal(runRuleBasedModeration('I will kill you').allowed, false);
  assert.equal(runRuleBasedModeration('aaaaaaaaaaaaaaaaaaaa').allowed, false);
});

test('buildFallbackCommentary uses only supplied delivery facts', () => {
  const line = buildFallbackCommentary({
    overLabel: '1.4',
    bowler: 'Deepak Chahar',
    batsman: 'Rohit Nair',
    eventType: 'four',
    runsOffBat: 4,
    extraRuns: 0,
    totalRuns: 4,
    wicketType: null,
    bowlingTeam: 'Chennai Titans',
  });
  assert.match(line, /Deepak Chahar/);
  assert.match(line, /Rohit Nair/);
  assert.match(line, /FOUR/);
  assert.match(line, /1\.4/);
});

test('buildGroundedFallbackAnswer reports unavailable data honestly', () => {
  const emptyAnswer = buildGroundedFallbackAnswer('Who is the top scorer?', {
    totalDeliveriesInMatch: 0,
    scoreboard: { runs: 0, wickets: 0, overs: '0.0', runRate: 0, innings: 1, target: null, requiredRunRate: null },
  });
  assert.match(emptyAnswer, /does not yet contain/i);

  const facts = {
    totalDeliveriesInMatch: 6,
    battingTeam: 'Mumbai Mavericks',
    scoreboard: { runs: 10, wickets: 1, overs: '1.0', runRate: 10, innings: 1, target: null, requiredRunRate: null },
    topScorer: { name: 'Rohit Nair', runs: 8, balls: 4, fours: 2, sixes: 0, strikeRate: 200 },
    batters: [{ name: 'Rohit Nair', runs: 8, balls: 4, fours: 2, sixes: 0, strikeRate: 200, isOut: false }],
    bowlers: [{ name: 'Deepak Chahar', overs: '1.0', runsConceded: 10, wickets: 1, economy: 10 }],
    topBowler: { name: 'Deepak Chahar', overs: '1.0', runsConceded: 10, wickets: 1, economy: 10 },
    lastOver: {
      over: 0,
      bowler: 'Deepak Chahar',
      totalRuns: 10,
      wickets: 1,
      balls: [{ outcomeLabel: '4' }, { outcomeLabel: '4' }, { outcomeLabel: 'W' }],
    },
  };

  assert.match(buildGroundedFallbackAnswer('Who is the top scorer?', facts), /Rohit Nair.*8 runs/);
  assert.match(buildGroundedFallbackAnswer('What is the current run rate?', facts), /10/);
  assert.match(buildGroundedFallbackAnswer('How many wickets have fallen?', facts), /1 wicket/);
  assert.match(buildGroundedFallbackAnswer('What happened in the last over?', facts), /Deepak Chahar.*10 runs/);
  assert.match(buildGroundedFallbackAnswer('Who won the toss?', facts), /does not contain/i);
});
