/**
 * utils/validators.js — shared Zod building blocks.
 */
const { z } = require('zod');

const objectIdString = z.string().regex(/^[a-f0-9]{24}$/i, 'Invalid identifier');

// Real calendar date (rejects 2026-02-31) within a sane range, as YYYY-MM-DD.
const isoDate = z.string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected YYYY-MM-DD')
  .refine((s) => {
    const d = new Date(`${s}T00:00:00Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
  }, 'Not a real calendar date')
  .refine((s) => {
    const y = Number(s.slice(0, 4));
    return y >= 1800 && y <= 2200;
  }, 'Year must be between 1800 and 2200');

const ianaTimeZone = z.string().trim().min(2).max(80).refine((tz) => {
  try {
    new Intl.DateTimeFormat('en', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}, 'Unknown time zone');

module.exports = { objectIdString, isoDate, ianaTimeZone };
