/**
 * routes/auth.js — Authentication
 *
 * Register, Login (with lockout), Refresh (HttpOnly-cookie rotation + reuse detection),
 * Logout, Me, and secure Account Deletion.
 *
 * Session model:
 *  - access token  -> JSON body, kept in browser MEMORY only (short-lived, 15m)
 *  - refresh token -> HttpOnly + Secure + SameSite cookie scoped to /api/auth (never readable by JS)
 */
const crypto = require('crypto');
const express = require('express');
const bcrypt = require('bcryptjs');
const { z } = require('zod');
const env = require('../config/env');
const User = require('../models/User');
const KundliProfile = require('../models/KundliProfile');
const PredictionTimeline = require('../models/PredictionTimeline');
const AccuracyFeedback = require('../models/AccuracyFeedback');
const ChatHistory = require('../models/ChatHistory');
const Otp = require('../models/Otp');
const PasswordReset = require('../models/PasswordReset');
const {
  requestOtp, checkOtp, verifyResetOtp, consumeResetToken, channelsAvailable,
} = require('../services/otp');
const { channelEnabled } = require('../services/otpProviders');
const { normalizePhone } = require('../utils/phone');
const { HttpError } = require('../utils/httpError');
const { validateBody } = require('../middleware/validate');
const { csrfGuard } = require('../middleware/csrf');
const {
  loginLimiter, loginIpLimiter, registerLimiter, refreshLimiter, deleteAccountLimiter, otpSendLimiter, otpVerifyLimiter, forgotLimiter, resetLimiter,
} = require('../middleware/rateLimits');
const {
  hashToken, signAccessToken, signRefreshToken, verifyRefreshToken, requireAuth, forgetUser, primeUserCache,
} = require('../middleware/auth');
const { invalidateUserCaches } = require('../services/astroCache');
const { execQuery } = require('../utils/mongooseLean');
const { parseDurationMs } = require('../utils/duration');
const { checkPassword } = require('../utils/passwordPolicy');

const router = express.Router();

const REFRESH_COOKIE = 'velora_rt';
const REFRESH_TTL_MS = parseDurationMs(env.JWT_REFRESH_EXPIRES_IN, 7 * 24 * 60 * 60 * 1000);
const BCRYPT_COST = env.BCRYPT_COST;
// Used to equalise timing when the email is unknown (avoids user enumeration by response time).
let dummyHashPromise = null;
// Computed lazily (and asynchronously) so startup is not blocked by a slow synchronous bcrypt call.
const dummyHash = () => {
  dummyHashPromise = dummyHashPromise || bcrypt.hash('timing-equaliser-not-a-real-password', BCRYPT_COST);
  return dummyHashPromise;
};

const cookieBase = () => ({
  httpOnly: true,
  secure: env.COOKIE_SECURE_BOOL,
  sameSite: env.COOKIE_SAMESITE,
  path: '/api/auth',
});
const setRefreshCookie = (res, token) => res.cookie(REFRESH_COOKIE, token, { ...cookieBase(), maxAge: REFRESH_TTL_MS });
const clearRefreshCookie = (res) => res.clearCookie(REFRESH_COOKIE, cookieBase());

const RegisterSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().max(254).email().toLowerCase(),
  // International format with country code, for example +919876543210
  phone: z.string().trim().min(8).max(24),
  password: z.string().max(128),
  gender: z.enum(['male', 'female', 'other']).optional().default('other'),
}).superRefine((val, ctx) => {
  const problem = checkPassword(val.password, val.email);
  if (problem) ctx.addIssue({ code: 'custom', path: ['password'], message: problem });
  if (!normalizePhone(val.phone)) {
    ctx.addIssue({ code: 'custom', path: ['phone'], message: 'Enter a valid mobile number with country code, for example +919876543210' });
  }
});

const OtpChannelSchema = z.object({ channel: z.enum(['email', 'mobile']) });
const OtpVerifySchema = z.object({ channel: z.enum(['email', 'mobile']), code: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit code') });
const IdentifierSchema = z.string().trim().min(3).max(254);
const ForgotSchema = z.object({
  email: IdentifierSchema.optional(),
  identifier: IdentifierSchema.optional(),
}).refine((v) => Boolean(v.email || v.identifier), { message: 'Email is required' });
const VerifyResetOtpSchema = z.object({
  email: IdentifierSchema.optional(),
  identifier: IdentifierSchema.optional(),
  code: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit code'),
}).refine((v) => Boolean(v.email || v.identifier), { message: 'Email is required' });
const ResetSchema = z.object({
  email: IdentifierSchema.optional(),
  identifier: IdentifierSchema.optional(),
  code: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit code').optional(),
  resetToken: z.string().trim().min(32).max(256).optional(),
  newPassword: z.string().min(1).max(128),
}).refine((v) => Boolean(v.email || v.identifier), { message: 'Email is required' })
  .refine((v) => Boolean(v.code || v.resetToken), { message: 'Verification code or reset token is required' });
const PhoneSchema = z.object({
  phone: z.string().trim().min(8).max(24).refine((v) => Boolean(normalizePhone(v)), 'Enter a valid mobile number with country code, for example +919876543210'),
});

const LoginSchema = z.object({
  email: z.string().trim().max(254).email().toLowerCase(),
  password: z.string().min(1).max(128),
});

const DeleteAccountSchema = z.object({
  password: z.string().min(1).max(128),
});

/** Public view of the account, including whether it has passed verification (email OR mobile). */
function serializeUser(user) {
  let json;
  if (typeof user.toJSON === 'function') {
    json = user.toJSON();
  } else {
    const {
      passwordHash, refreshTokens, tokenVersion, failedLoginCount, lockUntil, __v, ...rest
    } = user; // eslint-disable-line no-unused-vars
    json = rest;
  }
  json.verified = Boolean(user.emailVerified || user.phoneVerified);
  return json;
}

const STALE_UNVERIFIED_MS = 30 * 60 * 1000;

/**
 * Registrations that were never verified must not lock an email/number forever (squatting). An account is
 * released only if it was created through the OTP flow (has a phone), has no verified channel, holds no data
 * and is older than 30 minutes. Legacy accounts are never touched.
 */
async function releaseStaleUnverified(existing) {
  if (!existing || existing.phone === undefined || existing.phone === null) return false;
  if (existing.emailVerified || existing.phoneVerified) return false;
  if (Date.now() - new Date(existing.createdAt).getTime() < STALE_UNVERIFIED_MS) return false;
  if (await KundliProfile.exists({ userId: existing._id })) return false;
  await Promise.all([
    Otp.deleteMany({ userId: existing._id }),
    User.deleteOne({ _id: existing._id }),
  ]);
  return true;
}

async function issueSession(user, res, { clearLock = false, primeCache = false, updateLastLogin = false, promoteAdmin = false } = {}) {
  const accessToken = signAccessToken(user);
  const refreshToken = signRefreshToken(user, crypto.randomUUID());
  const now = new Date();
  const expiresAt = new Date(Date.now() + REFRESH_TTL_MS);

  // Cap active refresh sessions to the last 5 devices
  const existing = (user.refreshTokens || []).filter((t) => new Date(t.expiresAt) > now).slice(-4);
  const nextTokens = [...existing, { tokenHash: hashToken(refreshToken), expiresAt }];
  user.refreshTokens = nextTokens;

  const patch = { refreshTokens: nextTokens };
  if (clearLock) {
    patch.failedLoginCount = 0;
    patch.lockUntil = null;
    user.failedLoginCount = 0;
    user.lockUntil = null;
  }
  if (updateLastLogin) {
    patch.lastLoginAt = now;
    user.lastLoginAt = now;
  }
  if (promoteAdmin) {
    patch.role = 'admin';
    user.role = 'admin';
  }
  await User.updateOne({ _id: user._id }, { $set: patch });

  if (primeCache && primeUserCache) primeUserCache(user);

  setRefreshCookie(res, refreshToken);
  // The refresh token is intentionally NOT in the body: JavaScript must never see it.
  return { accessToken, user: serializeUser(user), otpChannels: channelsAvailable() };
}

router.post('/register', registerLimiter, validateBody(RegisterSchema), async (req, res, next) => {
  try {
    const { name, email, password, gender } = req.validatedBody;
    const phone = normalizePhone(req.validatedBody.phone);
    const taken = { error: 'An account with this email or mobile number already exists' };

    const [byEmail, byPhone] = await Promise.all([
      User.findOne({ email }).lean(),
      User.findOne({ phone }).lean(),
    ]);
    for (const existing of [byEmail, byPhone]) {
      // eslint-disable-next-line no-await-in-loop
      if (existing && !(await releaseStaleUnverified(existing))) return res.status(409).json(taken);
    }

    const passwordHash = await bcrypt.hash(password, BCRYPT_COST);
    const role = env.ADMIN_EMAIL_SET?.has(email) ? 'admin' : 'user';
    const user = await User.create({ name, email, phone, passwordHash, gender, role });
    const session = await issueSession(user, res, { updateLastLogin: true });
    return res.status(201).json(session);
  } catch (err) {
    return next(err);
  }
});

router.post('/login', loginIpLimiter, loginLimiter, validateBody(LoginSchema), async (req, res, next) => {
  try {
    const { email, password } = req.validatedBody;
    const user = await User.findOne({ email })
      .select('+passwordHash +refreshTokens +failedLoginCount +lockUntil')
      .lean();

    if (!user) {
      await bcrypt.compare(password, await dummyHash());
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    if (user.lockUntil && new Date(user.lockUntil) > new Date()) {
      await bcrypt.compare(password, await dummyHash());
      return res.status(429).json({ error: 'Too many failed attempts. Please try again later.' });
    }

    // A record without a usable hash (damaged/legacy document) must never crash the login: treat as invalid.
    if (typeof user.passwordHash !== 'string' || !user.passwordHash) {
      await bcrypt.compare(password, await dummyHash());
      // eslint-disable-next-line no-console
      console.warn(`[security] user ${user._id} has no passwordHash; login refused`);
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const ok = await bcrypt.compare(password, user.passwordHash);
    if (!ok) {
      const failed = (user.failedLoginCount || 0) + 1;
      const lock = failed >= env.AUTH_MAX_FAILED_LOGINS;
      await User.updateOne(
        { _id: user._id },
        { $set: { failedLoginCount: lock ? 0 : failed, lockUntil: lock ? new Date(Date.now() + env.AUTH_LOCK_MINUTES * 60_000) : null } }
      );
      // Security event (no password, no email): count only.
      // eslint-disable-next-line no-console
      if (lock) console.warn(`[security] account locked after ${failed} failed logins (user=${user._id})`);
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    if (user.isBlocked) {
      return res.status(403).json({ error: 'Your account has been suspended by an administrator.', code: 'ACCOUNT_BLOCKED' });
    }

    const clearLock = Boolean(user.failedLoginCount || user.lockUntil);
    const promoteAdmin = Boolean(env.ADMIN_EMAIL_SET?.has(email) && user.role !== 'admin');
    const session = await issueSession(user, res, { clearLock, primeCache: true, updateLastLogin: true, promoteAdmin });
    return res.json(session);
  } catch (err) {
    return next(err);
  }
});

router.post('/refresh', csrfGuard, refreshLimiter, async (req, res, next) => {
  try {
    const refreshToken = req.cookies?.[REFRESH_COOKIE];
    if (typeof refreshToken !== 'string' || refreshToken.length < 10) {
      return res.status(401).json({ error: 'Not signed in' });
    }
    let payload;
    try {
      payload = verifyRefreshToken(refreshToken);
    } catch {
      clearRefreshCookie(res);
      return res.status(401).json({ error: 'Invalid or expired session' });
    }

    const user = await User.findById(payload.sub).select('+refreshTokens').lean();
    if (!user) {
      clearRefreshCookie(res);
      return res.status(401).json({ error: 'Invalid or expired session' });
    }
    if (user.isBlocked) {
      await User.updateOne({ _id: user._id }, { $set: { refreshTokens: [] }, $inc: { tokenVersion: 1 } });
      if (forgetUser) forgetUser(user._id);
      clearRefreshCookie(res);
      return res.status(403).json({ error: 'Your account has been suspended by an administrator.', code: 'ACCOUNT_BLOCKED' });
    }

    const incomingHash = hashToken(refreshToken);
    const now = new Date();
    const matchIdx = (user.refreshTokens || []).findIndex(
      (t) => t.tokenHash === incomingHash && new Date(t.expiresAt) > now
    );
    if (matchIdx === -1) {
      // Reuse detection: an already-rotated token was replayed -> revoke ALL sessions, incl. access tokens.
      await User.updateOne(
        { _id: user._id },
        { $set: { refreshTokens: [], tokenVersion: (user.tokenVersion || 0) + 1 } }
      );
      if (forgetUser) forgetUser(user._id);
      clearRefreshCookie(res);
      // eslint-disable-next-line no-console
      console.warn(`[security] refresh token reuse detected, sessions revoked (user=${user._id})`);
      return res.status(401).json({ error: 'Session revoked. Please sign in again.' });
    }

    user.refreshTokens = (user.refreshTokens || []).filter((_, i) => i !== matchIdx); // rotate out the consumed token
    const session = await issueSession(user, res, { primeCache: true });
    return res.json(session);
  } catch (err) {
    return next(err);
  }
});

router.post('/logout', csrfGuard, async (req, res, next) => {
  try {
    const refreshToken = req.cookies?.[REFRESH_COOKIE];
    if (typeof refreshToken === 'string' && refreshToken) {
      try {
        const payload = verifyRefreshToken(refreshToken);
        const user = await User.findById(payload.sub).select('+refreshTokens').lean();
        if (user) {
          const h = hashToken(refreshToken);
          const remaining = (user.refreshTokens || []).filter((t) => t.tokenHash !== h);
          await User.updateOne({ _id: user._id }, { $set: { refreshTokens: remaining } });
        }
      } catch {
        // expired/invalid token: nothing to revoke server-side
      }
    }
    clearRefreshCookie(res);
    return res.json({ message: 'Logged out' });
  } catch (err) {
    return next(err);
  }
});

router.get('/me', requireAuth, async (req, res, next) => {
  try {
    const user = await execQuery(User.findById(req.user.id));
    if (!user) return res.status(404).json({ error: 'User not found' });
    return res.json({ user: serializeUser(user), otpChannels: channelsAvailable() });
  } catch (err) {
    return next(err);
  }
});

/**
 * DELETE /api/auth/me — permanently delete the account and ALL associated personal data
 * (birth charts, predictions, accuracy feedback, AI chat history). Requires the current password.
 * Data is removed first and the user record last, so a partial failure can simply be retried.
 */
router.delete('/me', requireAuth, deleteAccountLimiter, validateBody(DeleteAccountSchema), async (req, res, next) => {
  try {
    const user = await User.findById(req.user.id).select('+passwordHash');
    if (!user) return res.status(404).json({ error: 'User not found' });

    const ok = typeof user.passwordHash === 'string' && await bcrypt.compare(req.validatedBody.password, user.passwordHash);
    if (!ok) return res.status(403).json({ error: 'Incorrect password' });

    const filter = { userId: user._id };
    await Promise.all([
      Otp.deleteMany(filter),
      PasswordReset.deleteMany(filter),
      ChatHistory.deleteMany(filter),
      AccuracyFeedback.deleteMany(filter),
      PredictionTimeline.deleteMany(filter),
    ]);
    await KundliProfile.deleteMany(filter);
    await User.deleteOne({ _id: user._id });
    if (forgetUser) forgetUser(user._id);
    invalidateUserCaches(user._id);

    clearRefreshCookie(res);
    // eslint-disable-next-line no-console
    console.warn(`[security] account deleted (user=${user._id})`);
    return res.json({ message: 'Account and all associated data deleted' });
  } catch (err) {
    return next(err);
  }
});

// ---------------------------------------------------------------- forgotten password (exclusively via email OTP)

/** Finds the account by registered email address (password reset is email-only). */
async function findByEmail(emailOrIdentifier) {
  const raw = String(emailOrIdentifier || '').trim().toLowerCase();
  if (!raw.includes('@')) return null;
  return User.findOne({ email: raw });
}

/** Runs work after the response is sent, so response time does not reveal whether an account exists. */
function inBackground(fn) {
  setImmediate(() => {
    fn().catch((err) => {
      // eslint-disable-next-line no-console
      console.error(`[password-reset] background step failed: ${err.name}${err.statusCode ? ` ${err.statusCode}` : ''}`);
    });
  });
}

router.post('/password/forgot', forgotLimiter, validateBody(ForgotSchema), (req, res) => {
  const rawEmail = req.validatedBody.email || req.validatedBody.identifier;
  inBackground(async () => {
    const user = await findByEmail(rawEmail);
    if (!user || user.isBlocked) return;
    if (!user.emailVerified || !user.email || !channelEnabled('email')) return;
    try {
      await requestOtp(user, 'email', { model: PasswordReset, purpose: 'reset' });
    } catch (err) {
      if (err.name !== 'HttpError') throw err; // cooldown / caps are silent: the answer must not depend on the account
    }
  });
  // Same answer whether or not the account exists.
  return res.json({
    ok: true,
    message: 'If an account matches, a reset OTP has been sent to its registered email address.',
    resendIn: env.OTP_RESEND_SECONDS,
  });
});

router.post('/password/verify-otp', resetLimiter, validateBody(VerifyResetOtpSchema), async (req, res, next) => {
  try {
    const rawEmail = String(req.validatedBody.email || req.validatedBody.identifier || '').trim().toLowerCase();
    const { code } = req.validatedBody;
    const bad = new HttpError(400, 'That code is incorrect or has expired. Please check it or request a new one.', { code: 'INVALID_CODE' });

    const user = await findByEmail(rawEmail);
    if (!user || !user.emailVerified || user.isBlocked) {
      throw bad;
    }

    const result = await verifyResetOtp(user, 'email', code, { model: PasswordReset });
    return res.json({ ok: true, resetToken: result.resetToken });
  } catch (err) {
    return next(err);
  }
});

router.post('/password/reset', resetLimiter, validateBody(ResetSchema), async (req, res, next) => {
  try {
    const rawEmail = String(req.validatedBody.email || req.validatedBody.identifier || '').trim().toLowerCase();
    const { code, resetToken, newPassword } = req.validatedBody;
    const bad = new HttpError(400, 'That code is incorrect or has expired. Please check it or request a new one.', { code: 'INVALID_CODE' });

    const user = await findByEmail(rawEmail);
    const policyProblem = checkPassword(newPassword, user?.email || (rawEmail.includes('@') ? rawEmail : ''));
    if (policyProblem) return res.status(400).json({ error: 'Validation failed', details: { newPassword: [policyProblem] } });
    if (!user || !user.emailVerified || user.isBlocked) {
      await bcrypt.compare(newPassword, await dummyHash()); // similar work for unknown accounts
      throw bad;
    }

    if (resetToken) {
      await consumeResetToken(user, 'email', resetToken, { model: PasswordReset });
    } else {
      await checkOtp(user, 'email', code, { model: PasswordReset, purpose: 'reset' });
    }

    const passwordHash = await bcrypt.hash(newPassword, BCRYPT_COST);
    // New password; every existing session and access token is revoked; any login lock is cleared.
    await User.updateOne(
      { _id: user._id },
      { $set: { passwordHash, refreshTokens: [], failedLoginCount: 0, lockUntil: null }, $inc: { tokenVersion: 1 } }
    );
    if (forgetUser) forgetUser(user._id);
    await PasswordReset.deleteMany({ userId: user._id });
    // eslint-disable-next-line no-console
    console.warn(`[security] password reset completed, sessions revoked (user=${user._id})`);
    return res.json({ ok: true, message: 'Your password has been changed. Please sign in with the new password.' });
  } catch (err) {
    return next(err);
  }
});

// ---------------------------------------------------------------- verification (one-time codes)

/** Send a code to the account's own email or mobile number. */
router.post('/otp/send', requireAuth, otpSendLimiter, validateBody(OtpChannelSchema), async (req, res, next) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ error: 'User not found' });
    const result = await requestOtp(user, req.validatedBody.channel);
    return res.json(result);
  } catch (err) {
    return next(err);
  }
});

/** Check a code. One verified channel (email OR mobile) is enough to unlock the app. */
router.post('/otp/verify', requireAuth, otpVerifyLimiter, validateBody(OtpVerifySchema), async (req, res, next) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ error: 'User not found' });
    await checkOtp(user, req.validatedBody.channel, req.validatedBody.code);
    if (forgetUser) forgetUser(user._id); // the verified status takes effect immediately
    const fresh = await User.findById(req.user.id);
    return res.json({ user: serializeUser(fresh), otpChannels: channelsAvailable() });
  } catch (err) {
    return next(err);
  }
});

/**
 * Add or change the mobile number (needed by accounts created before mobile numbers were collected).
 * A verified number cannot be replaced here, and a number already used by another account is refused.
 */
router.post('/phone', requireAuth, otpSendLimiter, validateBody(PhoneSchema), async (req, res, next) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ error: 'User not found' });
    if (user.phoneVerified) throw new HttpError(409, 'Your mobile number is already verified.', { code: 'PHONE_VERIFIED' });
    const phone = normalizePhone(req.validatedBody.phone);
    const other = await User.findOne({ phone });
    if (other && String(other._id) !== String(user._id)) {
      throw new HttpError(409, 'This mobile number cannot be used. Try another number.', { code: 'PHONE_TAKEN' });
    }
    await User.updateOne({ _id: user._id }, { $set: { phone, phoneVerified: false, phoneVerifiedAt: null } });
    await Otp.deleteMany({ userId: user._id, channel: 'mobile' });
    const fresh = await User.findById(req.user.id);
    return res.json({ user: serializeUser(fresh), otpChannels: channelsAvailable() });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
