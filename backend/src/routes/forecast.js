/**
 * routes/forecast.js: GET /api/forecast/:profileId?range=day|month&date=YYYY-MM-DD&lang=en|ta
 * Personalised daily / monthly forecast (Chandra Bala, Tara Bala, weekday, Gochara, running dasha).
 */
const express = require('express');
const { z } = require('zod');
const { DateTime } = require('luxon');
const env = require('../config/env');
const { requireAuth } = require('../middleware/auth');
const { requireVerified } = require('../middleware/verified');
const { objectIdParam } = require('../middleware/objectId');
const { validateQuery } = require('../middleware/validate');
const { computeLimiter } = require('../middleware/rateLimits');
const { createEphemeris } = require('../astro/ephemeris');
const { buildForecast } = require('../astro/forecast');
const { isoDate } = require('../utils/validators');
const { loadOwnedProfile } = require('./helpers/ownedProfile');
const { forecastCache } = require('../services/astroCache');

const router = express.Router();
router.use(requireAuth, requireVerified);
router.param('profileId', objectIdParam);

const Query = z.object({
  range: z.enum(['day', 'month']).default('day'),
  date: isoDate.optional(),
  lang: z.enum(['en', 'ta']).default('en'),
});

router.get('/:profileId', computeLimiter, validateQuery(Query), async (req, res, next) => {
  try {
    const { range, date, lang } = req.validatedQuery;
    const cacheKey = `${req.user.id}:${req.params.profileId}:${range}:${date || 'today'}:${lang}`;
    const ttlMs = date ? 10 * 60_000 : 60_000;

    const payload = await forecastCache.getOrLoad(cacheKey, async () => {
      const doc = await loadOwnedProfile(req, 'birthInput d1 shadbala dashaTimeline');
      if (!doc) return null;
      const tz = doc.birthInput.tzIdentifier;
      const dateLocal = date || DateTime.now().setZone(tz).toISODate();

      const forecast = buildForecast({
        chart: doc.d1,
        shadbala: doc.shadbala,
        dashaTimeline: doc.dashaTimeline,
        ephemeris: createEphemeris({ driver: env.EPHEMERIS_DRIVER }),
        dateLocal,
        range,
        tz,
        lat: doc.birthInput.lat,
        lon: doc.birthInput.lon,
        lang,
      });
      return { profileId: String(doc._id), forecast };
    }, ttlMs);

    if (!payload) return res.status(404).json({ error: 'Kundli profile not found' });
    return res.json(payload);
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
