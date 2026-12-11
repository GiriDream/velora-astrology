/**
 * scripts/smoke.js — Deterministic end-to-end engine smoke test (no DB required)
 */
const { computeNatalKundli, computePanchangam, computeMatchmaking } = require('../src/astro');
const { createEphemeris } = require('../src/astro/ephemeris');

const ephemeris = createEphemeris();

const sampleA = {
  name: 'Arjun',
  gender: 'male',
  dateLocal: '1993-08-14',
  timeLocal: '09:42',
  placeName: 'Chennai, India',
  lat: 13.0827,
  lon: 80.2707,
  tzIdentifier: 'Asia/Kolkata',
};

const sampleB = {
  name: 'Meera',
  gender: 'female',
  dateLocal: '1995-03-22',
  timeLocal: '16:15',
  placeName: 'Bengaluru, India',
  lat: 12.9716,
  lon: 77.5946,
  tzIdentifier: 'Asia/Kolkata',
};

const kundliA = computeNatalKundli(sampleA, { ephemeris });
const kundliB = computeNatalKundli(sampleB, { ephemeris });
const panchangam = computePanchangam({
  dateLocal: '2026-12-01',
  lat: 13.0827,
  lon: 80.2707,
  tzIdentifier: 'Asia/Kolkata',
  ephemeris,
});
const match = computeMatchmaking(kundliA.chart, kundliB.chart);

console.log(JSON.stringify({
  driver: kundliA.ephemerisDriver,
  ayanamsa: kundliA.ayanamsaDegrees,
  lagna: kundliA.chart.lagna,
  rasi: kundliA.chart.rasi,
  nakshatra: kundliA.chart.nakshatra,
  yogaCount: kundliA.yogas.length,
  sampleYogas: kundliA.yogas.slice(0, 3).map((y) => ({
    name: y.name,
    strength: y.strength,
    nextWindow: y.nextWindow?.rangeLabel || y.activationWindows[0]?.rangeLabel || null,
  })),
  currentDasha: kundliA.predictions.currentDasha?.label,
  pastAuditEvents: kundliA.predictions.pastAudit.events.length,
  futureWindows: kundliA.predictions.futureTimeline.windows.length,
  panchangam: { tithi: panchangam.tithi.name, nakshatra: panchangam.nakshatra.name, rahuKalam: panchangam.muhurtas.rahuKalam?.range },
  matchmakingScore: `${match.totalScore}/${match.maxScore} (${match.verdict})`,
}, null, 2));
