/**
 * routes/transits.js — GET /api/transits/:profileId?lang=en|ta&date=YYYY-MM-DD
 * Returns live and upcoming personalized planetary transit predictions (Jupiter/Guru,
 * Saturn/Shani, Rahu, Ketu) anchored to the user's natal Kundli.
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
const { computeLiveTransitReport } = require('../astro/liveTransits');
const { isoDate } = require('../utils/validators');
const { loadOwnedProfile } = require('./helpers/ownedProfile');
const { transitCache } = require('../services/astroCache');

const router = express.Router();
router.use(requireAuth, requireVerified);
router.param('profileId', objectIdParam);

const QuerySchema = z.object({
  date: isoDate.optional(),
  lang: z.enum(['en', 'ta']).default('en'),
});

router.get('/:profileId', computeLimiter, validateQuery(QuerySchema), async (req, res, next) => {
  try {
    const { date, lang } = req.validatedQuery;
    const todayKey = date || 'live';
    const cacheKey = `${req.user.id}:${req.params.profileId}:${todayKey}:${lang}`;
    const ttlMs = date ? 15 * 60_000 : 2 * 60_000;

    const payload = await transitCache.getOrLoad(cacheKey, async () => {
      const doc = await loadOwnedProfile(req, 'birthInput d1 dashaTimeline ephemerisDriver');
      if (!doc) return null;

      const tz = doc.birthInput?.tzIdentifier || 'UTC';
      const report = computeLiveTransitReport({
        natalChart: doc.d1,
        dashaTimeline: doc.dashaTimeline,
        ephemeris: createEphemeris({ driver: env.EPHEMERIS_DRIVER }),
        tz,
        targetDate: date || null,
        lang,
      });

      return { profileId: String(doc._id), transits: report };
    }, ttlMs);

    if (!payload) return res.status(404).json({ error: 'Kundli profile not found' });
    return res.json(payload);
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
