/**
 * middleware/auth.js — JWT helpers and the requireAuth guard.
 *
 * Access token: short-lived, HS256, sent in the Authorization header, kept in browser memory only.
 * Payload is minimal: { sub, tv } (user id + token version). No email/name (PII) inside tokens.
 * `tv` lets us revoke every outstanding access token at once (password change, token reuse, etc.).
 */
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const env = require('../config/env');
const User = require('../models/User');
const { isObjectIdString } = require('./objectId');
const { recordCacheAccess } = require('./perfMonitor');

const BASE = { algorithm: 'HS256', issuer: env.JWT_ISSUER, audience: env.JWT_AUDIENCE };
const VERIFY = { algorithms: ['HS256'], issuer: env.JWT_ISSUER, audience: env.JWT_AUDIENCE };

const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');

function signAccessToken(user) {
  return jwt.sign({ sub: String(user._id), tv: user.tokenVersion || 0 }, env.JWT_ACCESS_SECRET, {
    ...BASE,
    expiresIn: env.JWT_ACCESS_EXPIRES_IN,
  });
}

function signRefreshToken(user, jti) {
  return jwt.sign({ sub: String(user._id), jti }, env.JWT_REFRESH_SECRET, {
    ...BASE,
    expiresIn: env.JWT_REFRESH_EXPIRES_IN,
  });
}

const verifyAccessToken = (token) => jwt.verify(token, env.JWT_ACCESS_SECRET, VERIFY);
const verifyRefreshToken = (token) => jwt.verify(token, env.JWT_REFRESH_SECRET, VERIFY);

// Short in-memory cache of each user's tokenVersion so authenticated requests don't pay a database
// round-trip every time (matters a lot with a remote Atlas cluster). Revocation events on this server
// (reuse detection, account deletion) clear the entry immediately via forgetUser().
const versionCache = new Map(); // userId -> { tv, verified, exp }
const inflightLookups = new Map(); // userId -> Promise
const CACHE_MAX = 5000;
const cacheTtlMs = () => {
  if (env.NODE_ENV === 'test' && process.env.AUTH_CACHE_TEST !== '1') return 0;
  return env.AUTH_CACHE_SECONDS * 1000;
};
const forgetUser = (id) => { versionCache.delete(String(id)); };

function primeUserCache(user) {
  const ttl = cacheTtlMs();
  if (!ttl || !user?._id) return;
  if (versionCache.size >= CACHE_MAX) versionCache.clear();
  versionCache.set(String(user._id), {
    tv: user.tokenVersion || 0,
    verified: Boolean(user.emailVerified || user.phoneVerified),
    role: user.role || 'user',
    isBlocked: Boolean(user.isBlocked),
    exp: Date.now() + ttl,
  });
}

async function fetchUserAuthState(userId) {
  const key = String(userId);
  if (inflightLookups.has(key)) return inflightLookups.get(key);
  const p = Promise.resolve()
    .then(() => User.findById(key).select('tokenVersion emailVerified phoneVerified role isBlocked').lean())
    .finally(() => { inflightLookups.delete(key); });
  inflightLookups.set(key, p);
  return p;
}

async function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Authentication required' });

  let payload;
  try {
    payload = verifyAccessToken(token);
  } catch {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
  if (!isObjectIdString(payload.sub)) return res.status(401).json({ error: 'Invalid or expired token' });

  try {
    const ttl = cacheTtlMs();
    const now = Date.now();
    const hit = ttl ? versionCache.get(payload.sub) : null;
    let tokenVersion;
    let verified;
    let role;
    let isBlocked;
    if (hit && hit.exp > now) {
      recordCacheAccess(true);
      tokenVersion = hit.tv;
      verified = hit.verified;
      role = hit.role || 'user';
      isBlocked = Boolean(hit.isBlocked);
    } else {
      recordCacheAccess(false);
      // One indexed lookup (coalesced across concurrent requests): rejects deleted accounts & revoked tokens.
      const user = await fetchUserAuthState(payload.sub);
      if (!user) {
        versionCache.delete(payload.sub);
        return res.status(401).json({ error: 'Invalid or expired token' });
      }
      tokenVersion = user.tokenVersion || 0;
      verified = Boolean(user.emailVerified || user.phoneVerified);
      role = user.role || 'user';
      isBlocked = Boolean(user.isBlocked);
      if (ttl) {
        if (versionCache.size >= CACHE_MAX) versionCache.clear();
        versionCache.set(payload.sub, { tv: tokenVersion, verified, role, isBlocked, exp: now + ttl });
      }
    }
    if (tokenVersion !== (payload.tv || 0)) {
      return res.status(401).json({ error: 'Invalid or expired token' });
    }
    if (isBlocked) {
      return res.status(403).json({ error: 'Your account has been suspended by an administrator.', code: 'ACCOUNT_BLOCKED' });
    }
    req.user = { id: String(payload.sub), verified, role };
    return next();
  } catch (err) {
    return next(err);
  }
}

module.exports = { requireAuth, forgetUser, primeUserCache, hashToken, signAccessToken, signRefreshToken, verifyAccessToken, verifyRefreshToken };
