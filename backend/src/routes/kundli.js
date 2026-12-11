/**
 * routes/kundli.js — Kundli Profile CRUD & Deterministic Calculation Endpoint
 */
const express = require('express');
const { z } = require('zod');
const env = require('../config/env');
const KundliProfile = require('../models/KundliProfile');
const PredictionTimeline = require('../models/PredictionTimeline');
const AccuracyFeedback = require('../models/AccuracyFeedback');
const ChatHistory = require('../models/ChatHistory');
const User = require('../models/User');
const { requireAuth } = require('../middleware/auth');
const { requireVerified } = require('../middleware/verified');
const { validateBody } = require('../middleware/validate');
const { objectIdParam } = require('../middleware/objectId');
const { profileWriteLimiter } = require('../middleware/rateLimits');
const { isoDate, ianaTimeZone } = require('../utils/validators');
const { computeNatalKundli } = require('../astro');
const { generateStructuredInterpretation } = require('../services/aiInterpreter');
const { hasBirthDataChanged, pickNextPrimary } = require('../services/profileEdit');
const {
  profileListCache, profileCache, predictionCache, invalidateProfileCaches,
} = require('../services/astroCache');
const { execQuery } = require('../utils/mongooseLean');

const router = express.Router();

const CreateKundliSchema = z.object({
  label: z.string().trim().min(1).max(60).optional().default('Self'),
  isPrimary: z.boolean().optional().default(true),
  name: z.string().trim().min(1).max(120),
  gender: z.enum(['male', 'female', 'other']).optional().default('other'),
  dateLocal: isoDate,
  timeLocal: z.string().regex(/^\d{1,2}:\d{2}(?::\d{2})?$/, 'Expected HH:mm or HH:mm:ss'),
  placeName: z.string().trim().min(2).max(200),
  lat: z.coerce.number().min(-90).max(90),
  lon: z.coerce.number().min(-180).max(180),
  tzIdentifier: ianaTimeZone,
});

// Editing: same birth fields; label / isPrimary / gender are optional (keep existing when omitted)
const UpdateKundliSchema = CreateKundliSchema.extend({
  label: z.string().trim().min(1).max(60).optional(),
  isPrimary: z.boolean().optional(),
  gender: z.enum(['male', 'female', 'other']).optional(),
});

router.use(requireAuth, requireVerified);
router.param('id', objectIdParam);

router.post('/', profileWriteLimiter, validateBody(CreateKundliSchema), async (req, res, next) => {
  try {
    const input = req.validatedBody;
    const computed = computeNatalKundli(input, {
      ephemerisOptions: { driver: env.EPHEMERIS_DRIVER },
    });

    if (input.isPrimary) {
      await KundliProfile.updateMany({ userId: req.user.id }, { $set: { isPrimary: false } });
    }

    const profile = await KundliProfile.create({
      userId: req.user.id,
      label: input.label,
      isPrimary: input.isPrimary,
      birthInput: {
        name: input.name,
        gender: input.gender,
        dateLocal: input.dateLocal,
        timeLocal: input.timeLocal,
        placeName: input.placeName,
        lat: input.lat,
        lon: input.lon,
        tzIdentifier: input.tzIdentifier,
      },
      engineVersion: computed.engineVersion,
      ephemerisDriver: computed.ephemerisDriver,
      ayanamsaSystem: computed.ayanamsaSystem,
      ayanamsaDegrees: computed.ayanamsaDegrees,
      resolvedInstant: computed.resolvedInstant,
      d1: computed.chart,
      d9: computed.chart.divisional.D9,
      d10: computed.chart.divisional.D10,
      shadbala: computed.shadbala,
      yogas: computed.yogas,
      dashaTimeline: computed.dashaTimeline,
    });

    const aiPromise = generateStructuredInterpretation(profile.toObject(), computed.predictions);
    const primaryPromise = input.isPrimary
      ? User.findByIdAndUpdate(req.user.id, { $set: { primaryProfileId: profile._id } })
      : Promise.resolve();
    const [aiInterpretation] = await Promise.all([aiPromise, primaryPromise]);

    const timeline = await PredictionTimeline.create({
      userId: req.user.id,
      profileId: profile._id,
      engineVersion: computed.engineVersion,
      currentDasha: computed.predictions.currentDasha,
      currentGochara: computed.predictions.currentGochara,
      futureTimeline: computed.predictions.futureTimeline,
      pastAudit: computed.predictions.pastAudit,
      lifePillars: computed.predictions.lifePillars,
      aiInterpretation,
    });

    const profileJson = profile.toObject();
    const timelineJson = typeof timeline.toObject === 'function' ? timeline.toObject() : timeline;
    invalidateProfileCaches(req.user.id, profile._id);
    profileCache.set(`${req.user.id}:${profile._id}`, profileJson);
    predictionCache.set(`${req.user.id}:${profile._id}`, { timeline: timelineJson, yogas: profileJson.yogas });

    return res.status(201).json({ profile, timeline });
  } catch (err) {
    if (err.message?.includes('Invalid birth') || err.message?.includes('Cannot resolve time zone')) {
      err.statusCode = 400;
    }
    return next(err);
  }
});

router.get('/', async (req, res, next) => {
  try {
    const profiles = await profileListCache.getOrLoad(String(req.user.id), () => execQuery(
      KundliProfile.find({ userId: req.user.id }),
      {
        select: 'label isPrimary birthInput d1.lagna engineVersion ephemerisDriver createdAt updatedAt',
        sort: { isPrimary: -1, createdAt: -1 },
        lean: true,
      }
    ));
    return res.json({ profiles });
  } catch (err) {
    return next(err);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const profile = await profileCache.getOrLoad(`${req.user.id}:${req.params.id}`, () => execQuery(
      KundliProfile.findOne({ _id: req.params.id, userId: req.user.id }),
      { lean: true }
    ));
    if (!profile) return res.status(404).json({ error: 'Kundli profile not found' });
    return res.json({ profile });
  } catch (err) {
    return next(err);
  }
});

router.put('/:id', profileWriteLimiter, validateBody(UpdateKundliSchema), async (req, res, next) => {
  try {
    const profile = await KundliProfile.findOne({ _id: req.params.id, userId: req.user.id });
    if (!profile) return res.status(404).json({ error: 'Kundli profile not found' });

    const body = req.validatedBody;
    const prev = profile.birthInput || {};
    const input = {
      name: body.name,
      gender: body.gender || prev.gender || 'other',
      dateLocal: body.dateLocal,
      timeLocal: body.timeLocal,
      placeName: body.placeName,
      lat: body.lat,
      lon: body.lon,
      tzIdentifier: body.tzIdentifier,
    };

    // Recalculate everything deterministically from the new birth data
    const computed = computeNatalKundli(input, {
      ephemerisOptions: { driver: env.EPHEMERIS_DRIVER },
    });
    const birthChanged = hasBirthDataChanged(prev, input);

    if (body.isPrimary === true && !profile.isPrimary) {
      await KundliProfile.updateMany({ userId: req.user.id }, { $set: { isPrimary: false } });
      profile.isPrimary = true;
      await User.findByIdAndUpdate(req.user.id, { $set: { primaryProfileId: profile._id } });
    }
    if (body.label) profile.label = body.label;

    profile.set({
      birthInput: input,
      engineVersion: computed.engineVersion,
      ephemerisDriver: computed.ephemerisDriver,
      ayanamsaSystem: computed.ayanamsaSystem,
      ayanamsaDegrees: computed.ayanamsaDegrees,
      resolvedInstant: computed.resolvedInstant,
      d1: computed.chart,
      d9: computed.chart.divisional.D9,
      d10: computed.chart.divisional.D10,
      shadbala: computed.shadbala,
      yogas: computed.yogas,
      dashaTimeline: computed.dashaTimeline,
    });
    await profile.save();

    const aiInterpretation = await generateStructuredInterpretation(profile.toObject(), computed.predictions);

    // Old predictions belong to the old chart: replace them. If the chart itself changed,
    // answers given in Life Audit and the AI chat context no longer apply either.
    const cleanup = [PredictionTimeline.deleteMany({ profileId: profile._id, userId: req.user.id })];
    if (birthChanged) {
      cleanup.push(
        AccuracyFeedback.deleteMany({ profileId: profile._id, userId: req.user.id }),
        ChatHistory.deleteMany({ profileId: profile._id, userId: req.user.id })
      );
    }
    await Promise.all(cleanup);

    const timeline = await PredictionTimeline.create({
      userId: req.user.id,
      profileId: profile._id,
      engineVersion: computed.engineVersion,
      currentDasha: computed.predictions.currentDasha,
      currentGochara: computed.predictions.currentGochara,
      futureTimeline: computed.predictions.futureTimeline,
      pastAudit: computed.predictions.pastAudit,
      lifePillars: computed.predictions.lifePillars,
      aiInterpretation,
    });

    invalidateProfileCaches(req.user.id, profile._id);

    return res.json({ profile, timeline, birthChanged });
  } catch (err) {
    if (err.message?.includes('Invalid birth') || err.message?.includes('Cannot resolve time zone')) {
      err.statusCode = 400;
    }
    return next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const profile = await KundliProfile.findOneAndDelete({ _id: req.params.id, userId: req.user.id });
    if (!profile) return res.status(404).json({ error: 'Kundli profile not found' });

    await Promise.all([
      PredictionTimeline.deleteMany({ profileId: profile._id, userId: req.user.id }),
      AccuracyFeedback.deleteMany({ profileId: profile._id, userId: req.user.id }),
      ChatHistory.deleteMany({ profileId: profile._id, userId: req.user.id }),
    ]);

    invalidateProfileCaches(req.user.id, profile._id);

    // If the primary chart was removed, promote the most recent remaining one
    let primaryProfileId = null;
    if (profile.isPrimary) {
      const remaining = await execQuery(
        KundliProfile.find({ userId: req.user.id }),
        { select: '_id createdAt', sort: { createdAt: -1 }, limit: 1, lean: true }
      );
      const nextPrimary = pickNextPrimary(remaining);
      if (nextPrimary) {
        primaryProfileId = nextPrimary._id;
        await Promise.all([
          KundliProfile.updateOne({ _id: nextPrimary._id }, { $set: { isPrimary: true } }),
          User.findByIdAndUpdate(req.user.id, { $set: { primaryProfileId } }),
        ]);
      } else {
        await User.findByIdAndUpdate(req.user.id, { $set: { primaryProfileId } });
      }
    }

    return res.json({ message: 'Kundli profile deleted', deletedId: String(profile._id), primaryProfileId });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
