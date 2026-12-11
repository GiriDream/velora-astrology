/**
 * horoscope.test.js: full 12-house + planet + nakshatra + pada reading, unified into one prediction.
 */
const request = require('supertest');

jest.mock('../src/middleware/auth', () => ({
  requireAuth: (req, _res, next) => { req.user = { id: 'aaaaaaaaaaaaaaaaaaaaaaaa', verified: true }; next(); },
}));
jest.mock('../src/models/KundliProfile', () => ({ findOne: jest.fn() }));

const KundliProfile = require('../src/models/KundliProfile');
const app = require('../src/app');
const C = require('../src/constants/astro');
const { computeNatalKundli } = require('../src/astro');
const { analyzeHoroscope } = require('../src/astro/horoscopeReading');
const { analyzeMarriageType } = require('../src/astro/marriageType');

const INPUTS = [
  { name: 'A', gender: 'male', dateLocal: '1993-08-14', timeLocal: '09:42', lat: 13.0827, lon: 80.2707 },
  { name: 'B', gender: 'female', dateLocal: '1995-03-22', timeLocal: '16:15', lat: 12.9716, lon: 77.5946 },
];
const AS_OF_JD = 2461385; // fixed "now" so the dasha part is deterministic

let computed;
let readings;
beforeAll(() => {
  computed = INPUTS.map((i) => computeNatalKundli({ ...i, placeName: 'X, India', tzIdentifier: 'Asia/Kolkata' }));
  readings = computed.map((r, idx) => analyzeHoroscope({
    chart: r.chart, shadbala: r.shadbala, yogas: r.yogas, dashaTimeline: r.dashaTimeline,
    gender: INPUTS[idx].gender, marriageType: analyzeMarriageType(r.chart), asOfJD: AS_OF_JD,
  }));
}, 120000);

describe('12-house analysis', () => {
  test('covers all 12 houses, consistent with the chart (sign, lord, occupants)', () => {
    const { houses } = readings[0];
    const { chart } = computed[0];
    expect(houses.map((h) => h.house)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    houses.forEach((h) => {
      expect(h.lord).toBe(chart.houseLords[h.house]);
      expect(h.sign).toBe(chart.houses[h.house - 1].signName);
      expect(h.occupants).toEqual(chart.houses[h.house - 1].planets);
      expect(h.significance.length).toBeGreaterThan(20);
      expect(h.reading).toContain(h.lord);
      expect(['Very strong', 'Strong', 'Moderate', 'Challenged', 'Weak']).toContain(h.strength);
    });
  });

  test('every occupant gets a placement-specific prediction in its house reading', () => {
    const { houses } = readings[0];
    houses.filter((h) => h.occupants.length).forEach((h) => {
      h.occupants.forEach((p) => expect(h.reading).toContain(`${p} here:`));
    });
  });
});

describe('Planet + Nakshatra + Pada analysis', () => {
  test('every planet has the correct nakshatra, pada and star-lord from the chart', () => {
    readings.forEach((rd, idx) => {
      const { chart } = computed[idx];
      expect(rd.planets.map((p) => p.planet).sort()).toEqual(Object.keys(chart.planets).sort());
      rd.planets.forEach((p) => {
        const src = chart.planets[p.planet];
        expect(p.nakshatra.name).toBe(src.nakshatra.name);
        expect(p.nakshatra.pada).toBe(src.nakshatra.pada);
        expect(p.nakshatra.pada).toBeGreaterThanOrEqual(1);
        expect(p.nakshatra.pada).toBeLessThanOrEqual(4);
        expect(p.nakshatra.lord).toBe(C.NAKSHATRAS[src.nakshatra.index].lord);
        expect(p.house).toBe(src.house);
        expect(p.reading).toContain(src.nakshatra.name);
        expect(p.reading).toContain(`Pada ${src.nakshatra.pada}`);
        expect(p.reading).toContain('star-lord');
      });
    });
  });
});

describe('Unified final prediction', () => {
  test('has all requested life areas, each with a coherent narrative', () => {
    const ids = readings[0].areas.map((a) => a.id);
    ['personality', 'career', 'finance', 'marriage', 'relationships', 'family', 'health', 'education'].forEach((id) => expect(ids).toContain(id));
    readings[0].areas.forEach((a) => {
      expect(Number.isFinite(a.score)).toBe(true);
      expect(['Very favourable', 'Favourable', 'Mixed', 'Needs care', 'Challenging']).toContain(a.label);
      expect(a.narrative).toMatch(/Practical guidance:/);
      expect(a.narrative).toMatch(/Taken together/);
    });
    expect(readings[0].areas.find((a) => a.id === 'marriage').narrative).toMatch(/love-marriage/);
  });

  test('the overall reading blends houses, nakshatras, yogas and the running dasha', () => {
    const rd = readings[0];
    const text = rd.overall.paragraphs.join(' ');
    const { chart } = computed[0];
    expect(rd.overall.headline).toContain(chart.lagna.signName);
    expect(rd.overall.headline).toContain(chart.planets.Moon.nakshatra.name);
    expect(text).toContain(chart.houseLords[1]);                 // ascendant lord
    expect(text).toMatch(/Mahadasha|period/);                     // dasha timing
    expect(text).toMatch(/house/);                                // houses
    expect(rd.overall.paragraphs.length).toBeGreaterThanOrEqual(4);
    expect(rd.overall.strengths.length).toBeGreaterThan(0);
    expect(rd.overall.challenges.length).toBeGreaterThan(0);
    expect(rd.overall.opportunities.length).toBeGreaterThan(0);
    expect(rd.interactions.length).toBeGreaterThan(3);
  });

  test('no repeated sentences inside the overall reading or inside any single area narrative', () => {
    const split = (t) => t.split(/(?<=[.!?])\s+/).map((s) => s.trim()).filter((s) => s.length > 25);
    const check = (t) => {
      const parts = split(t);
      expect(new Set(parts).size).toBe(parts.length);
    };
    readings.forEach((rd) => {
      check(rd.overall.paragraphs.join(' '));
      rd.areas.forEach((a) => check(a.narrative));
    });
  });

  test('is personalised: different charts give different readings', () => {
    expect(readings[0].overall.headline).not.toBe(readings[1].overall.headline);
    expect(readings[0].areas.map((a) => a.score)).not.toEqual(readings[1].areas.map((a) => a.score));
    expect(readings[0].overall.paragraphs[0]).not.toBe(readings[1].overall.paragraphs[0]);
  });

  test('is deterministic and never produces NaN/undefined text', () => {
    const again = analyzeHoroscope({
      chart: computed[0].chart, shadbala: computed[0].shadbala, yogas: computed[0].yogas, dashaTimeline: computed[0].dashaTimeline,
      gender: 'male', marriageType: analyzeMarriageType(computed[0].chart), asOfJD: AS_OF_JD,
    });
    expect(again).toEqual(readings[0]);
    readings.forEach((rd) => {
      const json = JSON.stringify(rd);
      expect(json).not.toMatch(/NaN|undefined|\[object/);
      expect(rd.disclaimer).toMatch(/100% accurate/);
    });
  });

  test('basic grammar guards: correct a/an before vowels, no doubled punctuation', () => {
    readings.forEach((rd) => {
      const text = JSON.stringify(rd);
      expect(text).not.toMatch(/\ba [aeiou]/i);
      expect(text).not.toMatch(/…\./);
      expect(text).not.toMatch(/\.\./);
    });
  });
});

describe('Engine regression: Saturn shadbala', () => {
  test('all planets have finite Shadbala ratios (Saturn Dig Bala used a missing angle)', () => {
    computed.forEach((r) => {
      Object.values(r.shadbala.planets).forEach((p) => expect(Number.isFinite(p.ratio)).toBe(true));
    });
  });
});

describe('GET /api/horoscope/:profileId', () => {
  const profileDoc = () => ({
    _id: 'bbbbbbbbbbbbbbbbbbbbbbbb',
    birthInput: { gender: 'male' },
    d1: computed[0].chart,
    shadbala: computed[0].shadbala,
    yogas: computed[0].yogas,
    dashaTimeline: computed[0].dashaTimeline,
  });

  beforeEach(() => KundliProfile.findOne.mockReset());

  test('returns the reading and only queries the signed-in user\'s own profile (IDOR)', async () => {
    KundliProfile.findOne.mockResolvedValue(profileDoc());
    const res = await request(app).get('/api/horoscope/bbbbbbbbbbbbbbbbbbbbbbbb');
    expect(res.status).toBe(200);
    expect(res.body.reading.houses).toHaveLength(12);
    expect(res.body.reading.planets).toHaveLength(9);
    expect(KundliProfile.findOne).toHaveBeenCalledWith({ _id: 'bbbbbbbbbbbbbbbbbbbbbbbb', userId: 'aaaaaaaaaaaaaaaaaaaaaaaa' });
  });

  test('404 for someone else\'s or missing profile; 400 for a malformed id', async () => {
    KundliProfile.findOne.mockResolvedValue(null);
    expect((await request(app).get('/api/horoscope/cccccccccccccccccccccccc')).status).toBe(404);
    expect((await request(app).get('/api/horoscope/not-an-id')).status).toBe(400);
  });
});
