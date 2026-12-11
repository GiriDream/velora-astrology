/**
 * routes/panchangam.js — Daily Panchangam (Tithi, Nakshatra, Yoga, Karana, Rahu Kalam)
 */
const express = require('express');
const { z } = require('zod');
const env = require('../config/env');
const { validateQuery } = require('../middleware/validate');
const { createEphemeris } = require('../astro/ephemeris');
const { computePanchangam } = require('../astro');
const { panchangamCache } = require('../services/astroCache');

const router = express.Router();

const PanchangamQuery = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected YYYY-MM-DD').optional(),
  lat: z.coerce.number().min(-90).max(90).default(13.0827),
  lon: z.coerce.number().min(-180).max(180).default(80.2707),
  tz: z.string().min(2).max(80).default('Asia/Kolkata'),
});

router.get('/', validateQuery(PanchangamQuery), async (req, res, next) => {
  try {
    const { date, lat, lon, tz } = req.validatedQuery;
    const dateLocal = date || new Date().toISOString().slice(0, 10);
    const cacheKey = `${dateLocal}:${lat.toFixed(4)}:${lon.toFixed(4)}:${tz}`;
    const panchangam = await panchangamCache.getOrLoad(cacheKey, () => {
      const ephemeris = createEphemeris({ driver: env.EPHEMERIS_DRIVER });
      return computePanchangam({
        dateLocal,
        lat,
        lon,
        tzIdentifier: tz,
        ephemeris,
      });
    });
    return res.json({ panchangam });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
