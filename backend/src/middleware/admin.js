/**
 * middleware/admin.js — Role-based access control guard for administrator endpoints.
 * Must be mounted after requireAuth.
 */
function requireAdmin(req, res, next) {
  if (req.user?.role === 'admin') return next();
  return res.status(403).json({
    error: 'Administrator access required.',
    code: 'ADMIN_REQUIRED',
  });
}

module.exports = { requireAdmin };
