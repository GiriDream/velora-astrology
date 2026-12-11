/**
 * astro/transit.js — Real-Time & Historical Gochara (Transit) Engine
 * ----------------------------------------------------------------------------
 * Evaluates slow-moving planets (Jupiter, Saturn, Rahu, Ketu) relative to
 * Janma Rasi (Natal Moon) and Lagnam, detects classical Saturn/Jupiter phases
 * (Sade Sati, Ashtama Sani, Ardhashtama Sani, Guru Bala), and supports the
 * K.N. Rao Double-Transit rule (Jupiter + Saturn simultaneous activation).
 */
const C = require('../constants/astro');
const { ordinal } = require('./text');
const { signOf, degInSign, houseOf, aspectsSign, norm360 } = require('./chart');
const { nowJD, safeJdToISO, monthYearLabel } = require('./time');
const { computeAshtakavarga, transitBinduFactor } = require('./ashtakavarga');

const round = (x, d = 3) => Math.round(x * 10 ** d) / 10 ** d;
const clamp = (x, min, max) => Math.max(min, Math.min(max, x));

const SLOW_PLANETS = ['Jupiter', 'Saturn', 'Rahu', 'Ketu'];

/**
 * Check whether Jupiter and Saturn both influence `targetSign`
 * (either by occupying it or casting Graha Drishti onto it).
 */
function checkDoubleTransit(jupiterSign, saturnSign, targetSign, settings = { nodeAspects: false }) {
  const jupHits = jupiterSign === targetSign || aspectsSign('Jupiter', jupiterSign, targetSign, settings);
  const satHits = saturnSign === targetSign || aspectsSign('Saturn', saturnSign, targetSign, settings);
  return {
    active: jupHits && satHits,
    jupiterHits: jupHits,
    saturnHits: satHits,
    jupiterMode: jupiterSign === targetSign ? 'transit' : (jupHits ? 'aspect' : null),
    saturnMode: saturnSign === targetSign ? 'transit' : (satHits ? 'aspect' : null),
  };
}

/**
 * Compute normalized Gochara score in [-1, 1] for a snapshot of slow planet signs
 * relative to Janma Rasi (Natal Moon sign).
 *
 * Classical house-from-Moon weights are blended 60/40 with Ashtakavarga bindu
 * strength of the transited sign (BAV of the planet + SAV of the sign) whenever
 * `av` (from computeAshtakavarga) is supplied. This is how classical texts judge
 * whether a "good" house placement will actually deliver.
 */
function scoreTransitSnapshot(signsByPlanet, moonSign, av = null) {
  const jupHouse = houseOf(signsByPlanet.Jupiter, moonSign);
  const satHouse = houseOf(signsByPlanet.Saturn, moonSign);
  const rahuHouse = houseOf(signsByPlanet.Rahu, moonSign);
  const ketuHouse = houseOf(signsByPlanet.Ketu, moonSign);

  let jW = C.JUPITER_TRANSIT_WEIGHTS[jupHouse] ?? 0;
  let sW = C.SATURN_TRANSIT_WEIGHTS[satHouse] ?? 0;
  const nW = ((C.NODE_TRANSIT_WEIGHTS[rahuHouse] ?? 0) + (C.NODE_TRANSIT_WEIGHTS[ketuHouse] ?? 0)) / 2;

  let bindus = null;
  if (av) {
    const jB = transitBinduFactor(av, 'Jupiter', signsByPlanet.Jupiter);
    const sB = transitBinduFactor(av, 'Saturn', signsByPlanet.Saturn);
    jW = 0.6 * jW + 0.4 * jB;
    sW = 0.6 * sW + 0.4 * sB;
    bindus = {
      Jupiter: { bav: av.bav.Jupiter[signsByPlanet.Jupiter], sav: av.sav[signsByPlanet.Jupiter] },
      Saturn: { bav: av.bav.Saturn[signsByPlanet.Saturn], sav: av.sav[signsByPlanet.Saturn] },
    };
  }

  // Weighted sum normalized into [-1, 1]
  const raw = 0.45 * jW + 0.40 * sW + 0.15 * (nW * 4);
  return {
    score: round(clamp(raw, -1, 1), 3),
    housesFromMoon: { Jupiter: jupHouse, Saturn: satHouse, Rahu: rahuHouse, Ketu: ketuHouse },
    weights: { jupiter: round(jW, 3), saturn: round(sW, 3), nodes: round(nW, 3) },
    bindus,
  };
}

/**
 * Sample slow-moving transit signs across [startJD, endJD] at `stepDays` intervals.
 * Cached in-memory per invocation to make multi-decade scans fast.
 */
function sampleTransits({ ephemeris, startJD, endJD, stepDays = 45 }) {
  const samples = [];
  for (let jd = startJD; jd <= endJD; jd += stepDays) {
    const pos = ephemeris.positions(jd);
    samples.push({
      jd,
      signs: {
        Jupiter: signOf(pos.Jupiter.longitude),
        Saturn: signOf(pos.Saturn.longitude),
        Rahu: signOf(pos.Rahu.longitude),
        Ketu: signOf(pos.Ketu.longitude),
      },
      retrograde: {
        Jupiter: pos.Jupiter.speed < 0,
        Saturn: pos.Saturn.speed < 0,
      },
    });
  }
  return samples;
}

/**
 * Analyze Gochara (live or target-date planetary transits) against a natal chart.
 *
 * @param {{natalChart:object, ephemeris:object, targetJD?:number}} p
 */
function analyzeGochara({ natalChart, ephemeris, targetJD = nowJD() }) {
  const pos = ephemeris.positions(targetJD);
  const moonSign = natalChart.rasi.sign;
  const lagnaSign = natalChart.lagna.sign;

  const planets = {};
  const signsByPlanet = {};
  for (const name of SLOW_PLANETS) {
    const p = pos[name];
    const lon = norm360(p.longitude);
    const sign = signOf(lon);
    signsByPlanet[name] = sign;
    planets[name] = {
      name,
      longitude: round(lon, 4),
      sign,
      signName: C.SIGNS[sign],
      degreeInSign: round(degInSign(lon), 2),
      retrograde: name === 'Rahu' || name === 'Ketu' ? true : p.speed < 0,
      houseFromMoon: houseOf(sign, moonSign),
      houseFromLagna: houseOf(sign, lagnaSign),
    };
  }

  const satFromMoon = planets.Saturn.houseFromMoon;
  const jupFromMoon = planets.Jupiter.houseFromMoon;

  // Special classical transit phases
  const sadeSatiActive = [12, 1, 2].includes(satFromMoon);
  const sadeSatiPhase = satFromMoon === 12
    ? 'Rising (1st Phase — 12th from Moon)'
    : satFromMoon === 1
      ? 'Peak (2nd Phase — Over Natal Moon)'
      : satFromMoon === 2
        ? 'Setting (3rd Phase — 2nd from Moon)'
        : null;

  const ashtamaSani = satFromMoon === 8;
  const ardhashtamaSani = satFromMoon === 4;
  const guruBala = [2, 5, 7, 9, 11].includes(jupFromMoon);

  const specialPhases = [];
  if (sadeSatiActive) {
    specialPhases.push({
      id: 'SADE_SATI',
      name: 'Sade Sati (7.5 Years Saturn)',
      severity: satFromMoon === 1 ? 'high' : 'moderate',
      phase: sadeSatiPhase,
      description: `Saturn is transiting the ${ordinal(satFromMoon)} house from Janma Rasi (${C.SIGNS[moonSign]}). Demands discipline, restructuring, and patience.`,
    });
  }
  if (ashtamaSani) {
    specialPhases.push({
      id: 'ASHTAMA_SANI',
      name: 'Ashtama Sani (8th House Saturn)',
      severity: 'high',
      phase: '8th from Moon',
      description: 'Saturn in the 8th from Natal Moon triggers sudden transitions, deeper karmic testing, and calls for steady health & financial caution.',
    });
  }
  if (ardhashtamaSani) {
    specialPhases.push({
      id: 'ARDHASHTAMA_SANI',
      name: 'Ardhashtama Sani (4th House Saturn)',
      severity: 'moderate',
      phase: '4th from Moon',
      description: 'Saturn in the 4th from Natal Moon shifts domestic stability, property, and emotional comfort; steady effort brings durable foundations.',
    });
  }
  if (guruBala) {
    specialPhases.push({
      id: 'GURU_BALA',
      name: 'Guru Bala (Favorable Jupiter Transit)',
      severity: 'positive',
      phase: `${ordinal(jupFromMoon)} from Moon`,
      description: `Jupiter in the ${ordinal(jupFromMoon)} house from Janma Rasi bestows protection, expansion, auspicious milestones, and mentorship.`,
    });
  }

  // Double transit on key life houses (1, 5, 7, 9, 10, 11)
  const doubleTransitHouses = [];
  for (const h of [1, 5, 7, 9, 10, 11]) {
    const houseObj = natalChart.houses[h - 1];
    const dt = checkDoubleTransit(signsByPlanet.Jupiter, signsByPlanet.Saturn, houseObj.sign);
    if (dt.active) {
      doubleTransitHouses.push({ house: h, signName: houseObj.signName, ...dt });
    }
  }

  const av = computeAshtakavarga(natalChart);
  const scored = scoreTransitSnapshot(signsByPlanet, moonSign, av);

  return {
    targetJD: round(targetJD, 6),
    targetDateISO: safeJdToISO(targetJD),
    monthLabel: monthYearLabel(targetJD),
    planets,
    specialPhases,
    flags: {
      sadeSati: sadeSatiActive,
      sadeSatiPhase,
      ashtamaSani,
      ardhashtamaSani,
      guruBala,
    },
    doubleTransitHouses,
    compositeScore: scored.score,
    weights: scored.weights,
    ashtakavarga: scored.bindus,
  };
}

module.exports = {
  SLOW_PLANETS,
  analyzeGochara,
  checkDoubleTransit,
  scoreTransitSnapshot,
  sampleTransits,
};
