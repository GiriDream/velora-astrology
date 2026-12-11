/**
 * utils/httpError.js: errors that are safe to show to the client (status < 500).
 * `pub` carries extra public fields (for example { code, retryAfter }).
 */
class HttpError extends Error {
  constructor(status, message, pub = null) {
    super(message);
    this.name = 'HttpError';
    this.statusCode = status;
    this.pub = pub;
  }
}

module.exports = { HttpError };
