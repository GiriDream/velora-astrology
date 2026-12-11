/**
 * models/PredictionTimeline.js — Cached Dasha, Gochara, 10-yr Zones,
 *                                Past Life Audit, Life Pillars & AI Synthesis
 */
const mongoose = require('mongoose');

const FutureZoneSchema = new mongoose.Schema({
  dashaLabel: String,
  mdLord: String,
  adLord: String,
  startJD: Number,
  endJD: Number,
  startDate: String,
  endDate: String,
  rangeLabel: String,
  dashaScore: Number,
  transitScore: Number,
  compositeScore: Number,
  zone: { type: String, enum: ['green', 'yellow', 'red'] },
  focusAreas: [String],
  activeYogaNames: [String],
  transitAlerts: [String],
  guidance: String,
  // v1.1 scan fields
  durationMonths: Number,
  intensity: String,
  doubleTransitHouses: [Number],
  segments: [mongoose.Schema.Types.Mixed],
  triggers: [mongoose.Schema.Types.Mixed],
}, { _id: false });

const PastAuditEventSchema = new mongoose.Schema({
  eventId: { type: String, required: true },
  mdLord: String,
  adLord: String,
  dashaLabel: String,
  startJD: Number,
  endJD: Number,
  startDate: String,
  endDate: String,
  rangeLabel: String,
  category: String,
  predictedTheme: String,
  astroBasis: String,
  polarity: { type: String, enum: ['favorable', 'challenging'] },
  salience: Number,
  // v1.1 audit fields
  type: String,
  areaKey: String,
  ageRange: String,
  factors: [String],
  confidence: Number,
  question: String,
  order: Number,
}, { _id: false });

const PredictionTimelineSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  profileId: { type: mongoose.Schema.Types.ObjectId, ref: 'KundliProfile', required: true, unique: true },
  engineVersion: { type: String, required: true },
  generatedAt: { type: Date, default: Date.now },
  currentDasha: { type: mongoose.Schema.Types.Mixed, required: true },
  currentGochara: { type: mongoose.Schema.Types.Mixed, required: true },
  futureTimeline: {
    horizonYears: { type: Number, default: 10 },
    generatedAtISO: String,
    method: String,
    baseline: mongoose.Schema.Types.Mixed,
    windows: [FutureZoneSchema],
    monthly: [mongoose.Schema.Types.Mixed],
    summary: mongoose.Schema.Types.Mixed,
  },
  pastAudit: {
    eligible: Boolean,
    reason: String,
    method: String,
    events: [PastAuditEventSchema],
  },
  lifePillars: { type: mongoose.Schema.Types.Mixed, required: true },
  aiInterpretation: {
    provider: String,
    generatedAt: Date,
    structured: { type: mongoose.Schema.Types.Mixed, default: null },
  },
}, { timestamps: true });

PredictionTimelineSchema.index({ profileId: 1, userId: 1 });

module.exports = mongoose.model('PredictionTimeline', PredictionTimelineSchema);
