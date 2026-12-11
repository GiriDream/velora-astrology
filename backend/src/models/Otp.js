/**
 * models/Otp.js: one-time verification codes (email / mobile).
 * Only an HMAC of the code is stored, never the code itself. `purgeAt` (TTL index) removes the record
 * once its one-hour send window is over; `expiresAt` is the code's own (short) validity.
 */
const mongoose = require('mongoose');

const OtpSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  channel: { type: String, enum: ['email', 'mobile'], required: true },
  target: { type: String, required: true },       // the email/phone the code was sent to
  codeHash: { type: String, required: true, select: false },
  expiresAt: { type: Date, required: true },
  attempts: { type: Number, default: 0 },
  lastSentAt: { type: Date, required: true },
  sendCount: { type: Number, default: 1 },
  sendWindowStart: { type: Date, required: true },
  purgeAt: { type: Date, required: true },
}, { timestamps: true });

OtpSchema.index({ userId: 1, channel: 1 }, { unique: true });
OtpSchema.index({ purgeAt: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.model('Otp', OtpSchema);
