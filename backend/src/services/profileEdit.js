/**
 * services/profileEdit.js — pure helpers for editing / deleting Kundli profiles
 * (kept free of DB access so they are trivially unit-testable)
 */

const EPS = 1e-6;

/** "9:42" / "09:42" / "09:42:00" -> "09:42:00" */
function normalizeTime(t) {
  const [h = '0', m = '0', s = '0'] = String(t || '').split(':');
  return [h, m, s].map((x) => String(Number(x) || 0).padStart(2, '0')).join(':');
}

/**
 * True when any value that changes the astronomical chart differs.
 * Name, gender, label and place *name* alone do not alter planetary positions.
 */
function hasBirthDataChanged(prev = {}, next = {}) {
  if (!prev || !next) return true;
  if (prev.dateLocal !== next.dateLocal) return true;
  if (normalizeTime(prev.timeLocal) !== normalizeTime(next.timeLocal)) return true;
  if (Math.abs(Number(prev.lat) - Number(next.lat)) > EPS) return true;
  if (Math.abs(Number(prev.lon) - Number(next.lon)) > EPS) return true;
  if (prev.tzIdentifier !== next.tzIdentifier) return true;
  return false;
}

/** After deleting a primary profile, promote the most recently created remaining one. */
function pickNextPrimary(remaining = []) {
  if (!remaining.length) return null;
  return [...remaining].sort(
    (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
  )[0];
}

module.exports = { normalizeTime, hasBirthDataChanged, pickNextPrimary };
