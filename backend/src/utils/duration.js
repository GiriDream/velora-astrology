/**
 * utils/duration.js — parse "15m" / "7d" style durations to milliseconds.
 */
const UNITS = { s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000 };

function parseDurationMs(value, fallbackMs) {
  const m = /^(\d+)\s*([smhd])$/.exec(String(value).trim());
  if (!m) return fallbackMs;
  return Number(m[1]) * UNITS[m[2]];
}

module.exports = { parseDurationMs };
