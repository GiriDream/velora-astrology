/**
 * accuracy.test.js — guards the three most accuracy-critical sections:
 *   Life Audit, Yogas & Timing, Best Time Zones
 * and the maths underneath them (Ashtakavarga, exact ingress dates, yoga rules).
 */
const { computeNatalKundli } = require('../src/astro');
const { buildChart } = require('../src/astro/chart');
const { detectYogas } = require('../src/astro/yogas');
const { createEphemeris } = require('../src/astro/ephemeris');
const { computeAshtakavarga, EXPECTED_TOTALS } = require('../src/astro/ashtakavarga');
const { getTransitTimeline } = require('../src/astro/transitIntervals');
const { safeJdToISO } = require('../src/astro/time');

const pos = (longitude, speed = 1) => ({ longitude, latitude: 0, speed });
const synthetic = (asc, lons) => buildChart({
  ascendant: asc,
  mc: (asc + 270) % 360,
  positions: {
    Sun: pos(lons.Sun), Moon: pos(lons.Moon, 13), Mars: pos(lons.Mars), Mercury: pos(lons.Mercury),
    Jupiter: pos(lons.Jupiter, 0.1), Venus: pos(lons.Venus), Saturn: pos(lons.Saturn, 0.05),
    Rahu: pos(lons.Rahu, -0.05), Ketu: pos((lons.Rahu + 180) % 360, -0.05),
  },
});

describe('Ashtakavarga', () => {
  test('BAV totals match the classical values and SAV totals 337', () => {
    const chart = synthetic(5, {
      Sun: 10, Moon: 280, Mars: 295, Mercury: 25, Jupiter: 95, Venus: 350, Saturn: 200, Rahu: 45,
    });
    const av = computeAshtakavarga(chart);
    expect(av.totals).toEqual(EXPECTED_TOTALS);
    expect(av.savTotal).toBe(337);
    expect(av.sav).toHaveLength(12);
  });
});

describe('Exact transit ingress dates (compared with published Lahiri panchang dates)', () => {
  const ephemeris = createEphemeris({ driver: 'astronomy' });
  const tl = getTransitTimeline({ ephemeris, startJD: 2460676.5, endJD: 2461400.5 }); // Jan 2025 -> Dec 2026
  const firstWhere = (fn) => safeJdToISO(tl.find(fn).startJD).slice(0, 10);

  test('Saturn enters sidereal Pisces on 29/30 Mar 2025', () => {
    expect(['2025-03-29', '2025-03-30']).toContain(firstWhere((i) => i.signs.Saturn === 11));
  });
  test('Jupiter enters sidereal Gemini on 14 May 2025', () => {
    expect(firstWhere((i) => i.signs.Jupiter === 2)).toBe('2025-05-14');
  });
  test('Jupiter enters sidereal Cancer on 18 Oct 2025', () => {
    expect(['2025-10-18', '2025-10-19']).toContain(firstWhere((i) => i.signs.Jupiter === 3));
  });
  test('Rahu enters sidereal Aquarius on 18 May 2025', () => {
    expect(firstWhere((i) => i.signs.Rahu === 10)).toBe('2025-05-18');
  });
});

describe('Yoga rule corrections', () => {
  const base = { Sun: 200, Mercury: 210, Jupiter: 150, Venus: 250, Saturn: 310, Rahu: 100 };

  test('Kemadruma is NOT raised when a planet is conjunct the Moon', () => {
    const chart = synthetic(5, { ...base, Moon: 40, Mars: 45 }); // Mars shares Taurus with Moon
    expect(detectYogas(chart).map((y) => y.id)).not.toContain('KEMADRUMA');
  });

  test('Kemadruma IS raised for a lone Moon (no planet in 2nd/12th or conjunct)', () => {
    const chart = synthetic(5, { ...base, Moon: 40, Mars: 215 });
    expect(detectYogas(chart).map((y) => y.id)).toContain('KEMADRUMA');
  });

  test('Manglik classical sign exception works (Taurus Lagna, Mars in Sagittarius 8th)', () => {
    const chart = synthetic(35, { ...base, Moon: 40, Mars: 250, Jupiter: 150 });
    const manglik = detectYogas(chart).find((y) => y.id === 'MANGLIK_DOSHA');
    expect(manglik).toBeTruthy();
    expect(manglik.ruleMatched).toMatch(/classical exception/);
  });

  test('Shrapit Dosha is detected for Saturn + Rahu conjunction', () => {
    const chart = synthetic(5, { ...base, Moon: 40, Mars: 215, Saturn: 100, Rahu: 105 });
    expect(detectYogas(chart).map((y) => y.id)).toContain('SHRAPIT');
  });
});

describe('Yogas & Timing, Best Time Zones, Life Audit on a real chart', () => {
  const ephemeris = createEphemeris({ driver: 'astronomy' });
  const referenceJD = 2461012.5; // 2026-12-02
  const res = computeNatalKundli({
    name: 'Arjun', gender: 'male', dateLocal: '1993-08-14', timeLocal: '09:42',
    placeName: 'Chennai, India', lat: 13.0827, lon: 80.2707, tzIdentifier: 'Asia/Kolkata',
  }, { ephemeris, referenceJD });

  test('activation windows carry month-precise manifest windows inside their Bhukti', () => {
    let checked = 0;
    for (const y of res.yogas) {
      for (const w of y.activationWindows) {
        expect(w.dashaRangeLabel).toBeTruthy();
        expect(w.confidence).toBeGreaterThan(0.4);
        expect(w.confidence).toBeLessThanOrEqual(0.97);
        for (const m of w.manifestWindows) {
          expect(m.startJD).toBeGreaterThanOrEqual(w.startJD - 1);
          expect(m.endJD).toBeLessThanOrEqual(w.endJD + 1);
          expect(m.endJD).toBeGreaterThan(m.startJD);
          checked += 1;
        }
      }
    }
    expect(checked).toBeGreaterThan(20);
  });

  test('best upcoming window lies in the next ~15 years when one exists', () => {
    const withBest = res.yogas.filter((y) => y.bestUpcomingWindow && y.bestUpcomingWindow.endJD > referenceJD);
    expect(withBest.length).toBeGreaterThan(0);
    const near = withBest.filter((y) => y.bestUpcomingWindow.startJD < referenceJD + 16 * 365.25);
    expect(near.length).toBeGreaterThan(0);
  });

  test('zones are contiguous, cover the 10-year horizon and are not all one colour', () => {
    const t = res.predictions.futureTimeline;
    expect(t.windows.length).toBeGreaterThan(4);
    for (let i = 1; i < t.windows.length; i++) {
      expect(Math.abs(t.windows[i].startJD - t.windows[i - 1].endJD)).toBeLessThan(8);
    }
    const span = t.windows[t.windows.length - 1].endJD - t.windows[0].startJD;
    expect(span).toBeGreaterThan(9.5 * 365);
    const zones = new Set(t.windows.map((w) => w.zone));
    expect(zones.has('green')).toBe(true);
    expect(zones.has('red')).toBe(true);
    expect(t.monthly.length).toBeGreaterThanOrEqual(118);
    t.windows.forEach((w) => {
      expect(['green', 'yellow', 'red']).toContain(w.zone);
      expect(w.rangeLabel).toBeTruthy();
      expect(w.durationMonths).toBeGreaterThanOrEqual(1);
    });
  });

  test('life audit returns 3-5 dated events with narrow windows and structured basis', () => {
    const a = res.predictions.pastAudit;
    expect(a.eligible).toBe(true);
    expect(a.events.length).toBeGreaterThanOrEqual(3);
    expect(a.events.length).toBeLessThanOrEqual(5);
    const ids = new Set(a.events.map((e) => e.eventId));
    expect(ids.size).toBe(a.events.length);
    a.events.forEach((e) => {
      expect(e.endJD).toBeGreaterThan(e.startJD);
      expect(e.endJD - e.startJD).toBeLessThan(420); // never a whole multi-year Bhukti
      expect(e.endJD).toBeLessThanOrEqual(referenceJD + 1);
      expect(e.factors.length).toBeGreaterThanOrEqual(2);
      expect(e.confidence).toBeGreaterThanOrEqual(0.5);
      expect(['favorable', 'challenging']).toContain(e.polarity);
    });
  });
});
