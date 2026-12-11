/**
 * middleware/errorHandler.js — Centralized Express error & 404 handlers.
 * Never leaks stack traces or internal messages for 5xx in production; never logs query strings or bodies.
 */
const env = require('../config/env');

function notFoundHandler(_req, res) {
  res.status(404).json({ error: 'Route not found' });
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, _next) {
  let status = err.statusCode || err.status || 500;
  let message;
  // HttpError is thrown on purpose with a client-safe message (also for 502/503 such as "code could not be sent").
  const safe = err.name === 'HttpError';

  if (err.type === 'entity.parse.failed') { status = 400; message = 'Invalid JSON body'; }
  else if (err.type === 'entity.too.large') { status = 413; message = 'Request body too large'; }

  if (status >= 500 && !safe) {
    // Log method + path only (no query string/body: those can hold birth details).
    // eslint-disable-next-line no-console
    console.error(`[error] ${req.method} ${req.path} -> ${err.name}: ${err.message}`);
    if (env.NODE_ENV === 'development') console.error(err.stack);
  }

  if (!message) {
    message = status >= 500 && env.NODE_ENV !== 'development' && !safe
      ? 'Internal server error'
      : (err.message || 'Unexpected error');
  }
  res.status(status).json({ error: message, ...((status < 500 || safe) && err.pub ? err.pub : {}) });
}

module.exports = { notFoundHandler, errorHandler };
