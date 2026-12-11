/**
 * models/KundliProfile.js — Complete deterministic Kundli snapshot
 * Stores D1 (Rasi), D9 (Navamsa), D10 (Dasamsa), Shadbala, Detected Yogas with
 * exact activation windows, and 100-year Vimshottari Dasha timeline.
 */
const mongoose = require('mongoose');

const BirthInputSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  gender: { type: String, enum: ['male', 'female', 'other'], default: 'other' },
  dateLocal: { type: String, required: true }, // YYYY-MM-DD
  timeLocal: { type: String, required: true }, // HH:mm or HH:mm:ss
  placeName: { type: String, required: true, trim: true },
  lat: { type: Number, required: true, min: -90, max: 90 },
  lon: { type: Number, required: true, min: -180, max: 180 },
  tzIdentifier: { type: String, required: true }, // IANA tzdb id e.g. Asia/Kolkata
}, { _id: false });

const ActivationWindowSchema = new mongoose.Schema({
  mdLord: String,
  adLord: String,
  dashaLabel: String,
  matchType: String,
  startJD: Number,
  endJD: Number,
  startDate: String,
  endDate: String,
  rangeLabel: String,
  dashaRangeLabel: String,
  precision: String,
  manifestWindows: [mongoose.Schema.Types.Mixed],
  manifestActiveNow: Boolean,
  transitSupport: String,
  confidence: Number,
  isCurrent: Boolean,
  isPast: Boolean,
  isUpcoming: Boolean,
}, { _id: false });

const DetectedYogaSchema = new mongoose.Schema({
  id: { type: String, required: true },
  name: { type: String, required: true },
  category: { type: String, required: true },
  polarity: { type: String, enum: ['benefic', 'challenging', 'neutral'], required: true },
  cancelled: { type: Boolean, default: false },
  formingPlanets: [String],
  housesInvolved: [Number],
  targetSigns: [Number],
  strengthScore: Number,
  strength: String,
  d9Verified: Boolean,
  effect: String,
  ruleMatched: String,
  activationWindows: [ActivationWindowSchema],
  currentWindow: { type: ActivationWindowSchema, default: null },
  nextWindow: { type: ActivationWindowSchema, default: null },
  bestUpcomingWindow: { type: ActivationWindowSchema, default: null },
}, { _id: false });

const KundliProfileSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  label: { type: String, default: 'Self', trim: true },
  isPrimary: { type: Boolean, default: false },
  birthInput: { type: BirthInputSchema, required: true },
  engineVersion: { type: String, required: true },
  ephemerisDriver: { type: String, required: true },
  ayanamsaSystem: { type: String, default: 'Lahiri (Chitrapaksha)' },
  ayanamsaDegrees: Number,
  resolvedInstant: {
    epochMs: Number,
    jdUT: Number,
    utcISO: String,
    offsetMinutes: Number,
    isInDST: Boolean,
    zoneAbbreviation: String,
    warnings: [String],
  },
  // D1, D9, D10 stored cleanly (D9 & D10 also nested under d1.divisional for engine parity)
  d1: { type: mongoose.Schema.Types.Mixed, required: true },
  d9: { type: mongoose.Schema.Types.Mixed, required: true },
  d10: { type: mongoose.Schema.Types.Mixed, required: true },
  shadbala: { type: mongoose.Schema.Types.Mixed, required: true },
  yogas: { type: [DetectedYogaSchema], default: [] },
  dashaTimeline: { type: mongoose.Schema.Types.Mixed, required: true },
}, { timestamps: true });

KundliProfileSchema.index({ userId: 1, isPrimary: -1, createdAt: -1 });
KundliProfileSchema.index({ userId: 1, createdAt: -1 });

module.exports = mongoose.model('KundliProfile', KundliProfileSchema);
