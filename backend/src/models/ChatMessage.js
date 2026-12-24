import mongoose from 'mongoose';

const chatMessageSchema = new mongoose.Schema(
  {
    matchId: { type: String, required: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    userName: { type: String, required: true },
    userRole: { type: String, enum: ['fan', 'admin'], default: 'fan' },
    text: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 500,
    },
    moderationStatus: {
      type: String,
      enum: ['approved'],
      default: 'approved',
    },
    moderationSource: {
      type: String,
      enum: ['rules', 'ai', 'rules_fallback'],
      default: 'rules',
    },
    timestamp: { type: Date, default: Date.now },
  },
  {
    versionKey: false,
  }
);

chatMessageSchema.index({ matchId: 1, timestamp: -1 });

export const ChatMessage =
  mongoose.models.ChatMessage || mongoose.model('ChatMessage', chatMessageSchema);
