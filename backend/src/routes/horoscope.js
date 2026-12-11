/**
 * routes/horoscope.js: GET /api/horoscope/:profileId?lang=en|ta
 * Full 12-house + planet + nakshatra + pada reading merged into one unified prediction, plus remedies.
 * Computed on demand from the stored chart (deterministic, no AI call). Only the owner's profile is readable.
 */
const express = require('express');
const { z } = require('zod');
const { requireAuth } = require('../middleware/auth');
const { requireVerified } = require('../middleware/verified');
const { objectIdParam } = require('../middleware/objectId');
const { validateQuery } = require('../middleware/validate');
const { computeLimiter } = require('../middleware/rateLimits');
const { analyzeHoroscope } = require('../astro/horoscopeReading');
const { analyzeMarriageType } = require('../astro/marriageType');
const { buildRemedies } = require('../astro/remedies');
const { loadOwnedProfile } = require('./helpers/ownedProfile');
const { horoscopeCache } = require('../services/astroCache');

const router = express.Router();
router.use(requireAuth, requireVerified);
router.param('profileId', objectIdParam);

const Query = z.object({ lang: z.enum(['en', 'ta']).default('en') });

router.get('/:profileId', computeLimiter, validateQuery(Query), async (req, res, next) => {
  try {
    const { lang } = req.validatedQuery;
    const cacheKey = `${req.user.id}:${req.params.profileId}:${lang}`;
    const payload = await horoscopeCache.getOrLoad(cacheKey, async () => {
      const doc = await loadOwnedProfile(req, '-d9 -d10 -yogas.activationWindows');
      if (!doc) return null;

      const reading = analyzeHoroscope({
        chart: doc.d1,
        shadbala: doc.shadbala,
        yogas: doc.yogas || [],
        dashaTimeline: doc.dashaTimeline,
        gender: doc.birthInput?.gender,
        marriageType: analyzeMarriageType(doc.d1),
        lang,
      });
      const remedies = buildRemedies({
        chart: doc.d1, shadbala: doc.shadbala, yogas: doc.yogas || [], dashaTimeline: doc.dashaTimeline, lang,
      });
      return { profileId: String(doc._id), reading, remedies };
    });

    if (!payload) return res.status(404).json({ error: 'Kundli profile not found' });
    return res.json(payload);
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
