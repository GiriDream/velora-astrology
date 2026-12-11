/**
 * routes/matchmaking.js — Ashtakoota Gun Milan (36 Points) & Dosha Compatibility
 */
const express = require('express');
const { z } = require('zod');
const env = require('../config/env');
const KundliProfile = require('../models/KundliProfile');
const { requireAuth } = require('../middleware/auth');
const { requireVerified } = require('../middleware/verified');
const { validateBody } = require('../middleware/validate');
const { computeLimiter } = require('../middleware/rateLimits');
const { objectIdString, isoDate, ianaTimeZone } = require('../utils/validators');
const { computeNatalKundli, computeMatchmaking } = require('../astro');
const { execQuery } = require('../utils/mongooseLean');

const router = express.Router();
router.use(requireAuth, requireVerified);

const BirthPayload = z.object({
  name: z.string().trim().min(1).max(120),
  gender: z.enum(['male', 'female', 'other']).optional().default('other'),
  dateLocal: isoDate,
  timeLocal: z.string().regex(/^\d{1,2}:\d{2}(?::\d{2})?$/),
  placeName: z.string().trim().min(2).max(200),
  lat: z.coerce.number().min(-90).max(90),
  lon: z.coerce.number().min(-180).max(180),
  tzIdentifier: ianaTimeZone,
});

const MatchmakingSchema = z.object({
  partnerAProfileId: objectIdString.optional(),
  partnerBProfileId: objectIdString.optional(),
  partnerA: BirthPayload.optional(),
  partnerB: BirthPayload.optional(),
}).refine(
  (d) => (d.partnerAProfileId || d.partnerA) && (d.partnerBProfileId || d.partnerB),
  { message: 'Both partnerA (or partnerAProfileId) and partnerB (or partnerBProfileId) are required.' }
);

async function resolvePartnerChart(userId, profileId, rawBirth) {
  if (profileId) {
    const p = await execQuery(
      KundliProfile.findOne({ _id: profileId, userId }),
      { select: 'birthInput.name d1', lean: true }
    );
    if (!p) {
      const err = new Error(`Kundli profile ${profileId} not found`);
      err.statusCode = 404;
      throw err;
    }
    return { name: p.birthInput.name, chart: p.d1 };
  }
  const computed = computeNatalKundli(rawBirth, {
    ephemerisOptions: { driver: env.EPHEMERIS_DRIVER },
  });
  return { name: rawBirth.name, chart: computed.chart };
}

router.post('/', computeLimiter, validateBody(MatchmakingSchema), async (req, res, next) => {
  try {
    const { partnerAProfileId, partnerBProfileId, partnerA, partnerB } = req.validatedBody;
    const [a, b] = await Promise.all([
      resolvePartnerChart(req.user.id, partnerAProfileId, partnerA),
      resolvePartnerChart(req.user.id, partnerBProfileId, partnerB),
    ]);

    const result = computeMatchmaking(a.chart, b.chart);
    return res.json({
      partnerA: { name: a.name, rasi: a.chart.rasi.signName, nakshatra: a.chart.nakshatra.name, lagna: a.chart.lagna.signName },
      partnerB: { name: b.name, rasi: b.chart.rasi.signName, nakshatra: b.chart.nakshatra.name, lagna: b.chart.lagna.signName },
      compatibility: result,
    });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
