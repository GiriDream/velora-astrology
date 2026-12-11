/**
 * tests/performance.test.js — Verifies Swiss Ephemeris native driver,
 * Dasha binary search parity, TTL/coalescing cache, query projections,
 * parallel DB execution, and Server-Timing telemetry.
 */
const request = require('supertest');

process.env.ASTRO_CACHE_TEST = '1';

jest.mock('../src/middleware/auth', () => ({
  requireAuth: (req, _res, next) => { req.user = { id: 'aaaaaaaaaaaaaaaaaaaaaaaa', verified: true }; next(); },
  forgetUser: jest.fn(),
  primeUserCache: jest.fn(),
  hashToken: jest.fn(),
  signAccessToken: jest.fn(),
  signRefreshToken: jest.fn(),
  verifyAccessToken: jest.fn(),
  verifyRefreshToken: jest.fn(),
}));

const mockQuery = (result) => {
  const state = { select: null, sort: null, limit: null, lean: false };
  const q = {
    select(s) { state.select = s; return q; },
    sort(s) { state.sort = s; return q; },
    limit(n) { state.limit = n; return q; },
    lean() { state.lean = true; return q; },
    then(resolve, reject) { return Promise.resolve(result(state)).then(resolve, reject); },
  };
  return q;
};

jest.mock('../src/models/KundliProfile', () => ({
  find: jest.fn(),
  findOne: jest.fn(),
  updateOne: jest.fn(),
  updateMany: jest.fn(),
  create: jest.fn(),
  findOneAndDelete: jest.fn(),
  deleteMany: jest.fn(),
  exists: jest.fn(),
}));
jest.mock('../src/models/PredictionTimeline', () => ({
  findOne: jest.fn(),
  findOneAndUpdate: jest.fn(),
  deleteMany: jest.fn(),
  create: jest.fn(),
}));

const KundliProfile = require('../src/models/KundliProfile');
const PredictionTimeline = require('../src/models/PredictionTimeline');

const app = require('../src/app');
const C = require('../src/constants/astro');
const { createEphemeris } = require('../src/astro/ephemeris');
const { computeNatalKundli } = require('../src/astro');
const { computeVimshottari, getPeriodAt } = require('../src/astro/dasha');
const { TtlCache } = require('../src/utils/cache');
const { invalidateUserCaches } = require('../src/services/astroCache');

const PROFILE_ID = '507f1f77bcf86cd799439011';

describe('Performance & Swiss Ephemeris verification', () => {
  afterEach(() => {
    invalidateUserCaches('aaaaaaaaaaaaaaaaaaaaaaaa');
    jest.clearAllMocks();
  });

  test('Swiss Ephemeris native driver loads without fallback and computes accurate chart', () => {
    const eph = createEphemeris({ driver: 'swisseph', forceNew: true });
    expect(eph.driver).toBe('swisseph');
    expect(eph.isFallback).toBe(false);

    const k = computeNatalKundli({
      name: 'Arjun',
      gender: 'male',
      dateLocal: '1993-08-14',
      timeLocal: '09:42',
      placeName: 'Chennai, India',
      lat: 13.0827,
      lon: 80.2707,
      tzIdentifier: 'Asia/Kolkata',
    }, { ephemeris: eph });

    expect(k.ephemerisDriver).toBe('swisseph');
    expect(k.ayanamsaDegrees).toBeCloseTo(23.768, 2);
    expect(k.chart.lagna.signName).toBe('Virgo');
    expect(k.chart.rasi.signName).toBe('Gemini');
    expect(k.yogas.length).toBeGreaterThan(3);
    expect(k.predictions.futureTimeline.windows.length).toBeGreaterThan(0);
  });

  test('binary-search getPeriodAt matches linear lookup across 100-year timeline', () => {
    const tl = computeVimshottari({ moonLongitude: 69.259, birthJD: 2449213.675, horizonYears: 100 });
    const start = tl.mahadashas[0].startJD;
    const end = tl.mahadashas[tl.mahadashas.length - 1].endJD;
    for (let jd = start; jd < end; jd += 173.5) {
      const fast = getPeriodAt(tl, jd);
      const md = tl.mahadashas.find((m) => jd >= m.startJD && jd < m.endJD);
      const ad = md?.antardashas.find((a) => jd >= a.startJD && jd < a.endJD) || null;
      const pd = ad?.pratyantardashas?.find((p) => jd >= p.startJD && jd < p.endJD) || null;
      expect(fast?.mahadasha.lord).toBe(md?.lord);
      expect(fast?.antardasha?.lord).toBe(ad?.lord);
      expect(fast?.pratyantardasha?.lord).toBe(pd?.lord);
    }
  });

  test('TtlCache coalesces concurrent in-flight requests and respects LRU/TTL', async () => {
    const cache = new TtlCache({ defaultTtlMs: 5000, maxEntries: 2 });
    let calls = 0;
    const loader = async () => {
      calls += 1;
      await new Promise((r) => setTimeout(r, 20));
      return { ok: true };
    };
    const [a, b, c] = await Promise.all([
      cache.getOrLoad('k1', loader),
      cache.getOrLoad('k1', loader),
      cache.getOrLoad('k1', loader),
    ]);
    expect(calls).toBe(1);
    expect(a).toEqual({ ok: true });
    expect(b).toEqual({ ok: true });
    expect(c).toEqual({ ok: true });

    cache.set('k2', 2);
    cache.get('k1'); // touch k1 so k2 is oldest
    cache.set('k3', 3); // evicts k2
    expect(cache.get('k2')).toBeUndefined();
    expect(cache.get('k1')).toEqual({ ok: true });
    expect(cache.get('k3')).toBe(3);
  });

  test('GET /api/kundli projects lightweight summary fields and serves cached repeats', async () => {
    let seenSelect = null;
    let seenLean = false;
    KundliProfile.find.mockImplementation(() => mockQuery((state) => {
      seenSelect = state.select;
      seenLean = state.lean;
      return [{ _id: PROFILE_ID, birthInput: { name: 'Arjun' }, d1: { lagna: { signName: 'Virgo' } }, isPrimary: true }];
    }));

    const r1 = await request(app).get('/api/kundli');
    expect(r1.status).toBe(200);
    expect(r1.headers['server-timing']).toMatch(/total;dur=/);
    expect(seenLean).toBe(true);
    expect(seenSelect).not.toContain('yogas');
    expect(seenSelect).not.toContain('dashaTimeline');
    expect(seenSelect).toContain('d1.lagna');

    const r2 = await request(app).get('/api/kundli');
    expect(r2.status).toBe(200);
    expect(KundliProfile.find).toHaveBeenCalledTimes(1);
  });

  test('GET /api/predictions/:profileId caches hit and skips KundliProfile rewrite on routine refresh', async () => {
    const eph = createEphemeris({ driver: 'swisseph' });
    const k = computeNatalKundli({
      name: 'Arjun',
      gender: 'male',
      dateLocal: '1993-08-14',
      timeLocal: '09:42',
      placeName: 'Chennai, India',
      lat: 13.0827,
      lon: 80.2707,
      tzIdentifier: 'Asia/Kolkata',
    }, { ephemeris: eph });

    const fakeProfile = {
      _id: PROFILE_ID,
      userId: 'aaaaaaaaaaaaaaaaaaaaaaaa',
      engineVersion: C.ENGINE_VERSION,
      birthInput: { name: 'Arjun', gender: 'male', tzIdentifier: 'Asia/Kolkata', lat: 13.0827, lon: 80.2707 },
      resolvedInstant: k.resolvedInstant,
      d1: k.chart,
      shadbala: k.shadbala,
      yogas: k.yogas,
      dashaTimeline: k.dashaTimeline,
    };
    const fakeTimeline = {
      _id: '507f1f77bcf86cd799439022',
      profileId: PROFILE_ID,
      userId: 'aaaaaaaaaaaaaaaaaaaaaaaa',
      engineVersion: C.ENGINE_VERSION,
      generatedAt: new Date(),
      ...k.predictions,
    };

    KundliProfile.findOne.mockImplementation(() => mockQuery(() => fakeProfile));
    PredictionTimeline.findOne.mockImplementation(() => mockQuery(() => fakeTimeline));

    const r1 = await request(app).get(`/api/predictions/${PROFILE_ID}`);
    expect(r1.status).toBe(200);
    expect(r1.body.timeline.currentDasha.label).toBe(k.predictions.currentDasha.label);
    expect(KundliProfile.updateOne).not.toHaveBeenCalled();

    // Repeat call served from cache with zero additional DB queries
    const r2 = await request(app).get(`/api/predictions/${PROFILE_ID}`);
    expect(r2.status).toBe(200);
    expect(KundliProfile.findOne).toHaveBeenCalledTimes(1);
    expect(PredictionTimeline.findOne).toHaveBeenCalledTimes(1);
  });
});
