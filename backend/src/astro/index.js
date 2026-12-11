/**
 * astro/index.js — Unified Vedic Astrology Engine Orchestrator
 * ----------------------------------------------------------------------------
 * Exposes high-level deterministic pipelines:
 *   - computeNatalKundli(birthInput, options)  -> D1, D9, D10, Shadbala, Yogas+Activation, 100yr Dasha
 *   - computePredictionBundle(profile, options) -> Current Dasha, Gochara, 10yr Zones, Past Audit, Life Pillars
 *   - computePanchangam(...)
 *   - computeMatchmakingForProfiles(...)
 */
const C = require('../constants/astro');
const { resolveBirthInstant, nowJD, addYearsToJD } = require('./time');
const { createEphemeris } = require('./ephemeris');
const { buildChart } = require('./chart');
const { computeVimshottari } = require('./dasha');
const { computeShadbala, horaLordAt, weekdayOf, WEEKDAY_LORDS } = require('./shadbala');
const { sunTimesForLocalDate } = require('./sun');
const { detectYogas, attachActivationWindows } = require('./yogas');
const { analyzeGochara, sampleTransits } = require('./transit');
const { getTransitTimeline } = require('./transitIntervals');
const { analyzeCurrentDasha, computeFutureTimeline, computePastAudit } = require('./timeline');
const { analyzeLifePillars } = require('./lifePillars');
const { computePanchangam } = require('./panchangam');
const { computeMatchmaking } = require('./matchmaking');

function stripHelpers(chart) {
  const { helpers, ...serializable } = chart;
  return serializable;
}

/**
 * Compute complete natal Kundli profile from local birth wall-clock details.
 */
function computeNatalKundli(birthInput, options = {}) {
  const {
    dateLocal, timeLocal, tzIdentifier, lat, lon, gender = 'other',
  } = birthInput;

  const ephemeris = options.ephemeris || createEphemeris(options.ephemerisOptions);
  const resolved = resolveBirthInstant({ dateLocal, timeLocal, tzIdentifier });
  const jdUT = resolved.jdUT;

  const positions = ephemeris.positions(jdUT);
  const angles = ephemeris.angles(jdUT, lat, lon);
  const ayanamsaDeg = Math.round(ephemeris.ayanamsa(jdUT) * 10000) / 10000;

  const chart = buildChart({
    positions,
    ascendant: angles.ascendant,
    mc: angles.mc,
    settings: options.chartSettings,
  });

  // Sun times for Kala Bala's Hora/Vara lords
  const sunTimes = sunTimesForLocalDate({ dateLocal, lat, lon });
  const wd = weekdayOf(jdUT);
  const sunriseJD = sunTimes.sunriseJD || (Math.floor(jdUT - 0.5) + 0.25);
  const shadbalaCtx = {
    jdUT,
    varaLord: WEEKDAY_LORDS[wd],
    horaLord: horaLordAt(jdUT, sunriseJD, wd),
    masaLord: C.SIGN_LORDS[chart.planets.Sun.sign],
    abdaLord: WEEKDAY_LORDS[wd],
  };
  const shadbala = computeShadbala(chart, shadbalaCtx);

  const dashaTimeline = computeVimshottari({
    moonLongitude: chart.planets.Moon.longitude,
    birthJD: jdUT,
    yearDays: options.dashaYearDays || C.DEFAULT_DASHA_YEAR_DAYS,
    horizonYears: 100,
    includePratyantar: true,
  });

  // Sample transits across 100-year lifespan for Yoga activation timing & Past Audit
  const referenceJD = options.referenceJD ?? nowJD();
  const minSampleJD = jdUT;
  const maxSampleJD = Math.max(addYearsToJD(jdUT, 95), addYearsToJD(referenceJD, 11));
  const transitSamples = sampleTransits({
    ephemeris,
    startJD: minSampleJD,
    endJD: maxSampleJD,
    stepDays: 60,
  });

  // Exact Jupiter/Saturn/Node ingress dates for the whole lifespan (cached per process)
  const transitTimeline = getTransitTimeline({
    ephemeris,
    startJD: jdUT,
    endJD: Math.max(addYearsToJD(jdUT, 100), addYearsToJD(referenceJD, 11)),
  });

  const rawYogas = detectYogas(chart, shadbala);
  const yogas = attachActivationWindows({
    yogas: rawYogas,
    chart,
    dashaTimeline,
    ephemeris,
    transitTimeline,
    referenceJD,
  });

  const predictions = computePredictionBundle({
    birthJD: jdUT,
    gender,
    chart,
    shadbala,
    yogas,
    dashaTimeline,
  }, { ephemeris, referenceJD, transitSamples, transitTimeline, horizonYears: options.horizonYears || 10 });

  return {
    engineVersion: C.ENGINE_VERSION,
    ephemerisDriver: ephemeris.driver,
    ayanamsaSystem: 'Lahiri (Chitrapaksha)',
    ayanamsaDegrees: ayanamsaDeg,
    resolvedInstant: resolved,
    chart: stripHelpers(chart),
    shadbala,
    yogas,
    dashaTimeline,
    predictions,
  };
}

/**
 * Compute real-time & 10-year predictions from a stored or fresh natal Kundli.
 */
function computePredictionBundle(
  { birthJD, gender = 'other', chart, shadbala, yogas, dashaTimeline },
  options = {}
) {
  const ephemeris = options.ephemeris || createEphemeris(options.ephemerisOptions);
  const referenceJD = options.referenceJD ?? nowJD();
  const horizonYears = options.horizonYears || 10;

  const gochara = analyzeGochara({ natalChart: chart, ephemeris, targetJD: referenceJD });
  const currentDasha = analyzeCurrentDasha({
    chart, shadbala, dashaTimeline, gochara, yogas, targetJD: referenceJD,
  });

  // Sample slow-moving transits over the future horizon for lifePillars (stepDays: 45).
  // Note: `analyzeLifePillars` only evaluates [referenceJD, referenceJD + horizonYears].
  const maxSampleJD = addYearsToJD(referenceJD, horizonYears + 1);
  const transitSamples = options.transitSamples || sampleTransits({
    ephemeris,
    startJD: referenceJD,
    endJD: maxSampleJD,
    stepDays: 45,
  });

  const transitTimeline = options.transitTimeline || getTransitTimeline({
    ephemeris,
    startJD: birthJD,
    endJD: maxSampleJD,
  });

  const futureTimeline = computeFutureTimeline({
    chart, shadbala, dashaTimeline, yogas, ephemeris,
    transitTimeline, startJD: referenceJD, horizonYears,
  });

  const pastAudit = computePastAudit({
    birthJD, chart, shadbala, dashaTimeline, yogas, ephemeris,
    transitTimeline, referenceJD, gender,
  });

  const lifePillars = analyzeLifePillars({
    chart, shadbala, dashaTimeline, yogas, ephemeris,
    gender, transitSamples, startJD: referenceJD, horizonYears,
  });

  return {
    engineVersion: C.ENGINE_VERSION,
    generatedAtJD: referenceJD,
    currentDasha,
    currentGochara: gochara,
    futureTimeline,
    pastAudit,
    lifePillars,
  };
}

module.exports = {
  computeNatalKundli,
  computePredictionBundle,
  computePanchangam,
  computeMatchmaking,
  stripHelpers,
};
