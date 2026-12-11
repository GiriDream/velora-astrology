/**
 * middleware/csrf.js — CSRF defense for the cookie-authenticated endpoints (/auth/refresh, /auth/logout).
 *
 * Access tokens travel in the Authorization header (never auto-sent by browsers), so only the
 * refresh cookie needs CSRF protection. We require (1) a custom header, which forces a CORS
 * preflight for cross-site pages, and (2) an allow-listed Origin whenever the browser sends one.
 */
const env = require('../config/env');

const CSRF_HEADER = 'x-requested-with';
const CSRF_VALUE = 'velora-web';

function csrfGuard(req, res, next) {
  if (req.get(CSRF_HEADER) !== CSRF_VALUE) {
    return res.status(403).json({ error: 'Forbidden' });
  }
  const origin = req.get('origin');
  if (origin && !env.CORS_ORIGINS.includes(origin)) {
    return res.status(403).json({ error: 'Forbidden' });
  }
  return next();
}

module.exports = { csrfGuard, CSRF_HEADER, CSRF_VALUE };
