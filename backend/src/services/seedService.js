import bcrypt from 'bcryptjs';
import { env } from '../config/env.js';
import { User, Match } from '../models/index.js';
import { DEMO_TEAMS } from '../utils/cricketData.js';
import { logger } from '../utils/logger.js';

export function buildFreshInnings(teams, cycle = 1) {
  const firstBatting = cycle % 2 === 1 ? teams.home : teams.away;
  const firstBowling = cycle % 2 === 1 ? teams.away : teams.home;
  return [
    {
      inningsNumber: 1,
      battingTeam: firstBatting.name,
      bowlingTeam: firstBowling.name,
      runs: 0,
      wickets: 0,
      legalBalls: 0,
      extras: 0,
      fours: 0,
      sixes: 0,
      oversFormatted: '0.0',
      runRate: 0,
      isComplete: false,
    },
    {
      inningsNumber: 2,
      battingTeam: firstBowling.name,
      bowlingTeam: firstBatting.name,
      runs: 0,
      wickets: 0,
      legalBalls: 0,
      extras: 0,
      fours: 0,
      sixes: 0,
      oversFormatted: '0.0',
      runRate: 0,
      isComplete: false,
    },
  ];
}

export async function seedAdminUser() {
  const existing = await User.findOne({ email: env.adminEmail });
  if (existing) {
    if (existing.role !== 'admin') {
      existing.role = 'admin';
      await existing.save();
    }
    return existing;
  }

  const passwordHash = await bcrypt.hash(env.adminPassword, 10);
  const admin = await User.create({
    name: env.adminName,
    email: env.adminEmail,
    passwordHash,
    role: 'admin',
  });
  logger.info('Seeded default admin account', { email: env.adminEmail });
  return admin;
}

export async function ensureDemoMatch(matchId = env.demoMatchId) {
  let match = await Match.findOne({ matchId });
  if (match) {
    return match;
  }

  match = await Match.create({
    matchId,
    title: `${DEMO_TEAMS.home.name} vs ${DEMO_TEAMS.away.name}`,
    series: 'Krikbuzz Live Premier T20',
    format: 'T20',
    venue: 'Wankhede Stadium, Mumbai',
    status: 'live',
    maxOvers: 20,
    maxWickets: 10,
    teams: DEMO_TEAMS,
    cycle: 1,
    currentInnings: 1,
    target: null,
    innings: buildFreshInnings(DEMO_TEAMS, 1),
    lastSeq: 0,
    strikerIndex: 0,
    nonStrikerIndex: 1,
    nextBatterIndex: 2,
    bowlerIndex: 0,
  });

  logger.info('Created always-live demo match', { matchId });
  return match;
}
