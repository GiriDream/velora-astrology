/**
 * models/AccuracyFeedback.js — Past Event Validation ("Life Audit") Yes/No records
 */
const mongoose = require('mongoose');

const AccuracyFeedbackSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  profileId: { type: mongoose.Schema.Types.ObjectId, ref: 'KundliProfile', required: true },
  eventId: { type: String, required: true },
  rangeLabel: { type: String, required: true },
  category: { type: String, required: true },
  astroBasis: { type: String, required: true },
  verdict: { type: String, enum: ['yes', 'partial', 'no'], required: true },
  note: { type: String, default: '', maxlength: 500 },
}, { timestamps: true });

AccuracyFeedbackSchema.index({ userId: 1, profileId: 1, eventId: 1 }, { unique: true });
AccuracyFeedbackSchema.index({ userId: 1, profileId: 1, createdAt: -1 });

module.exports = mongoose.model('AccuracyFeedback', AccuracyFeedbackSchema);
