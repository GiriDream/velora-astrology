/**
 * models/ChatHistory.js — Context-aware AI Astrologer conversation history
 */
const mongoose = require('mongoose');

const ChatMessageSchema = new mongoose.Schema({
  role: { type: String, enum: ['user', 'assistant'], required: true },
  content: { type: String, required: true },
  provider: { type: String, default: 'rule-based' },
  groundedFactsUsed: { type: [String], default: [] },
  createdAt: { type: Date, default: Date.now },
}, { _id: false });

const ChatHistorySchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  profileId: { type: mongoose.Schema.Types.ObjectId, ref: 'KundliProfile', required: true },
  messages: { type: [ChatMessageSchema], default: [] },
}, { timestamps: true });

ChatHistorySchema.index({ userId: 1, profileId: 1 }, { unique: true });

module.exports = mongoose.model('ChatHistory', ChatHistorySchema);
