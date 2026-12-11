/**
 * services/otp.js: issuing and checking one-time codes.
 *
 * Security properties:
 *  - 6-digit codes from crypto.randomInt; only an HMAC (server secret + user + channel + target + code) is stored
 *  - codes expire (OTP_TTL_MINUTES), are single use, and are bound to the exact email/number they were sent to
 *  - the attempt counter is incremented atomically BEFORE comparing, so parallel guesses cannot beat the limit
 *  - constant-time comparison; wrong-code and expired-code answers are the same message
 *  - resend cooldown + hourly send cap per user and channel (limits SMS/email cost and abuse)
 */
const crypto = require('crypto');
const env = require('../config/env');
const Otp = require('../models/Otp');
const User = require('../models/User');
const { HttpError } = require('../utils/httpError');
const { deliver, channelEnabled } = require('./otpProviders');

const HOUR = 60 * 60 * 1000;
const FIELDS = { email: { flag: 'emailVerified', at: 'emailVerifiedAt' }, mobile: { flag: 'phoneVerified', at: 'phoneVerifiedAt' } };

const targetOf = (user, channel) => (channel === 'email' ? user.email : user.phone);

function generateCode() {
  return String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
}

// `purpose` binds a code to what it may be used for, so a verification code can never reset a password (or vice versa).
function hashCode({ userId, channel, target, code, purpose = 'verify' }) {
  return crypto.createHmac('sha256', env.OTP_HMAC_SECRET).update(`${purpose}|${userId}|${channel}|${target}|${code}`).digest('hex');
}

function safeEqualHex(a, b) {
  const x = Buffer.from(String(a), 'hex');
  const y = Buffer.from(String(b), 'hex');
  return x.length === y.length && x.length > 0 && crypto.timingSafeEqual(x, y);
}

const channelsAvailable = () => ({ email: channelEnabled('email'), mobile: channelEnabled('mobile') });

async function requestOtp(user, channel, { model = Otp, purpose = 'verify' } = {}) {
  if (!channelEnabled(channel)) {
    throw new HttpError(503, `Verification by ${channel === 'email' ? 'email' : 'mobile'} is not available right now.`, { code: 'CHANNEL_UNAVAILABLE' });
  }
  const target = targetOf(user, channel);
  if (!target) throw new HttpError(400, 'No mobile number is saved on this account.', { code: 'NO_TARGET' });
  if (purpose === 'verify' && user[FIELDS[channel].flag]) return { alreadyVerified: true };

  const now = Date.now();
  const existing = await model.findOne({ userId: user._id, channel });

  if (existing && existing.target === target) {
    const waitMs = existing.lastSentAt.getTime() + env.OTP_RESEND_SECONDS * 1000 - now;
    if (waitMs > 0) {
      throw new HttpError(429, 'Please wait before requesting another code.', { code: 'RESEND_WAIT', retryAfter: Math.ceil(waitMs / 1000) });
    }
  }
  const sameWindow = existing && existing.target === target && now - existing.sendWindowStart.getTime() < HOUR;
  const sendCount = sameWindow ? existing.sendCount : 0;
  const windowStart = sameWindow ? existing.sendWindowStart.getTime() : now;
  if (sendCount >= env.OTP_MAX_SENDS_PER_HOUR) {
    throw new HttpError(429, 'Too many codes requested. Please try again in a while.', { code: 'SEND_LIMIT', retryAfter: Math.ceil((windowStart + HOUR - now) / 1000) });
  }

  const code = generateCode();
  await model.findOneAndUpdate(
    { userId: user._id, channel },
    {
      $set: {
        target,
        codeHash: hashCode({ userId: String(user._id), channel, target, code, purpose }),
        expiresAt: new Date(now + env.OTP_TTL_MINUTES * 60 * 1000),
        attempts: 0,
        lastSentAt: new Date(now),
        sendCount: sendCount + 1,
        sendWindowStart: new Date(windowStart),
        purgeAt: new Date(windowStart + HOUR),
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );

  try {
    await deliver(channel, target, code, purpose);
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error(`[otp] delivery failed via ${channel}: ${err.name}`);
    await model.updateOne({ userId: user._id, channel }, { $set: { expiresAt: new Date(0) } }); // that code is unusable
    throw new HttpError(502, 'We could not send the code right now. Please try again shortly.', { code: 'DELIVERY_FAILED' });
  }
  return { sent: true, resendIn: env.OTP_RESEND_SECONDS, expiresInMinutes: env.OTP_TTL_MINUTES };
}

async function checkOtp(user, channel, code, { model = Otp, purpose = 'verify' } = {}) {
  const bad = () => new HttpError(400, 'That code is incorrect or has expired. Please check it or request a new one.', { code: 'INVALID_CODE' });
  const target = targetOf(user, channel);
  if (!target) throw bad();

  // Count this attempt first (atomic), then judge it.
  const rec = await model.findOneAndUpdate({ userId: user._id, channel }, { $inc: { attempts: 1 } }, { new: true }).select('+codeHash');
  if (!rec || rec.target !== target || rec.expiresAt.getTime() <= Date.now()) throw bad();
  if (rec.attempts > env.OTP_MAX_ATTEMPTS) {
    throw new HttpError(429, 'Too many wrong attempts. Please request a new code.', { code: 'TOO_MANY_ATTEMPTS' });
  }
  const expected = hashCode({ userId: String(user._id), channel, target, code, purpose });
  if (!safeEqualHex(expected, rec.codeHash)) throw bad();

  await model.deleteOne({ _id: rec._id }); // single use
  if (purpose === 'verify') {
    const { flag, at } = FIELDS[channel];
    await User.updateOne({ _id: user._id }, { $set: { [flag]: true, [at]: new Date() } });
  }
  return { verified: true };
}

function hashResetToken(token) {
  return crypto.createHmac('sha256', env.OTP_HMAC_SECRET).update(`reset-token|${token}`).digest('hex');
}

/**
 * Verifies a password-reset OTP without consuming the reset record, and issues a single-use
 * short-lived `resetToken` so the UI can verify the OTP first and then submit the new password.
 */
async function verifyResetOtp(user, channel, code, { model }) {
  const bad = () => new HttpError(400, 'That code is incorrect or has expired. Please check it or request a new one.', { code: 'INVALID_CODE' });
  const target = targetOf(user, channel);
  if (!target) throw bad();

  const rec = await model.findOneAndUpdate({ userId: user._id, channel }, { $inc: { attempts: 1 } }, { new: true }).select('+codeHash');
  if (!rec || rec.target !== target || rec.expiresAt.getTime() <= Date.now()) throw bad();
  if (rec.attempts > env.OTP_MAX_ATTEMPTS) {
    throw new HttpError(429, 'Too many wrong attempts. Please request a new code.', { code: 'TOO_MANY_ATTEMPTS' });
  }
  const expected = hashCode({ userId: String(user._id), channel, target, code, purpose: 'reset' });
  if (!safeEqualHex(expected, rec.codeHash)) throw bad();

  const resetToken = crypto.randomBytes(32).toString('hex');
  await model.updateOne(
    { _id: rec._id },
    { $set: { resetTokenHash: hashResetToken(resetToken), verifiedAt: new Date() } }
  );
  return { verified: true, resetToken };
}

/** Consumes the previously verified `resetToken` right before updating the password. */
async function consumeResetToken(user, channel, resetToken, { model }) {
  const bad = () => new HttpError(400, 'Your reset session is invalid or has expired. Please request a new code.', { code: 'INVALID_RESET_TOKEN' });
  const target = targetOf(user, channel);
  if (!target || typeof resetToken !== 'string' || resetToken.length < 32) throw bad();

  const rec = await model.findOne({ userId: user._id, channel }).select('+resetTokenHash');
  if (!rec || rec.target !== target || rec.expiresAt.getTime() <= Date.now() || !rec.resetTokenHash) throw bad();
  if (!safeEqualHex(hashResetToken(resetToken), rec.resetTokenHash)) throw bad();

  await model.deleteOne({ _id: rec._id });
  return { verified: true };
}

module.exports = { requestOtp, checkOtp, verifyResetOtp, consumeResetToken, channelsAvailable, generateCode, hashCode };
