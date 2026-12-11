/**
 * routes/admin.js — Role-Based Admin Panel APIs
 *
 * Protected by requireAuth + requireVerified + requireAdmin.
 * Provides platform statistics, user search/filtering with highlighted mobile numbers,
 * detailed user activity & profiles, block/unblock, role assignment, and user deletion.
 */
const express = require('express');
const mongoose = require('mongoose');
const { z } = require('zod');
const env = require('../config/env');
const User = require('../models/User');
const KundliProfile = require('../models/KundliProfile');
const PredictionTimeline = require('../models/PredictionTimeline');
const ChatHistory = require('../models/ChatHistory');
const AccuracyFeedback = require('../models/AccuracyFeedback');
const Otp = require('../models/Otp');
const PasswordReset = require('../models/PasswordReset');
const { requireAuth, forgetUser } = require('../middleware/auth');
const { requireVerified } = require('../middleware/verified');
const { requireAdmin } = require('../middleware/admin');
const { validateBody, validateQuery } = require('../middleware/validate');
const { objectIdParam } = require('../middleware/objectId');
const { getPerfSummary } = require('../middleware/perfMonitor');
const { createEphemeris } = require('../astro/ephemeris');
const { invalidateUserCaches } = require('../services/astroCache');
const { TtlCache } = require('../utils/cache');
const { execQuery } = require('../utils/mongooseLean');

const router = express.Router();
router.use(requireAuth, requireVerified, requireAdmin);
router.param('id', objectIdParam);

const adminStatsCache = new TtlCache({ defaultTtlMs: 30_000, maxEntries: 10 });

const escapeRegex = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const UsersQuerySchema = z.object({
  q: z.string().trim().max(120).optional().default(''),
  status: z.enum(['all', 'active', 'blocked', 'verified', 'unverified']).default('all'),
  role: z.enum(['all', 'user', 'admin']).default('all'),
  sort: z.enum(['newest', 'oldest', 'name', 'profiles']).default('newest'),
  page: z.coerce.number().int().min(1).max(10000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

const StatusPatchSchema = z.object({
  isBlocked: z.boolean(),
  reason: z.string().trim().max(300).optional().default(''),
});

const RolePatchSchema = z.object({
  role: z.enum(['user', 'admin']),
});

function serializeAdminUser(u, counts = {}) {
  const id = String(u._id);
  return {
    _id: id,
    name: u.name,
    email: u.email,
    phone: u.phone || null,
    gender: u.gender || 'other',
    role: u.role || 'user',
    emailVerified: Boolean(u.emailVerified),
    phoneVerified: Boolean(u.phoneVerified),
    verified: Boolean(u.emailVerified || u.phoneVerified),
    isBlocked: Boolean(u.isBlocked),
    blockedAt: u.blockedAt || null,
    blockedReason: u.blockedReason || '',
    lastLoginAt: u.lastLoginAt || null,
    createdAt: u.createdAt,
    profileCount: counts.profiles ?? u.profileCount ?? 0,
    chatCount: counts.chats ?? 0,
    feedbackCount: counts.feedbacks ?? 0,
  };
}

const trusted = (v) => (typeof mongoose.trusted === 'function' ? mongoose.trusted(v) : v);

function buildUserFilter({ q, status, role }) {
  const and = [];
  if (q) {
    const rx = new RegExp(escapeRegex(q), 'i');
    and.push({ $or: [{ name: rx }, { email: rx }, { phone: rx }] });
  }
  if (role !== 'all') and.push({ role });
  if (status === 'active') and.push({ isBlocked: trusted({ $ne: true }) });
  else if (status === 'blocked') and.push({ isBlocked: true });
  else if (status === 'verified') and.push({ $or: [{ emailVerified: true }, { phoneVerified: true }] });
  else if (status === 'unverified') and.push({ emailVerified: trusted({ $ne: true }), phoneVerified: trusted({ $ne: true }) });

  if (and.length === 0) return {};
  if (and.length === 1) return and[0];
  return { $and: and };
}

router.get('/stats', async (_req, res, next) => {
  try {
    const stats = await adminStatsCache.getOrLoad('platform-stats', async () => {
      const now = Date.now();
      const sevenDaysAgo = new Date(now - 7 * 86400_000);
      const thirtyDaysAgo = new Date(now - 30 * 86400_000);

      const [
        totalUsers,
        verifiedUsers,
        blockedUsers,
        adminUsers,
        newLast7Days,
        newLast30Days,
        totalProfiles,
        totalTimelines,
        totalChatThreads,
        feedbackBreakdown,
        recentUsers,
      ] = await Promise.all([
        User.countDocuments({}),
        User.countDocuments({ $or: [{ emailVerified: true }, { phoneVerified: true }] }),
        User.countDocuments({ isBlocked: true }),
        User.countDocuments({ role: 'admin' }),
        User.countDocuments({ createdAt: trusted({ $gte: sevenDaysAgo }) }),
        User.countDocuments({ createdAt: trusted({ $gte: thirtyDaysAgo }) }),
        KundliProfile.countDocuments({}),
        PredictionTimeline.countDocuments({}),
        ChatHistory.countDocuments({}),
        AccuracyFeedback.aggregate([{ $group: { _id: '$verdict', count: { $sum: 1 } } }]),
        execQuery(
          User.find({}),
          {
            select: 'name email phone role emailVerified phoneVerified isBlocked createdAt lastLoginAt',
            sort: { createdAt: -1 },
            limit: 5,
            lean: true,
          }
        ),
      ]);

      const verdictCounts = { yes: 0, partial: 0, no: 0 };
      for (const row of feedbackBreakdown || []) {
        if (row._id in verdictCounts) verdictCounts[row._id] = row.count;
      }
      const totalFeedbacks = verdictCounts.yes + verdictCounts.partial + verdictCounts.no;
      const accuracyPercent = totalFeedbacks
        ? Math.round(((verdictCounts.yes + 0.5 * verdictCounts.partial) / totalFeedbacks) * 100)
        : null;

      return {
        users: {
          total: totalUsers,
          verified: verifiedUsers,
          unverified: Math.max(0, totalUsers - verifiedUsers),
          blocked: blockedUsers,
          admins: adminUsers,
          newLast7Days,
          newLast30Days,
        },
        content: {
          profiles: totalProfiles,
          timelines: totalTimelines,
          chatThreads: totalChatThreads,
          feedbacks: totalFeedbacks,
          verdictCounts,
          accuracyPercent,
        },
        recentUsers: (recentUsers || []).map((u) => serializeAdminUser(u)),
      };
    });

    const eph = createEphemeris({ driver: env.EPHEMERIS_DRIVER });
    const db = require('../config/db'); // eslint-disable-line global-require
    return res.json({
      ...stats,
      system: {
        ephemerisDriver: eph.driver,
        isFallbackDriver: eph.isFallback,
        db: db.getDbDiagnostics ? db.getDbDiagnostics() : { state: db.state() },
        performance: getPerfSummary(),
      },
    });
  } catch (err) {
    return next(err);
  }
});

router.get('/users', validateQuery(UsersQuerySchema), async (req, res, next) => {
  try {
    const {
      q, status, role, sort, page, limit,
    } = req.validatedQuery;
    const filter = buildUserFilter({ q, status, role });
    const skip = (page - 1) * limit;

    let users;
    let total;

    if (sort === 'profiles') {
      const [aggResult] = await User.aggregate([
        { $match: filter },
        {
          $lookup: {
            from: KundliProfile.collection.name,
            let: { uid: '$_id' },
            pipeline: [
              { $match: { $expr: { $eq: ['$userId', '$$uid'] } } },
              { $project: { _id: 1 } },
            ],
            as: '_profiles',
          },
        },
        { $addFields: { profileCount: { $size: '$_profiles' } } },
        { $project: { _profiles: 0, passwordHash: 0, refreshTokens: 0, failedLoginCount: 0, lockUntil: 0 } },
        {
          $facet: {
            items: [
              { $sort: { profileCount: -1, createdAt: -1 } },
              { $skip: skip },
              { $limit: limit },
            ],
            meta: [{ $count: 'total' }],
          },
        },
      ]);
      users = aggResult?.items || [];
      total = aggResult?.meta?.[0]?.total || 0;
    } else {
      const sortSpec = sort === 'oldest'
        ? { createdAt: 1 }
        : sort === 'name'
          ? { name: 1, createdAt: -1 }
          : { createdAt: -1 };
      [users, total] = await Promise.all([
        execQuery(
          User.find(filter),
          {
            select: 'name email phone gender role emailVerified phoneVerified isBlocked blockedAt blockedReason lastLoginAt createdAt',
            sort: sortSpec,
            skip,
            limit,
            lean: true,
          }
        ),
        User.countDocuments(filter),
      ]);
    }

    const userIds = users.map((u) => new mongoose.Types.ObjectId(String(u._id)));
    let profileCounts = [];
    let chatCounts = [];
    let feedbackCounts = [];

    if (userIds.length > 0) {
      [profileCounts, chatCounts, feedbackCounts] = await Promise.all([
        sort === 'profiles'
          ? Promise.resolve([])
          : KundliProfile.aggregate([
              { $match: { userId: { $in: userIds } } },
              { $group: { _id: '$userId', count: { $sum: 1 } } },
            ]),
        ChatHistory.aggregate([
          { $match: { userId: { $in: userIds } } },
          { $group: { _id: '$userId', count: { $sum: 1 } } },
        ]),
        AccuracyFeedback.aggregate([
          { $match: { userId: { $in: userIds } } },
          { $group: { _id: '$userId', count: { $sum: 1 } } },
        ]),
      ]);
    }

    const toMap = (rows) => new Map(rows.map((r) => [String(r._id), r.count]));
    const pMap = toMap(profileCounts);
    const cMap = toMap(chatCounts);
    const fMap = toMap(feedbackCounts);

    const enriched = users.map((u) => {
      const id = String(u._id);
      return serializeAdminUser(u, {
        profiles: sort === 'profiles' ? u.profileCount : (pMap.get(id) || 0),
        chats: cMap.get(id) || 0,
        feedbacks: fMap.get(id) || 0,
      });
    });

    return res.json({
      users: enriched,
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    });
  } catch (err) {
    return next(err);
  }
});

router.get('/users/:id', async (req, res, next) => {
  try {
    const userId = req.params.id;
    const [user, profiles, chats, feedbacks] = await Promise.all([
      execQuery(
        User.findById(userId),
        {
          select: 'name email phone gender role emailVerified phoneVerified emailVerifiedAt phoneVerifiedAt isBlocked blockedAt blockedReason lastLoginAt primaryProfileId createdAt updatedAt',
          lean: true,
        }
      ),
      execQuery(
        KundliProfile.find({ userId }),
        {
          select: 'label isPrimary birthInput d1.lagna.signName d1.rasi.signName d1.nakshatra.name ephemerisDriver createdAt',
          sort: { isPrimary: -1, createdAt: -1 },
          lean: true,
        }
      ),
      execQuery(
        ChatHistory.find({ userId }),
        { select: 'profileId messages updatedAt', lean: true }
      ),
      execQuery(
        AccuracyFeedback.find({ userId }),
        { select: 'verdict category rangeLabel createdAt', sort: { createdAt: -1 }, lean: true }
      ),
    ]);

    if (!user) return res.status(404).json({ error: 'User not found' });

    const totalMessages = (chats || []).reduce((sum, c) => sum + (c.messages?.length || 0), 0);
    const verdictCounts = { yes: 0, partial: 0, no: 0 };
    (feedbacks || []).forEach((f) => {
      if (f.verdict in verdictCounts) verdictCounts[f.verdict] += 1;
    });

    return res.json({
      user: serializeAdminUser(user, {
        profiles: profiles.length,
        chats: chats.length,
        feedbacks: feedbacks.length,
      }),
      profiles: (profiles || []).map((p) => ({
        _id: String(p._id),
        label: p.label,
        isPrimary: Boolean(p.isPrimary),
        name: p.birthInput?.name,
        dateLocal: p.birthInput?.dateLocal,
        timeLocal: p.birthInput?.timeLocal,
        placeName: p.birthInput?.placeName,
        lagna: p.d1?.lagna?.signName || null,
        rasi: p.d1?.rasi?.signName || null,
        nakshatra: p.d1?.nakshatra?.name || null,
        ephemerisDriver: p.ephemerisDriver,
        createdAt: p.createdAt,
      })),
      activity: {
        chatThreads: chats.length,
        totalChatMessages: totalMessages,
        lastChatAt: chats.length ? chats.map((c) => c.updatedAt).sort().reverse()[0] : null,
        feedbackCount: feedbacks.length,
        verdictCounts,
      },
    });
  } catch (err) {
    return next(err);
  }
});

router.patch('/users/:id/status', validateBody(StatusPatchSchema), async (req, res, next) => {
  try {
    if (String(req.params.id) === String(req.user.id)) {
      return res.status(400).json({ error: 'You cannot suspend your own administrator account.' });
    }
    const { isBlocked, reason } = req.validatedBody;
    const update = isBlocked
      ? {
          $set: {
            isBlocked: true,
            blockedAt: new Date(),
            blockedReason: reason || 'Suspended by administrator',
            refreshTokens: [],
          },
          $inc: { tokenVersion: 1 },
        }
      : {
          $set: {
            isBlocked: false,
            blockedAt: null,
            blockedReason: '',
          },
        };

    const updated = await execQuery(
      User.findByIdAndUpdate(req.params.id, update, { new: true }),
      { select: 'name email phone gender role emailVerified phoneVerified isBlocked blockedAt blockedReason lastLoginAt createdAt', lean: true }
    );
    if (!updated) return res.status(404).json({ error: 'User not found' });

    if (forgetUser) forgetUser(req.params.id);
    if (isBlocked) invalidateUserCaches(req.params.id);
    adminStatsCache.clear();

    // eslint-disable-next-line no-console
    console.warn(`[admin] user ${req.params.id} ${isBlocked ? 'blocked' : 'unblocked'} by admin=${req.user.id}`);
    return res.json({ user: serializeAdminUser(updated) });
  } catch (err) {
    return next(err);
  }
});

router.patch('/users/:id/role', validateBody(RolePatchSchema), async (req, res, next) => {
  try {
    if (String(req.params.id) === String(req.user.id)) {
      return res.status(400).json({ error: 'You cannot change your own administrator role.' });
    }
    const { role } = req.validatedBody;
    const updated = await execQuery(
      User.findByIdAndUpdate(req.params.id, { $set: { role } }, { new: true }),
      { select: 'name email phone gender role emailVerified phoneVerified isBlocked blockedAt blockedReason lastLoginAt createdAt', lean: true }
    );
    if (!updated) return res.status(404).json({ error: 'User not found' });

    if (forgetUser) forgetUser(req.params.id);
    adminStatsCache.clear();

    // eslint-disable-next-line no-console
    console.warn(`[admin] user ${req.params.id} role set to ${role} by admin=${req.user.id}`);
    return res.json({ user: serializeAdminUser(updated) });
  } catch (err) {
    return next(err);
  }
});

router.delete('/users/:id', async (req, res, next) => {
  try {
    if (String(req.params.id) === String(req.user.id)) {
      return res.status(400).json({ error: 'Use account settings to delete your own account.' });
    }
    const user = await execQuery(User.findById(req.params.id), { select: '_id', lean: true });
    if (!user) return res.status(404).json({ error: 'User not found' });

    const filter = { userId: user._id };
    await Promise.all([
      Otp.deleteMany(filter),
      PasswordReset.deleteMany(filter),
      ChatHistory.deleteMany(filter),
      AccuracyFeedback.deleteMany(filter),
      PredictionTimeline.deleteMany(filter),
      KundliProfile.deleteMany(filter),
    ]);
    await User.deleteOne({ _id: user._id });

    if (forgetUser) forgetUser(user._id);
    invalidateUserCaches(user._id);
    adminStatsCache.clear();

    // eslint-disable-next-line no-console
    console.warn(`[admin] user ${user._id} deleted by admin=${req.user.id}`);
    return res.json({ message: 'User and all associated data deleted', deletedId: String(user._id) });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
