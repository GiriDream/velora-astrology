/**
 * features.test.js: Tamil reading, remedies, daily/monthly forecast and the PDF report.
 */
const request = require('supertest');

jest.mock('../src/middleware/auth', () => ({
  requireAuth: (req, _res, next) => { req.user = { id: 'aaaaaaaaaaaaaaaaaaaaaaaa', verified: true }; next(); },
}));
jest.mock('../src/models/KundliProfile', () => ({ findOne: jest.fn() }));

const KundliProfile = require('../src/models/KundliProfile');
const app = require('../src/app');
const { computeNatalKundli } = require('../src/astro');
const { analyzeHoroscope } = require('../src/astro/horoscopeReading');
const { analyzeMarriageType } = require('../src/astro/marriageType');
const { buildRemedies } = require('../src/astro/remedies');
const { buildForecast, scoreDay } = require('../src/astro/forecast');
const { createEphemeris } = require('../src/astro/ephemeris');
const { renderReport } = require('../src/report/pdfReport');
const DE = require('../src/astro/horoscopeData');
const DT = require('../src/astro/horoscopeDataTa');

const INPUTS = [
  { name: 'A', gender: 'male', dateLocal: '1993-08-14', timeLocal: '09:42', lat: 13.0827, lon: 80.2707 },
  { name: 'B', gender: 'female', dateLocal: '1995-03-22', timeLocal: '16:15', lat: 12.9716, lon: 77.5946 },
  { name: 'C', gender: 'female', dateLocal: '1988-11-02', timeLocal: '06:10', lat: 11.0168, lon: 76.9558 },
  { name: 'D', gender: 'male', dateLocal: '1980-06-15', timeLocal: '13:30', lat: 19.076, lon: 72.8777 },
];
const AS_OF_JD = 2461385;
const LATIN = /[A-Za-z]/;

let computed;
let ephemeris;
beforeAll(() => {
  ephemeris = createEphemeris({});
  computed = INPUTS.map((i) => computeNatalKundli({ ...i, placeName: 'Salem, India', tzIdentifier: 'Asia/Kolkata' }));
}, 120000);

const readingFor = (idx, lang) => analyzeHoroscope({
  chart: computed[idx].chart, shadbala: computed[idx].shadbala, yogas: computed[idx].yogas,
  dashaTimeline: computed[idx].dashaTimeline, gender: INPUTS[idx].gender,
  marriageType: analyzeMarriageType(computed[idx].chart), asOfJD: AS_OF_JD, lang,
});

/** Collects every display string of a reading (ids/keys that must stay English are skipped). */
function readingTexts(r) {
  const t = [
    r.overall.headline, ...r.overall.paragraphs, ...r.overall.strengths, ...r.overall.challenges, ...r.overall.opportunities,
    r.disclaimer, r.summary.lagna, r.summary.moonSign, r.summary.moonNakshatra, r.summary.sunSign, r.summary.currentPeriod, r.summary.lagnaLordLabel,
  ];
  r.areas.forEach((a) => t.push(a.title, a.labelText, a.narrative, a.advice, a.timing, ...a.positives, ...a.challenges));
  r.houses.forEach((h) => t.push(h.name, h.short, h.significance, h.sign, h.lordLabel, h.lordCondition, h.strengthText, h.reading, ...h.occupantLabels));
  r.planets.forEach((p) => t.push(p.planetLabel, p.sign, p.navamsaSign, p.padaAim, p.nakshatra.name, p.nakshatra.deity, p.nakshatra.gift,
    p.nakshatra.shadow, p.nakshatra.lordLabel, p.strengthText, p.reading));
  r.interactions.forEach((i) => t.push(i.text));
  return t.filter((x) => typeof x === 'string');
}

describe('Tamil language pack', () => {
  test('Tamil data tables have the same shape as the English ones', () => {
    ['Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn', 'Rahu', 'Ketu'].forEach((p) => {
      expect(DT.PLANET_IN_HOUSE[p]).toHaveLength(DE.PLANET_IN_HOUSE[p].length);
      DT.PLANET_IN_HOUSE[p].slice(1).forEach((s) => expect(s.length).toBeGreaterThan(20));
    });
    expect(DT.HOUSES).toHaveLength(DE.HOUSES.length);
    expect(DT.NAKSHATRA_PROFILES).toHaveLength(27);
    expect(DT.NAK_NAMES).toHaveLength(27);
    expect(DT.SIGN_TRAITS).toHaveLength(12);
    expect(Object.keys(DT.LIFE_AREAS).sort()).toEqual(DE.LIFE_AREAS.map((a) => a.id).sort());
  });

  test('a Tamil reading contains no untranslated English words', () => {
    INPUTS.forEach((_, idx) => {
      const texts = readingTexts(readingFor(idx, 'ta'));
      const bad = texts.filter((s) => LATIN.test(s));
      expect(bad).toEqual([]);
    });
  });

  test('Tamil and English readings carry the same analysis (scores/structure), only the language differs', () => {
    const en = readingFor(0, 'en');
    const ta = readingFor(0, 'ta');
    expect(ta.lang).toBe('ta');
    expect(ta.areas.map((a) => a.score)).toEqual(en.areas.map((a) => a.score));
    expect(ta.houses.map((h) => h.score)).toEqual(en.houses.map((h) => h.score));
    expect(ta.planets.map((p) => p.nakshatra.pada)).toEqual(en.planets.map((p) => p.nakshatra.pada));
    expect(ta.overall.paragraphs).toHaveLength(en.overall.paragraphs.length);
    expect(ta.overall.paragraphs[0]).toMatch(/[\u0B80-\u0BFF]/);
    expect(ta.overall.paragraphs[0]).not.toBe(en.overall.paragraphs[0]);
  });

  test('no repeated sentences inside a Tamil reading or area narrative', () => {
    const split = (t) => t.split(/(?<=[.!?])\s+/).map((s) => s.trim()).filter((s) => s.length > 25);
    const rd = readingFor(1, 'ta');
    const all = split(rd.overall.paragraphs.join(' '));
    expect(new Set(all).size).toBe(all.length);
    rd.areas.forEach((a) => { const p = split(a.narrative); expect(new Set(p).size).toBe(p.length); });
  });
});

describe('Remedies', () => {
  const build = (idx, lang) => buildRemedies({
    chart: computed[idx].chart, shadbala: computed[idx].shadbala, yogas: computed[idx].yogas,
    dashaTimeline: computed[idx].dashaTimeline, asOfJD: AS_OF_JD, lang,
  });

  test('picks weak/afflicted planets and the running dasha lord with clear reasons', () => {
    const r = build(0, 'en');
    expect(r.items.length).toBeGreaterThan(0);
    expect(r.items.length).toBeLessThanOrEqual(5);
    const dasha = computed[0].dashaTimeline.mahadashas.find((m) => AS_OF_JD >= m.startJD && AS_OF_JD < m.endJD).lord;
    expect(r.items.map((i) => i.planet)).toContain(dasha);
    r.items.forEach((i) => {
      expect(i.reasons.length).toBeGreaterThan(0);
      ['deity', 'day', 'mantra', 'charity', 'lifestyle', 'colour', 'temple', 'fasting'].forEach((k) => expect(String(i[k]).length).toBeGreaterThan(2));
      expect(['high', 'medium', 'supportive']).toContain(i.priority);
    });
  });

  test('is safe: no gemstones for Saturn/nodes, no guarantees or medical claims, strong cautions present', () => {
    INPUTS.forEach((_, idx) => {
      const r = build(idx, 'en');
      r.items.filter((i) => ['Saturn', 'Rahu', 'Ketu'].includes(i.planet)).forEach((i) => expect(i.gemstone).toBeNull());
      const text = JSON.stringify(r);
      expect(text).not.toMatch(/\bcures?\b|\bwill definitely\b|\bguaranteed? (result|success)/i);
      expect(r.cautions.join(' ')).toMatch(/gemstone/i);
      expect(r.cautions.join(' ')).toMatch(/guarantee/i);
    });
  });

  test('Tamil remedies are fully translated', () => {
    INPUTS.forEach((_, idx) => {
      const r = build(idx, 'ta');
      const texts = [r.summary, r.disclaimer, ...r.general, ...r.cautions];
      r.items.forEach((i) => texts.push(i.planetLabel, i.priorityText, ...i.reasons, i.deity, i.day, i.mantra, i.japa, i.fasting, i.charity, i.lifestyle, i.colour, i.temple, i.gemstone || ''));
      expect(texts.filter((s) => LATIN.test(s))).toEqual([]);
    });
  });
});

describe('Forecast (Chandra Bala, Tara Bala, weekday, transits, dasha)', () => {
  const base = (idx = 0) => ({
    chart: computed[idx].chart, shadbala: computed[idx].shadbala, dashaTimeline: computed[idx].dashaTimeline,
    ephemeris, tz: 'Asia/Kolkata', lat: INPUTS[idx].lat, lon: INPUTS[idx].lon,
  });

  test('Chandra Bala and Tara Bala are computed from the birth Moon (unit test with a stub ephemeris)', () => {
    const chart = { rasi: { sign: 3 }, lagna: { sign: 0 }, planets: { Moon: { nakshatra: { index: 7 } } } };
    const T = { weekday: () => 'x', rating: {}, sign: () => 's', taraName: Array(10).fill('t'), taraMeaning: Array(10).fill('m') };
    const at = (lon) => scoreDay({ chart, shadbala: null, ephemeris: { longitudes: () => ({ Moon: lon }) }, dateLocal: '2026-12-08', tz: 'Asia/Kolkata', gochScore: 0, T });
    // transit Moon in sign 10 (Capricorn) = 8th from natal Cancer -> Chandrashtama
    expect(at(10 * 30 + 5).chandraHouse).toBe(8);
    expect(at(10 * 30 + 5).chandrashtama).toBe(true);
    // same nakshatra as birth (Pushya = index 7: 93.33-106.67 deg) -> count 1 = Janma tara; next nakshatra -> Sampat
    expect(at(95).taraIdx).toBe(1);
    expect(at(95 + 360 / 27).taraIdx).toBe(2);
    // transit Moon in own sign = 1st house, supportive
    expect(at(3 * 30 + 10).chandraHouse).toBe(1);
    expect(at(3 * 30 + 10).chandraGood).toBe(true);
  });

  test('day forecast: structure, valid score range and deterministic', () => {
    const a = buildForecast({ ...base(), dateLocal: '2026-12-08', range: 'day' });
    const b = buildForecast({ ...base(), dateLocal: '2026-12-08', range: 'day' });
    expect(a).toEqual(b);
    expect(a.score).toBeGreaterThanOrEqual(1);
    expect(a.score).toBeLessThanOrEqual(5);
    expect(['excellent', 'good', 'average', 'careful', 'difficult']).toContain(a.rating);
    expect(a.dos.length).toBeGreaterThan(0);
    expect(a.avoids.length).toBeGreaterThan(0);
    expect(a.gochara.length).toBeGreaterThanOrEqual(2);
    expect(a.panchangam).toBeTruthy();
    expect(JSON.stringify(a)).not.toMatch(/NaN|undefined/);
  });

  test('month forecast: one entry per day, varied ratings, summary lists real dates', () => {
    const m = buildForecast({ ...base(), dateLocal: '2026-12-08', range: 'month' });
    expect(m.days).toHaveLength(31);
    expect(m.days[0].date).toBe('2026-12-01');
    expect(m.days[30].date).toBe('2026-12-31');
    expect(new Set(m.days.map((d) => d.rating)).size).toBeGreaterThanOrEqual(3);
    m.days.forEach((d) => { expect(d.score).toBeGreaterThanOrEqual(1); expect(d.score).toBeLessThanOrEqual(5); });
    expect(m.summary).toMatch(/Dec/);
    // Chandrashtama appears about once every 2.25 days a month? No: roughly 2-3 times per month.
    const chandra = m.days.filter((d) => d.chandrashtama).length;
    expect(chandra).toBeGreaterThanOrEqual(2);
    expect(chandra).toBeLessThanOrEqual(4);
  });

  test('is personalised: two different charts do not get the same month', () => {
    const a = buildForecast({ ...base(0), dateLocal: '2026-12-08', range: 'month' });
    const b = buildForecast({ ...base(2), dateLocal: '2026-12-08', range: 'month' });
    expect(a.days.map((d) => d.score)).not.toEqual(b.days.map((d) => d.score));
  });

  test('Tamil forecast is fully translated', () => {
    const d = buildForecast({ ...base(), dateLocal: '2026-12-08', range: 'day', lang: 'ta' });
    const m = buildForecast({ ...base(), dateLocal: '2026-12-08', range: 'month', lang: 'ta' });
    const texts = [d.headline, d.ratingText, d.summary, ...d.dos, ...d.avoids, ...d.gochara, d.dasha, d.colour, d.disclaimer,
      d.panchangam.tithi, d.panchangam.nakshatra, m.headline, m.summary, m.advice, ...m.gochara, m.dasha, m.monthLabel, ...m.days.map((x) => x.ratingText)];
    expect(texts.filter((s) => s && LATIN.test(s))).toEqual([]);
  });

  test('invalid time zone or date is rejected, not a crash', () => {
    expect(() => buildForecast({ ...base(), dateLocal: 'nope', range: 'day' })).toThrow();
  });
});

describe('PDF report', () => {
  const pagesOf = (buf) => (buf.toString('latin1').match(/\/Type\s*\/Page\b(?!s)/g) || []).length;

  async function make(lang) {
    const reading = readingFor(0, lang);
    const remedies = buildRemedies({ chart: computed[0].chart, shadbala: computed[0].shadbala, yogas: computed[0].yogas, dashaTimeline: computed[0].dashaTimeline, asOfJD: AS_OF_JD, lang });
    const forecast = buildForecast({
      chart: computed[0].chart, shadbala: computed[0].shadbala, dashaTimeline: computed[0].dashaTimeline, ephemeris,
      dateLocal: '2026-12-08', range: 'month', tz: 'Asia/Kolkata', lat: 13.0827, lon: 80.2707, lang,
    });
    return renderReport({ lang, birth: { name: 'Test', dateLocal: '1993-08-14', timeLocal: '09:42', placeName: 'Salem, India' }, reading, remedies, forecast });
  }

  test('English and Tamil reports are valid, sensibly sized PDFs (regression: Tamil text must wrap normally)', async () => {
    const en = await make('en');
    const ta = await make('ta');
    [en, ta].forEach((buf) => {
      expect(buf.subarray(0, 5).toString()).toBe('%PDF-');
      expect(buf.length).toBeGreaterThan(20000);
    });
    expect(pagesOf(en)).toBeGreaterThanOrEqual(8);
    expect(pagesOf(en)).toBeLessThanOrEqual(30);
    expect(pagesOf(ta)).toBeGreaterThanOrEqual(8);
    expect(pagesOf(ta)).toBeLessThanOrEqual(35); // a broken wrap once produced 160 pages
    expect(ta.toString('latin1')).toContain('NotoSansTamil');
  }, 60000);
});

describe('API routes', () => {
  const doc = () => ({
    _id: 'bbbbbbbbbbbbbbbbbbbbbbbb',
    birthInput: { name: 'Test', gender: 'male', dateLocal: '1993-08-14', timeLocal: '09:42', placeName: 'Salem, India', lat: 13.0827, lon: 80.2707, tzIdentifier: 'Asia/Kolkata' },
    d1: computed[0].chart, shadbala: computed[0].shadbala, yogas: computed[0].yogas, dashaTimeline: computed[0].dashaTimeline,
  });
  const ID = 'bbbbbbbbbbbbbbbbbbbbbbbb';
  beforeEach(() => { KundliProfile.findOne.mockReset(); KundliProfile.findOne.mockResolvedValue(doc()); });

  test('GET /api/horoscope?lang=ta returns the Tamil reading with remedies', async () => {
    const res = await request(app).get(`/api/horoscope/${ID}?lang=ta`);
    expect(res.status).toBe(200);
    expect(res.body.reading.lang).toBe('ta');
    expect(res.body.remedies.lang).toBe('ta');
    expect(res.body.reading.overall.paragraphs[0]).toMatch(/[\u0B80-\u0BFF]/);
    expect(KundliProfile.findOne).toHaveBeenCalledWith({ _id: ID, userId: 'aaaaaaaaaaaaaaaaaaaaaaaa' });
  });

  test('GET /api/forecast: day, month, validation and ownership', async () => {
    const day = await request(app).get(`/api/forecast/${ID}?range=day&date=2026-12-08`);
    expect(day.status).toBe(200);
    expect(day.body.forecast.range).toBe('day');
    const month = await request(app).get(`/api/forecast/${ID}?range=month&date=2026-12-08&lang=ta`);
    expect(month.status).toBe(200);
    expect(month.body.forecast.days).toHaveLength(31);
    expect((await request(app).get(`/api/forecast/${ID}?date=2026-02-31`)).status).toBe(400);
    expect((await request(app).get(`/api/forecast/${ID}?range=year`)).status).toBe(400);
    expect((await request(app).get(`/api/forecast/${ID}?lang=fr`)).status).toBe(400);
    expect((await request(app).get('/api/forecast/not-an-id')).status).toBe(400);
    KundliProfile.findOne.mockResolvedValue(null);
    expect((await request(app).get(`/api/forecast/${ID}`)).status).toBe(404);
  });

  test('GET /api/report returns a PDF attachment for the owner only', async () => {
    const res = await request(app).get(`/api/report/${ID}?lang=en`).buffer(true).parse((r, cb) => {
      const chunks = [];
      r.on('data', (c) => chunks.push(c));
      r.on('end', () => cb(null, Buffer.concat(chunks)));
    });
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/application\/pdf/);
    expect(res.headers['content-disposition']).toMatch(/attachment; filename="velora-horoscope-en\.pdf"/);
    expect(res.headers['cache-control']).toMatch(/no-store/);
    expect(res.body.subarray(0, 5).toString()).toBe('%PDF-');
    expect(KundliProfile.findOne).toHaveBeenCalledWith({ _id: ID, userId: 'aaaaaaaaaaaaaaaaaaaaaaaa' });
    KundliProfile.findOne.mockResolvedValue(null);
    expect((await request(app).get(`/api/report/${ID}`)).status).toBe(404);
  }, 60000);
});
