/**
 * routes/feedback.js — Past Event Validation ("Life Audit") Yes/Partial/No Feedback
 */
const express = require('express');
const { z } = require('zod');
const AccuracyFeedback = require('../models/AccuracyFeedback');
const KundliProfile = require('../models/KundliProfile');
const { requireAuth } = require('../middleware/auth');
const { requireVerified } = require('../middleware/verified');
const { validateBody } = require('../middleware/validate');
const { objectIdParam } = require('../middleware/objectId');
const { objectIdString } = require('../utils/validators');
const { execQuery } = require('../utils/mongooseLean');

const router = express.Router();
router.use(requireAuth, requireVerified);
router.param('profileId', objectIdParam);

const FeedbackSchema = z.object({
  profileId: objectIdString,
  eventId: z.string().min(2).max(120),
  rangeLabel: z.string().min(2).max(160),
  category: z.string().min(2).max(80),
  astroBasis: z.string().min(2).max(400),
  verdict: z.enum(['yes', 'partial', 'no']),
  note: z.string().max(500).optional().default(''),
});

function summarizeStats(items) {
  if (!items.length) return { total: 0, yes: 0, partial: 0, no: 0, accuracyPercent: null };
  const yes = items.filter((i) => i.verdict === 'yes').length;
  const partial = items.filter((i) => i.verdict === 'partial').length;
  const no = items.filter((i) => i.verdict === 'no').length;
  const accuracyPercent = Math.round(((yes + 0.5 * partial) / items.length) * 100);
  return { total: items.length, yes, partial, no, accuracyPercent };
}

router.post('/', validateBody(FeedbackSchema), async (req, res, next) => {
  try {
    const body = req.validatedBody;
    const profile = await execQuery(
      KundliProfile.findOne({ _id: body.profileId, userId: req.user.id }),
      { select: '_id', lean: true }
    );
    if (!profile) return res.status(404).json({ error: 'Kundli profile not found' });

    const doc = await execQuery(
      AccuracyFeedback.findOneAndUpdate(
        { userId: req.user.id, profileId: profile._id, eventId: body.eventId },
        {
          $set: {
            rangeLabel: body.rangeLabel,
            category: body.category,
            astroBasis: body.astroBasis,
            verdict: body.verdict,
            note: body.note,
          },
        },
        { upsert: true, new: true }
      ),
      { lean: true }
    );

    const all = await execQuery(
      AccuracyFeedback.find({ userId: req.user.id, profileId: profile._id }),
      { select: 'verdict', lean: true }
    );
    return res.status(201).json({ feedback: doc, stats: summarizeStats(all) });
  } catch (err) {
    return next(err);
  }
});

router.get('/:profileId', async (req, res, next) => {
  try {
    const [profile, items] = await Promise.all([
      execQuery(
        KundliProfile.findOne({ _id: req.params.profileId, userId: req.user.id }),
        { select: '_id', lean: true }
      ),
      execQuery(
        AccuracyFeedback.find({ userId: req.user.id, profileId: req.params.profileId }),
        { sort: { createdAt: -1 }, lean: true }
      ),
    ]);
    if (!profile) return res.status(404).json({ error: 'Kundli profile not found' });

    return res.json({ items, stats: summarizeStats(items) });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
