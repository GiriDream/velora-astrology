/**
 * tests/liveTransits.test.js — Verifies astronomical accuracy, Rahu/Ketu/Jupiter/Saturn
 * transit date boundaries, birth-chart personalization, Tamil/English localization,
 * 7 life-domain breakdowns, notifications, and /api/transits/:profileId endpoint.
 */
const request = require('supertest');

jest.mock('../src/middleware/auth', () => ({
  requireAuth: (req, _res, next) => { req.user = { id: 'aaaaaaaaaaaaaaaaaaaaaaaa', verified: true, role: 'user' }; next(); },
}));
jest.mock('../src/models/KundliProfile', () => ({ findOne: jest.fn() }));

const KundliProfile = require('../src/models/KundliProfile');
const app = require('../src/app');
const env = require('../src/config/env');
const { computeNatalKundli } = require('../src/astro');
const { createEphemeris } = require('../src/astro/ephemeris');
const { computeLiveTransitReport } = require('../src/astro/liveTransits');

const INPUTS = [
  { name: 'Chart Alpha', gender: 'male', dateLocal: '1993-08-14', timeLocal: '09:42', lat: 13.0827, lon: 80.2707 },
  { name: 'Chart Beta', gender: 'female', dateLocal: '1996-11-22', timeLocal: '21:15', lat: 12.9716, lon: 77.5946 },
];

let charts;
let ephemeris;

beforeAll(() => {
  ephemeris = createEphemeris({ driver: env.EPHEMERIS_DRIVER });
  charts = INPUTS.map((i) => computeNatalKundli({
    ...i,
    placeName: 'India',
    tzIdentifier: 'Asia/Kolkata',
    ephemeris,
  }));
}, 120000);

describe('Live Planetary Transit Prediction Engine', () => {
  test('computes Jupiter, Saturn, Rahu, and Ketu live positions + exact current/upcoming dates', () => {
    const report = computeLiveTransitReport({
      natalChart: charts[0].chart,
      dashaTimeline: charts[0].dashaTimeline,
      ephemeris,
      tz: 'Asia/Kolkata',
      targetDate: '2026-12-11',
      lang: 'en',
    });

    expect(report.referenceDate).toBe('2026-12-11');
    expect(report.planetOrder).toEqual(['Jupiter', 'Saturn', 'Rahu', 'Ketu']);

    for (const p of ['Jupiter', 'Saturn', 'Rahu', 'Ketu']) {
      const block = report.planets[p];
      expect(block).toBeDefined();
      expect(block.live.sign).toBeGreaterThanOrEqual(0);
      expect(block.live.sign).toBeLessThanOrEqual(11);
      expect(block.live.nakshatra.name).toBeTruthy();
      expect(block.live.nakshatra.pada).toBeGreaterThanOrEqual(1);
      expect(block.live.nakshatra.pada).toBeLessThanOrEqual(4);

      expect(block.current.startDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(block.current.endDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(block.current.startDate <= '2026-12-11').toBe(true);
      expect(block.current.endDate >= '2026-12-11').toBe(true);
      expect(block.current.positiveEffects.length).toBeGreaterThanOrEqual(1);
      expect(block.current.negativeEffects.length).toBeGreaterThanOrEqual(1);

      expect(block.upcoming.length).toBeGreaterThanOrEqual(1);
      for (const up of block.upcoming) {
        expect(up.startDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect(up.endDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect(up.startDate < up.endDate).toBe(true);
      }

      // All 7 life areas must exist with summary, positive, and caution
      expect(Object.keys(block.current.domains)).toEqual([
        'career', 'finance', 'marriage', 'relationships', 'health', 'family', 'personalLife',
      ]);
      for (const dom of Object.values(block.current.domains)) {
        expect(['favorable', 'mixed', 'challenging']).toContain(dom.rating);
        expect(dom.summary.length).toBeGreaterThan(20);
        expect(dom.positive.length).toBeGreaterThan(10);
        expect(dom.caution.length).toBeGreaterThan(10);
      }
    }

    // Astronomical invariant: Ketu is always 180 deg opposite Rahu
    const rahuSign = report.planets.Rahu.live.sign;
    const ketuSign = report.planets.Ketu.live.sign;
    expect((rahuSign + 6) % 12).toBe(ketuSign);
    expect(report.notifications.length).toBeGreaterThanOrEqual(1);
  });

  test('personalizes predictions distinctly per user birth chart (Lagna, Rasi, planets, Ashtakavarga)', () => {
    const repA = computeLiveTransitReport({
      natalChart: charts[0].chart,
      dashaTimeline: charts[0].dashaTimeline,
      ephemeris,
      tz: 'Asia/Kolkata',
      targetDate: '2026-12-11',
      lang: 'en',
    });
    const repB = computeLiveTransitReport({
      natalChart: charts[1].chart,
      dashaTimeline: charts[1].dashaTimeline,
      ephemeris,
      tz: 'Asia/Kolkata',
      targetDate: '2026-12-11',
      lang: 'en',
    });

    // Different Lagna / Rasi yield distinct personalized narratives and house placements
    expect(repA.chartContext.lagnaSign).not.toBe(repB.chartContext.lagnaSign);
    expect(repA.planets.Saturn.current.houseFromLagna).not.toBe(repB.planets.Saturn.current.houseFromLagna);
    expect(repA.planets.Saturn.current.overview).not.toBe(repB.planets.Saturn.current.overview);
    expect(repA.planets.Jupiter.current.domains.career.summary).not.toBe(repB.planets.Jupiter.current.domains.career.summary);
  });

  test('supports full Tamil (ta) localization', () => {
    const repTa = computeLiveTransitReport({
      natalChart: charts[0].chart,
      dashaTimeline: charts[0].dashaTimeline,
      ephemeris,
      tz: 'Asia/Kolkata',
      targetDate: '2026-12-11',
      lang: 'ta',
    });

    expect(repTa.lang).toBe('ta');
    expect(repTa.planets.Jupiter.title).toContain('குரு');
    expect(repTa.planets.Saturn.title).toContain('சனி');
    expect(repTa.planets.Rahu.title).toContain('ராகு');
    expect(repTa.planets.Ketu.title).toContain('கேது');
    expect(repTa.planets.Jupiter.current.domains.career.label).toContain('தொழில்');
    expect(repTa.planets.Jupiter.current.overview).toMatch(/[\u0B80-\u0BFF]/);
  });
});

describe('GET /api/transits/:profileId', () => {
  beforeEach(() => {
    KundliProfile.findOne.mockReset();
  });

  test('returns personalized live transits for owned profile in English and Tamil', async () => {
    const pid = 'bbbbbbbbbbbbbbbbbbbbbbbb';
    KundliProfile.findOne.mockResolvedValue({
      _id: pid,
      birthInput: { tzIdentifier: 'Asia/Kolkata' },
      d1: charts[0].chart,
      dashaTimeline: charts[0].dashaTimeline,
      ephemerisDriver: ephemeris.driver,
    });

    const resEn = await request(app).get(`/api/transits/${pid}?lang=en&date=2026-12-11`);
    expect(resEn.status).toBe(200);
    expect(resEn.body.profileId).toBe(pid);
    expect(resEn.body.transits.planets.Jupiter.current.startDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(resEn.body.transits.planets.Rahu.upcoming.length).toBeGreaterThanOrEqual(1);

    const resTa = await request(app).get(`/api/transits/${pid}?lang=ta&date=2026-12-11`);
    expect(resTa.status).toBe(200);
    expect(resTa.body.transits.lang).toBe('ta');
    expect(resTa.body.transits.planets.Saturn.title).toContain('சனி');
  });

  test('validates query params and returns 404 when profile is missing', async () => {
    const pid = 'cccccccccccccccccccccccc';
    KundliProfile.findOne.mockResolvedValue(null);

    expect((await request(app).get(`/api/transits/${pid}?lang=fr`)).status).toBe(400);
    expect((await request(app).get(`/api/transits/${pid}?date=2026-12-11`)).status).toBe(404);
  });
});
