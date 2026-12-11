/**
 * middleware/objectId.js — reject malformed MongoDB ids before they reach a query.
 */
const mongoose = require('mongoose');

const isObjectIdString = (v) => typeof v === 'string' && /^[a-f0-9]{24}$/i.test(v) && mongoose.isValidObjectId(v);

// For router.param('id', objectIdParam)
function objectIdParam(_req, res, next, value) {
  if (!isObjectIdString(value)) return res.status(400).json({ error: 'Invalid identifier' });
  return next();
}

module.exports = { objectIdParam, isObjectIdString };
