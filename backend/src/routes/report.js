/**
 * routes/report.js: GET /api/report/:profileId?lang=en|ta  -> application/pdf
 * Complete horoscope report: unified reading, 12 houses, planets/nakshatras, remedies and this month's forecast.
 */
const express = require('express');
const { z } = require('zod');
const { DateTime } = require('luxon');
const env = require('../config/env');
const { requireAuth } = require('../middleware/auth');
const { requireVerified } = require('../middleware/verified');
const { objectIdParam } = require('../middleware/objectId');
const { validateQuery } = require('../middleware/validate');
const { profileWriteLimiter } = require('../middleware/rateLimits');
const { createEphemeris } = require('../astro/ephemeris');
const { analyzeHoroscope } = require('../astro/horoscopeReading');
const { analyzeMarriageType } = require('../astro/marriageType');
const { buildRemedies } = require('../astro/remedies');
const { buildForecast } = require('../astro/forecast');
const { renderReport } = require('../report/pdfReport');
const { loadOwnedProfile } = require('./helpers/ownedProfile');

const router = express.Router();
router.use(requireAuth, requireVerified);
router.param('profileId', objectIdParam);

const Query = z.object({ lang: z.enum(['en', 'ta']).default('en') });

router.get('/:profileId', profileWriteLimiter, validateQuery(Query), async (req, res, next) => {
  try {
    const doc = await loadOwnedProfile(req, '-d9 -d10 -yogas.activationWindows');
    if (!doc) return res.status(404).json({ error: 'Kundli profile not found' });
    const { lang } = req.validatedQuery;
    const b = doc.birthInput;

    const yogas = doc.yogas || [];
    const reading = analyzeHoroscope({
      chart: doc.d1, shadbala: doc.shadbala, yogas, dashaTimeline: doc.dashaTimeline,
      gender: b.gender, marriageType: analyzeMarriageType(doc.d1), lang,
    });
    const remedies = buildRemedies({ chart: doc.d1, shadbala: doc.shadbala, yogas, dashaTimeline: doc.dashaTimeline, lang });
    const forecast = buildForecast({
      chart: doc.d1, shadbala: doc.shadbala, dashaTimeline: doc.dashaTimeline,
      ephemeris: createEphemeris({ driver: env.EPHEMERIS_DRIVER }),
      dateLocal: DateTime.now().setZone(b.tzIdentifier).toISODate(), range: 'month',
      tz: b.tzIdentifier, lat: b.lat, lon: b.lon, lang,
    });

    const pdf = await renderReport({
      lang,
      birth: { name: b.name, dateLocal: b.dateLocal, timeLocal: b.timeLocal, placeName: b.placeName },
      reading, remedies, forecast,
    });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="velora-horoscope-${lang}.pdf"`);
    res.setHeader('Cache-Control', 'no-store');
    return res.send(pdf);
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
