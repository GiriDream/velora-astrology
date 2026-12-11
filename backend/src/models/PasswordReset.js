/**
 * models/PasswordReset.js: one-time codes for resetting a forgotten password.
 * Same shape and rules as models/Otp.js (hash only, short expiry, attempt counter), kept in its own collection
 * so a reset code can never be confused with, or collide with, an email/mobile verification code.
 */
const mongoose = require('mongoose');

const PasswordResetSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  channel: { type: String, enum: ['email', 'mobile'], required: true },
  target: { type: String, required: true },
  codeHash: { type: String, required: true, select: false },
  resetTokenHash: { type: String, default: null, select: false },
  verifiedAt: { type: Date, default: null },
  expiresAt: { type: Date, required: true },
  attempts: { type: Number, default: 0 },
  lastSentAt: { type: Date, required: true },
  sendCount: { type: Number, default: 1 },
  sendWindowStart: { type: Date, required: true },
  purgeAt: { type: Date, required: true },
}, { timestamps: true });

PasswordResetSchema.index({ userId: 1, channel: 1 }, { unique: true });
PasswordResetSchema.index({ purgeAt: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.model('PasswordReset', PasswordResetSchema);
