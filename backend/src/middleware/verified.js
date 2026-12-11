/**
 * middleware/verified.js: the account must have verified its email OR mobile number (one-time code)
 * before it can use the product. Use after requireAuth.
 */
function requireVerified(req, res, next) {
  if (req.user?.verified) return next();
  return res.status(403).json({
    error: 'Please verify your email or mobile number to continue.',
    code: 'VERIFICATION_REQUIRED',
  });
}

module.exports = { requireVerified };
