import mongoose from 'mongoose';

const scoreboardSnapshotSchema = new mongoose.Schema(
  {
    runs: { type: Number, required: true },
    wickets: { type: Number, required: true },
    legalBalls: { type: Number, required: true },
    overs: { type: String, required: true },
    runRate: { type: Number, required: true },
    innings: { type: Number, required: true },
    target: { type: Number, default: null },
    requiredRunRate: { type: Number, default: null },
  },
  { _id: false }
);

const ballSchema = new mongoose.Schema(
  {
    matchId: { type: String, required: true },
    seq: { type: Number, required: true },
    cycle: { type: Number, required: true, default: 1 },
    innings: { type: Number, required: true, enum: [1, 2] },
    // 0-indexed over number (0 = first over, 1 = second over, ...)
    over: { type: Number, required: true, min: 0 },
    // Delivery number within over (1..6 for legal balls; tracks next legal slot for extras)
    ball: { type: Number, required: true, min: 1 },
    overLabel: { type: String, required: true },
    legalBallInInnings: { type: Number, required: true, min: 0 },
    isLegal: { type: Boolean, required: true },
    eventType: {
      type: String,
      required: true,
      enum: ['dot', 'run', 'four', 'six', 'wicket', 'wide', 'noball'],
    },
    outcomeLabel: { type: String, required: true },
    runsOffBat: { type: Number, required: true, default: 0 },
    extraRuns: { type: Number, required: true, default: 0 },
    totalRuns: { type: Number, required: true, default: 0 },
    isWicket: { type: Boolean, required: true, default: false },
    wicketType: { type: String, default: null },
    batsman: { type: String, required: true },
    nonStriker: { type: String, required: true },
    bowler: { type: String, required: true },
    battingTeam: { type: String, required: true },
    bowlingTeam: { type: String, required: true },
    scoreboard: { type: scoreboardSnapshotSchema, required: true },
    commentary: { type: String, required: true },
    aiCommentary: { type: String, default: null },
    commentarySource: {
      type: String,
      enum: ['pending', 'ai', 'fallback'],
      default: 'pending',
    },
    timestamp: { type: Date, default: Date.now },
  },
  {
    versionKey: false,
  }
);

// Guarantees strictly unique, ordered sequence numbers per match
ballSchema.index({ matchId: 1, seq: 1 }, { unique: true });
ballSchema.index({ matchId: 1, cycle: 1, innings: 1, over: 1, seq: 1 });
ballSchema.index({ matchId: 1, cycle: 1, innings: 1, batsman: 1 });
ballSchema.index({ matchId: 1, cycle: 1, innings: 1, bowler: 1 });

export const Ball = mongoose.models.Ball || mongoose.model('Ball', ballSchema);
