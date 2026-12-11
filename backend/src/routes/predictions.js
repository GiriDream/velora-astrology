/**
 * routes/predictions.js — Real-Time & Date-Selectable Dasha, Gochara, 10-Yr Timeline,
 *                         Past Audit & Life Pillars
 * Supports:
 *   ?refresh=true          Recompute predictions & re-evaluate Yogas against latest engineVersion
 *   ?asOf=YYYY-MM-DD       Evaluate Dasha, Bhukti, Pratyantar & Gochara on a specific target date
 *   ?yearDays=365.25|365.2425|360   Compare JHora (365.25), Gregorian (365.2425), or Savana (360) year length
 */
const express = require('express');
const env = require('../config/env');
const C = require('../constants/astro');
const KundliProfile = require('../models/KundliProfile');
const PredictionTimeline = require('../models/PredictionTimeline');
const { z } = require('zod');
const { requireAuth } = require('../middleware/auth');
const { requireVerified } = require('../middleware/verified');
const { validateQuery } = require('../middleware/validate');
const { objectIdParam } = require('../middleware/objectId');
const { computeLimiter } = require('../middleware/rateLimits');
const { isoDate } = require('../utils/validators');
const { computePredictionBundle, stripHelpers } = require('../astro');
const { computeVimshottari } = require('../astro/dasha');
const { detectYogas, attachActivationWindows } = require('../astro/yogas');
const { resolveBirthInstant, nowJD, addYearsToJD } = require('../astro/time');
const { createEphemeris } = require('../astro/ephemeris');
const { getTransitTimeline } = require('../astro/transitIntervals');
const { generateStructuredInterpretation } = require('../services/aiInterpreter');
const { predictionCache, profileCache } = require('../services/astroCache');
const { execQuery } = require('../utils/mongooseLean');

const router = express.Router();
router.use(requireAuth, requireVerified);
router.param('profileId', objectIdParam);

const PredictionQuery = z.object({
  refresh: z.enum(['true', 'false']).optional(),
  asOf: isoDate.optional(),
  yearDays: z.enum(['360', '365.2425', '365.25', '365.25636']).optional(),
});

const TWELVE_HOURS_MS = 12 * 60 * 60 * 1000;

async function recomputeAndSaveTimeline({ profile, userId, forceRefresh }) {
  const ephemeris = createEphemeris({ driver: env.EPHEMERIS_DRIVER });
  const refJD = nowJD();
  const transitTimeline = getTransitTimeline({
    ephemeris,
    startJD: profile.resolvedInstant.jdUT,
    endJD: Math.max(addYearsToJD(profile.resolvedInstant.jdUT, 100), addYearsToJD(refJD, 11)),
  });
  const cleanD1 = stripHelpers(profile.d1);
  const updatedYogas = attachActivationWindows({
    yogas: detectYogas(cleanD1, profile.shadbala),
    chart: cleanD1,
    dashaTimeline: profile.dashaTimeline,
    ephemeris,
    transitTimeline,
    referenceJD: refJD,
  });

  const fresh = computePredictionBundle({
    birthJD: profile.resolvedInstant.jdUT,
    gender: profile.birthInput.gender,
    chart: cleanD1,
    shadbala: profile.shadbala,
    yogas: updatedYogas,
    dashaTimeline: profile.dashaTimeline,
  }, { ephemeris, transitTimeline, referenceJD: refJD });

  const profileForAi = { ...profile, d1: cleanD1, yogas: updatedYogas };
  const aiInterpretation = await generateStructuredInterpretation(profileForAi, fresh);

  // Only rewrite KundliProfile when forced or engineVersion upgraded; routine 12h refreshes
  // only need to persist the new PredictionTimeline (avoids rewriting a ~300 KB doc to Atlas).
  const needsProfileUpdate = forceRefresh || profile.engineVersion !== C.ENGINE_VERSION;
  const profileUpdatePromise = needsProfileUpdate
    ? KundliProfile.updateOne(
        { _id: profile._id, userId },
        { $set: { engineVersion: C.ENGINE_VERSION, yogas: updatedYogas, d1: cleanD1 } }
      )
    : Promise.resolve();

  const timelinePromise = execQuery(
    PredictionTimeline.findOneAndUpdate(
      { profileId: profile._id, userId },
      {
        $set: {
          engineVersion: C.ENGINE_VERSION,
          generatedAt: new Date(),
          currentDasha: fresh.currentDasha,
          currentGochara: fresh.currentGochara,
          futureTimeline: fresh.futureTimeline,
          pastAudit: fresh.pastAudit,
          lifePillars: fresh.lifePillars,
          aiInterpretation,
        },
      },
      { upsert: true, new: true }
    ),
    { lean: true }
  );

  const [, timeline] = await Promise.all([profileUpdatePromise, timelinePromise]);
  if (needsProfileUpdate) {
    profileCache.del(`${userId}:${profile._id}`);
  }
  return { timeline, yogas: updatedYogas };
}

router.get('/:profileId', computeLimiter, validateQuery(PredictionQuery), async (req, res, next) => {
  try {
    const { validatedQuery: q } = req;
    const forceRefresh = q.refresh === 'true';
    const asOfParam = q.asOf;
    const yearDaysParam = q.yearDays ? Number(q.yearDays) : null;

    // Custom date / yearDays simulation mode (does not overwrite default cached timeline)
    if (asOfParam || (yearDaysParam && [360, 365.2425, 365.25, 365.25636].includes(yearDaysParam))) {
      const profile = await execQuery(
        KundliProfile.findOne({ _id: req.params.profileId, userId: req.user.id }),
        { lean: true }
      );
      if (!profile) return res.status(404).json({ error: 'Kundli profile not found' });

      const targetJD = asOfParam
        ? resolveBirthInstant({
            dateLocal: asOfParam,
            timeLocal: '12:00',
            tzIdentifier: profile.birthInput.tzIdentifier || 'UTC',
          }).jdUT
        : nowJD();

      const ephemeris = createEphemeris({ driver: env.EPHEMERIS_DRIVER });
      const activeDashaTimeline = yearDaysParam
        ? computeVimshottari({
            moonLongitude: profile.d1.planets.Moon.longitude,
            birthJD: profile.resolvedInstant.jdUT,
            yearDays: yearDaysParam,
            horizonYears: 100,
            includePratyantar: true,
          })
        : profile.dashaTimeline;

      const transitTimeline = getTransitTimeline({
        ephemeris,
        startJD: profile.resolvedInstant.jdUT,
        endJD: Math.max(addYearsToJD(profile.resolvedInstant.jdUT, 100), addYearsToJD(targetJD, 11)),
      });

      const yogas = attachActivationWindows({
        yogas: detectYogas(profile.d1, profile.shadbala),
        chart: profile.d1,
        dashaTimeline: activeDashaTimeline,
        ephemeris,
        transitTimeline,
        referenceJD: targetJD,
      });

      const simulated = computePredictionBundle({
        birthJD: profile.resolvedInstant.jdUT,
        gender: profile.birthInput.gender,
        chart: profile.d1,
        shadbala: profile.shadbala,
        yogas,
        dashaTimeline: activeDashaTimeline,
      }, { ephemeris, transitTimeline, referenceJD: targetJD });

      const aiInterpretation = await generateStructuredInterpretation(
        { ...profile, yogas },
        simulated
      );

      return res.json({
        timeline: {
          profileId: profile._id,
          ...simulated,
          aiInterpretation,
          simulated: true,
          yearDaysUsed: activeDashaTimeline.yearDays,
        },
        yogas,
        dashaTimeline: activeDashaTimeline,
      });
    }

    const cacheKey = `${req.user.id}:${req.params.profileId}`;
    if (forceRefresh) {
      predictionCache.del(cacheKey);
      const profile = await execQuery(
        KundliProfile.findOne({ _id: req.params.profileId, userId: req.user.id }),
        { lean: true }
      );
      if (!profile) return res.status(404).json({ error: 'Kundli profile not found' });
      const result = await recomputeAndSaveTimeline({ profile, userId: req.user.id, forceRefresh: true });
      predictionCache.set(cacheKey, result);
      return res.json(result);
    }

    const result = await predictionCache.getOrLoad(cacheKey, async () => {
      // Fetch profile and cached timeline in parallel (1 RTT instead of 2 sequential RTTs).
      const [profile, timeline] = await Promise.all([
        execQuery(
          KundliProfile.findOne({ _id: req.params.profileId, userId: req.user.id }),
          { lean: true }
        ),
        execQuery(
          PredictionTimeline.findOne({ profileId: req.params.profileId, userId: req.user.id }),
          { lean: true }
        ),
      ]);
      if (!profile) return null;

      const isStale = !timeline
        || timeline.engineVersion !== C.ENGINE_VERSION
        || (Date.now() - new Date(timeline.generatedAt).getTime() > TWELVE_HOURS_MS);

      if (!isStale) {
        profileCache.set(cacheKey, profile);
        return { timeline, yogas: profile.yogas };
      }

      return recomputeAndSaveTimeline({ profile, userId: req.user.id, forceRefresh: false });
    });

    if (!result) return res.status(404).json({ error: 'Kundli profile not found' });
    return res.json(result);
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
