/**
 * middleware/rateLimits.js — Targeted rate limiters (brute-force, credential stuffing, cost abuse).
 * Disabled under NODE_ENV=test unless RATE_LIMIT_TEST=1 (so unit tests don't trip them).
 */
const rateLimit = require('express-rate-limit');
const env = require('../config/env');

const active = () => env.NODE_ENV !== 'test' || process.env.RATE_LIMIT_TEST === '1';

function make(opts) {
  return rateLimit({
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many requests. Please slow down and try again later.' },
    skip: () => !active(),
    ...opts,
  });
}

const emailOf = (req) => (typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase().slice(0, 254) : '');

// Per IP+email: slows password guessing on one account. Successful logins don't count.
const loginLimiter = make({
  windowMs: 15 * 60 * 1000,
  max: 8,
  skipSuccessfulRequests: true,
  keyGenerator: (req) => `${req.ip}|${emailOf(req)}`,
});

// Per IP across all emails: slows credential stuffing (many emails, few tries each).
const loginIpLimiter = make({
  windowMs: 15 * 60 * 1000,
  max: 40,
  skipSuccessfulRequests: true,
});

const registerLimiter = make({ windowMs: 60 * 60 * 1000, max: 10 });
const refreshLimiter = make({ windowMs: 15 * 60 * 1000, max: 60 });
const deleteAccountLimiter = make({ windowMs: 60 * 60 * 1000, max: 5, keyGenerator: (req) => `${req.ip}|${req.user?.id || ''}` });

// Per authenticated user (use after requireAuth): protects paid AI calls and heavy computation.
const userKey = (req) => String(req.user?.id || req.ip);
const aiChatLimiter = make({ windowMs: 60 * 60 * 1000, max: 30, keyGenerator: userKey });
const computeLimiter = make({ windowMs: 15 * 60 * 1000, max: 60, keyGenerator: userKey });
const profileWriteLimiter = make({ windowMs: 15 * 60 * 1000, max: 20, keyGenerator: userKey });

// One-time codes: protect SMS/email cost and brute-forcing of the 6-digit code.
const otpSendLimiter = make({ windowMs: 60 * 60 * 1000, max: 10, keyGenerator: (req) => `${req.ip}|${req.user?.id || ''}` });
const otpVerifyLimiter = make({ windowMs: 15 * 60 * 1000, max: 30, keyGenerator: (req) => `${req.ip}|${req.user?.id || ''}` });

// Forgotten password: public endpoints, so keep them tight (cost abuse and code guessing).
const forgotLimiter = make({ windowMs: 60 * 60 * 1000, max: 8 });
const resetLimiter = make({ windowMs: 15 * 60 * 1000, max: 15 });

// Public geocode proxy (Nominatim has a strict usage policy).
const geocodeLimiter = make({ windowMs: 60 * 1000, max: 30 });

module.exports = {
  otpSendLimiter, otpVerifyLimiter, forgotLimiter, resetLimiter,
  loginLimiter, loginIpLimiter, registerLimiter, refreshLimiter, deleteAccountLimiter,
  aiChatLimiter, computeLimiter, profileWriteLimiter, geocodeLimiter,
};
