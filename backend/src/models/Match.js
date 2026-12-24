import mongoose from 'mongoose';

const teamSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    shortName: { type: String, required: true },
    color: { type: String, default: '#059669' },
    squad: { type: [String], default: [] },
    bowlers: { type: [String], default: [] },
  },
  { _id: false }
);

const inningsSnapshotSchema = new mongoose.Schema(
  {
    inningsNumber: { type: Number, required: true, enum: [1, 2] },
    battingTeam: { type: String, required: true },
    bowlingTeam: { type: String, required: true },
    runs: { type: Number, default: 0 },
    wickets: { type: Number, default: 0 },
    legalBalls: { type: Number, default: 0 },
    extras: { type: Number, default: 0 },
    fours: { type: Number, default: 0 },
    sixes: { type: Number, default: 0 },
    oversFormatted: { type: String, default: '0.0' },
    runRate: { type: Number, default: 0 },
    isComplete: { type: Boolean, default: false },
  },
  { _id: false }
);

const matchSchema = new mongoose.Schema(
  {
    matchId: {
      type: String,
      required: true,
      unique: true,
      index: true,
      trim: true,
    },
    title: { type: String, required: true },
    series: { type: String, default: 'Krikbuzz Live T20 Series' },
    format: { type: String, default: 'T20' },
    venue: { type: String, default: 'Wankhede Stadium, Mumbai' },
    status: {
      type: String,
      enum: ['scheduled', 'live', 'innings_break', 'completed'],
      default: 'live',
      index: true,
    },
    maxOvers: { type: Number, default: 20 },
    maxWickets: { type: Number, default: 10 },
    teams: {
      home: { type: teamSchema, required: true },
      away: { type: teamSchema, required: true },
    },
    cycle: { type: Number, default: 1 },
    currentInnings: { type: Number, enum: [1, 2], default: 1 },
    target: { type: Number, default: null },
    innings: { type: [inningsSnapshotSchema], default: [] },
    // Strictly increasing sequence number per match; never reset on cycle rollover
    lastSeq: { type: Number, default: 0 },
    // Internal simulation state pointers
    strikerIndex: { type: Number, default: 0 },
    nonStrikerIndex: { type: Number, default: 1 },
    nextBatterIndex: { type: Number, default: 2 },
    bowlerIndex: { type: Number, default: 0 },
    recentResult: { type: String, default: null },
    lastBallAt: { type: Date, default: null },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

export const Match = mongoose.models.Match || mongoose.model('Match', matchSchema);
