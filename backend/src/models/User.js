/**
 * models/User.js — User account & JWT refresh-token rotation state
 */
const mongoose = require('mongoose');

const RefreshTokenSchema = new mongoose.Schema({
  tokenHash: { type: String, required: true },
  expiresAt: { type: Date, required: true },
  createdAt: { type: Date, default: Date.now },
}, { _id: false });

const UserSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 120 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
  // Mobile number in E.164 form (for example +919876543210). Unique when present (legacy accounts have none).
  phone: { type: String, unique: true, sparse: true, trim: true, default: undefined },
  // At least one of these must be true before the account can use the app (verified by one-time code).
  emailVerified: { type: Boolean, default: false },
  phoneVerified: { type: Boolean, default: false },
  emailVerifiedAt: { type: Date, default: null },
  phoneVerifiedAt: { type: Date, default: null },
  passwordHash: { type: String, required: true, select: false },
  gender: { type: String, enum: ['male', 'female', 'other'], default: 'other' },
  role: { type: String, enum: ['user', 'admin'], default: 'user', index: true },
  isBlocked: { type: Boolean, default: false, index: true },
  blockedAt: { type: Date, default: null },
  blockedReason: { type: String, default: '', maxlength: 300 },
  lastLoginAt: { type: Date, default: null },
  primaryProfileId: { type: mongoose.Schema.Types.ObjectId, ref: 'KundliProfile', default: null },
  refreshTokens: { type: [RefreshTokenSchema], default: [], select: false },
  // Incremented to revoke all outstanding access tokens (token reuse detected, password change, ...).
  tokenVersion: { type: Number, default: 0 },
  // Brute-force protection (per account).
  failedLoginCount: { type: Number, default: 0, select: false },
  lockUntil: { type: Date, default: null, select: false },
}, { timestamps: true });

UserSchema.index({ createdAt: -1 });

UserSchema.set('toJSON', {
  transform: (_doc, ret) => {
    delete ret.passwordHash;
    delete ret.refreshTokens;
    delete ret.tokenVersion;
    delete ret.failedLoginCount;
    delete ret.lockUntil;
    delete ret.__v;
    return ret;
  },
});

module.exports = mongoose.model('User', UserSchema);
