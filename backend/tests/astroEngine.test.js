const {
  computeNatalKundli,
  computePanchangam,
  computeMatchmaking,
} = require('../src/astro');
const { buildChart } = require('../src/astro/chart');
const { detectYogas } = require('../src/astro/yogas');
const { createEphemeris } = require('../src/astro/ephemeris');
const { checkDoubleTransit } = require('../src/astro/transit');

describe('astro engine — End-to-End Deterministic Calculations', () => {
  const ephemeris = createEphemeris({ driver: 'astronomy' });

  test('computes complete D1, D9, D10, Shadbala, Yogas+Activation, 100yr Dasha, and Predictions', () => {
    const res = computeNatalKundli({
      name: 'Test Native',
      gender: 'male',
      dateLocal: '1991-07-15',
      timeLocal: '14:37',
      placeName: 'Mumbai, India',
      lat: 19.076,
      lon: 72.8777,
      tzIdentifier: 'Asia/Kolkata',
    }, { ephemeris });

    expect(res.ayanamsaDegrees).toBeGreaterThan(23);
    expect(res.ayanamsaDegrees).toBeLessThan(25);
    expect(Object.keys(res.chart.planets)).toHaveLength(9);
    expect(res.chart.divisional.D9.divisor).toBe(9);
    expect(res.chart.divisional.D10.divisor).toBe(10);
    expect(Object.keys(res.shadbala.planets)).toHaveLength(7);

    // Vimshottari balance + 100-year span
    expect(res.dashaTimeline.mahadashas.length).toBeGreaterThanOrEqual(8);
    expect(res.dashaTimeline.balanceAtBirth.remainingYears).toBeGreaterThan(0);

    // Predictions bundle
    expect(res.predictions.currentDasha.label).toBeTruthy();
    expect(res.predictions.currentGochara.planets.Saturn.houseFromMoon).toBeGreaterThanOrEqual(1);
    expect(res.predictions.futureTimeline.windows.length).toBeGreaterThan(0);
    expect(res.predictions.pastAudit.eligible).toBe(true);
    expect(res.predictions.pastAudit.events.length).toBeGreaterThanOrEqual(3);
    expect(res.predictions.pastAudit.events.length).toBeLessThanOrEqual(5);
    expect(res.predictions.lifePillars.marriage.seventhHouse.sign).toBeTruthy();
    expect(res.predictions.lifePillars.career.tenthHouse.sign).toBeTruthy();
  });

  test('detects classical Yogas deterministically on a synthetic Aries-Lagna chart', () => {
    // Aries Lagna (0°), Jupiter exalted in Cancer (95° = H4 -> Hamsa + Gajakesari with Moon in Capricorn 280°),
    // Mars in Capricorn (295° = H10 -> Ruchaka), Sun (10°) + Mercury (20°) in Aries (Budhaditya),
    // Saturn in Libra (200° = H7 -> Sasa)
    const chart = buildChart({
      ascendant: 5,
      mc: 275,
      positions: {
        Sun: { longitude: 10, latitude: 0, speed: 1 },
        Moon: { longitude: 280, latitude: 0, speed: 13 },
        Mars: { longitude: 295, latitude: 0, speed: 0.5 },
        Mercury: { longitude: 25, latitude: 0, speed: 1.2 },
        Jupiter: { longitude: 95, latitude: 0, speed: 0.1 },
        Venus: { longitude: 350, latitude: 0, speed: 1.1 }, // Exalted in Pisces (H12)
        Saturn: { longitude: 200, latitude: 0, speed: 0.05 },
        Rahu: { longitude: 45, latitude: 0, speed: -0.05 },
        Ketu: { longitude: 225, latitude: 0, speed: -0.05 },
      },
    });

    const yogas = detectYogas(chart);
    const ids = yogas.map((y) => y.id);
    expect(ids).toContain('MP_JUPITER'); // Hamsa
    expect(ids).toContain('MP_MARS');    // Ruchaka
    expect(ids).toContain('MP_SATURN');  // Sasa
    expect(ids).toContain('GAJAKESARI');
    expect(ids).toContain('BUDHADITYA');
  });

  test('checkDoubleTransit identifies simultaneous Jupiter + Saturn aspects/transits', () => {
    // Jupiter in Aries (0) aspects Leo (4, 5th), Libra (6, 7th), Sagittarius (8, 9th)
    // Saturn in Aquarius (10) aspects Aries (0, 3rd), Leo (4, 7th), Scorpio (7, 10th)
    const hitLeo = checkDoubleTransit(0, 10, 4);
    expect(hitLeo.active).toBe(true);
    expect(hitLeo.jupiterMode).toBe('aspect');
    expect(hitLeo.saturnMode).toBe('aspect');

    const missCancer = checkDoubleTransit(0, 10, 3);
    expect(missCancer.active).toBe(false);
  });

  test('computes Daily Panchangam with Rahu Kalam and Tithi', () => {
    const p = computePanchangam({
      dateLocal: '2026-12-01',
      lat: 13.0827,
      lon: 80.2707,
      tzIdentifier: 'Asia/Kolkata',
      ephemeris,
    });
    expect(p.vara.weekday).toBe('Tuesday');
    expect(p.tithi.name).toBeTruthy();
    expect(p.nakshatra.name).toBeTruthy();
    expect(p.muhurtas.rahuKalam.range).toMatch(/^\d{2}:\d{2} – \d{2}:\d{2}$/);
  });

  test('computes 36-point Ashtakoota Matchmaking cleanly', () => {
    const a = computeNatalKundli({
      name: 'Partner A',
      gender: 'male',
      dateLocal: '1992-05-10',
      timeLocal: '08:15',
      placeName: 'Delhi',
      lat: 28.6139,
      lon: 77.209,
      tzIdentifier: 'Asia/Kolkata',
    }, { ephemeris });
    const b = computeNatalKundli({
      name: 'Partner B',
      gender: 'female',
      dateLocal: '1994-11-18',
      timeLocal: '19:30',
      placeName: 'Pune',
      lat: 18.5204,
      lon: 73.8567,
      tzIdentifier: 'Asia/Kolkata',
    }, { ephemeris });

    const match = computeMatchmaking(a.chart, b.chart);
    expect(match.totalScore).toBeGreaterThanOrEqual(0);
    expect(match.totalScore).toBeLessThanOrEqual(36);
    expect(match.kootas).toHaveLength(8);
  });
});
