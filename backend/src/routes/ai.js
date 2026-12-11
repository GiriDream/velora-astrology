/**
 * routes/ai.js — Context-Aware Anti-Hallucination AI Astrologer Chat
 */
const express = require('express');
const { z } = require('zod');
const env = require('../config/env');
const KundliProfile = require('../models/KundliProfile');
const PredictionTimeline = require('../models/PredictionTimeline');
const ChatHistory = require('../models/ChatHistory');
const { requireAuth } = require('../middleware/auth');
const { requireVerified } = require('../middleware/verified');
const { validateBody } = require('../middleware/validate');
const { objectIdParam } = require('../middleware/objectId');
const { aiChatLimiter } = require('../middleware/rateLimits');
const { computePredictionBundle } = require('../astro');
const { answerAstroQuestion } = require('../services/aiInterpreter');
const { execQuery } = require('../utils/mongooseLean');

const router = express.Router();
router.use(requireAuth, requireVerified);
router.param('profileId', objectIdParam);

const ChatQuestionSchema = z.object({
  question: z.string().trim().min(2).max(1200),
});

router.get('/chat/:profileId', async (req, res, next) => {
  try {
    const [profile, history] = await Promise.all([
      execQuery(
        KundliProfile.findOne({ _id: req.params.profileId, userId: req.user.id }),
        { select: '_id', lean: true }
      ),
      execQuery(
        ChatHistory.findOne({ userId: req.user.id, profileId: req.params.profileId }),
        { select: 'messages', lean: true }
      ),
    ]);
    if (!profile) return res.status(404).json({ error: 'Kundli profile not found' });

    return res.json({ messages: history?.messages || [] });
  } catch (err) {
    return next(err);
  }
});

router.post('/chat/:profileId', aiChatLimiter, validateBody(ChatQuestionSchema), async (req, res, next) => {
  try {
    // Load profile, timeline, and chat history in parallel (1 RTT instead of 3 sequential RTTs).
    const [profile, existingTimeline, existingChat] = await Promise.all([
      execQuery(
        KundliProfile.findOne({ _id: req.params.profileId, userId: req.user.id }),
        { lean: true }
      ),
      execQuery(
        PredictionTimeline.findOne({ profileId: req.params.profileId, userId: req.user.id }),
        { lean: true }
      ),
      ChatHistory.findOne({ userId: req.user.id, profileId: req.params.profileId }),
    ]);
    if (!profile) return res.status(404).json({ error: 'Kundli profile not found' });

    let timeline = existingTimeline;
    if (!timeline) {
      const fresh = computePredictionBundle({
        birthJD: profile.resolvedInstant.jdUT,
        gender: profile.birthInput.gender,
        chart: profile.d1,
        shadbala: profile.shadbala,
        yogas: profile.yogas,
        dashaTimeline: profile.dashaTimeline,
      }, { ephemerisOptions: { driver: env.EPHEMERIS_DRIVER } });
      const created = await PredictionTimeline.create({
        userId: req.user.id,
        profileId: profile._id,
        engineVersion: fresh.engineVersion,
        currentDasha: fresh.currentDasha,
        currentGochara: fresh.currentGochara,
        futureTimeline: fresh.futureTimeline,
        pastAudit: fresh.pastAudit,
        lifePillars: fresh.lifePillars,
      });
      timeline = typeof created.toObject === 'function' ? created.toObject() : created;
    }

    const chatDoc = existingChat || new ChatHistory({ userId: req.user.id, profileId: profile._id, messages: [] });

    const { question } = req.validatedBody;
    const reply = await answerAstroQuestion({
      profile,
      timeline,
      history: chatDoc.messages,
      question,
    });

    chatDoc.messages.push({ role: 'user', content: question });
    chatDoc.messages.push({
      role: 'assistant',
      content: reply.answer,
      provider: reply.provider,
      groundedFactsUsed: reply.groundedFactsUsed,
    });
    if (chatDoc.messages.length > 60) {
      chatDoc.messages = chatDoc.messages.slice(-60);
    }
    await chatDoc.save();

    return res.json({
      reply: chatDoc.messages[chatDoc.messages.length - 1],
      messages: chatDoc.messages,
    });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
