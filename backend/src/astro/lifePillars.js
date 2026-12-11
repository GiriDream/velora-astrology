/**
 * astro/lifePillars.js — Deep-Dive Marriage/Relationship & Job/Career Analysis
 * ----------------------------------------------------------------------------
 * Incorporates:
 *   - D1, D9 (Navamsa), D10 (Dasamsa), Shadbala & Vimshottari Dasha
 *   - K.N. Rao Double Transit rule (Jupiter + Saturn)
 *   - Jaimini Atmakaraka & Amatyakaraka (career significator)
 *   - 7th from Moon/Venus & 10th from Moon cross-checks
 */
const C = require('../constants/astro');
const { listAntardashas } = require('./dasha');
const { checkDoubleTransit, sampleTransits } = require('./transit');
const { houseOf, signOfHouse } = require('./chart');
const { formatRange, nowJD, addYearsToJD, safeJdToISO } = require('./time');
const { analyzeMarriageType } = require('./marriageType');

const round = (x, d = 2) => Math.round(x * 10 ** d) / 10 ** d;

function jaiminiKarakas(chart) {
  const ranked = C.SEVEN_PLANETS
    .map((name) => ({ name, deg: chart.planets[name]?.degree ?? 0 }))
    .sort((a, b) => b.deg - a.deg);
  return {
    atmakaraka: ranked[0]?.name || null,
    amatyakaraka: ranked[1]?.name || null,
    darakaraka: ranked[ranked.length - 1]?.name || null,
  };
}

function scanDoubleTransitWindows({
  dashaTimeline, samples, startJD, endJD,
  relevantPlanets, targetSigns,
}) {
  const ads = listAntardashas(dashaTimeline).filter((ad) => ad.endJD > startJD && ad.startJD < endJD);
  const windows = [];

  for (const ad of ads) {
    const winStart = Math.max(startJD, ad.startJD);
    const winEnd = Math.min(endJD, ad.endJD);
    const midJD = (winStart + winEnd) / 2;
    const inRange = samples.filter((s) => s.jd >= winStart && s.jd <= winEnd);
    const probe = inRange.length
      ? inRange
      : [samples.reduce((b, s) => (Math.abs(s.jd - midJD) < Math.abs(b.jd - midJD) ? s : b), samples[0])];

    let doubleHits = 0;
    let jupHits = 0;
    for (const s of probe) {
      if (targetSigns.some((ts) => checkDoubleTransit(s.signs.Jupiter, s.signs.Saturn, ts).active)) {
        doubleHits += 1;
      }
      if (targetSigns.some((ts) => checkDoubleTransit(s.signs.Jupiter, s.signs.Saturn, ts).jupiterHits)) {
        jupHits += 1;
      }
    }

    const dashaMatches = relevantPlanets.has(ad.mdLord) || relevantPlanets.has(ad.lord);
    if (!dashaMatches && doubleHits === 0) continue;
    if (doubleHits === 0 && !(relevantPlanets.has(ad.mdLord) && relevantPlanets.has(ad.lord)) && jupHits === 0) continue;

    const score = (doubleHits > 0 ? 0.5 : 0.2)
      + (relevantPlanets.has(ad.lord) ? 0.3 : 0.15)
      + (relevantPlanets.has(ad.mdLord) ? 0.15 : 0);

    windows.push({
      dashaLabel: `${ad.mdLord}-${ad.lord}`,
      startDate: safeJdToISO(winStart),
      endDate: safeJdToISO(winEnd),
      rangeLabel: formatRange(winStart, winEnd),
      doubleTransitActive: doubleHits > 0,
      triggerReason: doubleHits > 0
        ? `Double Transit (Jupiter + Saturn) with ${ad.mdLord}-${ad.lord} Dasha`
        : `Jupiter transit + ${ad.mdLord}-${ad.lord} Dasha activation`,
      probabilityScore: round(Math.min(0.96, score), 2),
    });
  }

  return windows.sort((a, b) => b.probabilityScore - a.probabilityScore).slice(0, 5);
}

function analyzeMarriage({ chart, shadbala, dashaTimeline, yogas, karakas, gender = 'other', samples, startJD, endJD }) {
  const h7 = chart.houses[6];
  const h7Lord = h7.lord;
  const h7LordPlanet = chart.planets[h7Lord];
  const d9 = chart.divisional.D9;
  const d9H7 = d9.houses[6];
  const d9H7Lord = d9H7.lord;

  const karakaName = gender === 'female' ? 'Jupiter' : 'Venus';
  const karaka = chart.planets[karakaName];
  const manglikYoga = (yogas || []).find((y) => y.id === 'MANGLIK_DOSHA');

  // 7th from Moon & Jaimini Darakaraka
  const moon7Sign = signOfHouse(7, chart.rasi.sign);
  const relevantPlanets = new Set([
    h7Lord, karakaName, d9H7Lord, karakas.darakaraka,
    ...h7.planets,
    chart.houseLords[2], chart.houseLords[11], chart.houseLords[5],
  ].filter(Boolean));

  const targetSigns = [...new Set([h7.sign, h7LordPlanet.sign, moon7Sign])];
  const timingWindows = scanDoubleTransitWindows({
    dashaTimeline, samples, startJD, endJD, relevantPlanets, targetSigns,
  });

  const signTraitMap = {
    fire: 'energetic, ambitious, expressive, and independent',
    earth: 'grounded, practical, reliable, and financially steady',
    air: 'communicative, intellectual, adaptable, and socially graceful',
    water: 'empathetic, intuitive, nurturing, and emotionally deep',
  };
  const h7Element = C.SIGN_ELEMENT[h7.sign];
  const nuances = [];
  if (h7.planets.includes('Saturn')) {
    nuances.push('Saturn in the 7th house favors a mature, loyal, and steady partner, often bringing thoughtful or slightly later marriage timing.');
  }
  if (h7LordPlanet.house === 5) {
    nuances.push(`7th lord ${h7Lord} in the 5th house links marriage with emotional rapport, intelligence, or self-chosen alignment.`);
  }
  if (karaka.house === 12) {
    nuances.push(`Kalatrakaraka ${karakaName} in the 12th house can indicate cross-regional, foreign-connected, or private/spiritual bonding.`);
  }

  const partnerTraits = `7th house in ${h7.signName} (${h7Element} sign) ruled by ${h7Lord} suggests a partner who is ${signTraitMap[h7Element]}. ${nuances.join(' ')}`.trim();

  const d9Support = ['exalted', 'own', 'moolatrikona'].includes(d9.planets[h7Lord]?.dignity)
    || ['exalted', 'own', 'moolatrikona'].includes(d9.planets[karakaName]?.dignity)
    || d9.planets.Saturn?.dignity === 'own';

  return {
    seventhHouse: {
      sign: h7.signName,
      lord: h7Lord,
      occupants: h7.planets,
      aspectedBy: h7.aspectedBy,
    },
    seventhLordDetails: {
      planet: h7Lord,
      placedInHouse: h7LordPlanet.house,
      sign: h7LordPlanet.signName,
      dignity: h7LordPlanet.dignity,
      shadbalaStrong: shadbala?.planets?.[h7Lord]?.isStrong ?? null,
    },
    kalatrakaraka: {
      planet: karakaName,
      house: karaka.house,
      sign: karaka.signName,
      dignity: karaka.dignity,
      combust: karaka.combust,
    },
    darakaraka: karakas.darakaraka,
    navamsaD9: {
      d9Ascendant: d9.ascendant.signName,
      d9SeventhSign: d9H7.signName,
      d9SeventhLord: d9H7Lord,
      d9SeventhOccupants: d9H7.planets,
      strongD9Support: d9Support,
    },
    manglikStatus: manglikYoga
      ? `${manglikYoga.strength} — ${manglikYoga.effect}`
      : 'Non-Manglik',
    partnerTraits,
    timingWindows,
  };
}

function analyzeCareer({ chart, shadbala, dashaTimeline, karakas, samples, startJD, endJD }) {
  const h10 = chart.houses[9];
  const h6 = chart.houses[5];
  const h2 = chart.houses[1];
  const h11 = chart.houses[10];
  const h10Lord = h10.lord;
  const h10LordP = chart.planets[h10Lord];
  const saturn = chart.planets.Saturn;
  const mercury = chart.planets.Mercury;
  const sun = chart.planets.Sun;
  const d10 = chart.divisional.D10;
  const d10H10 = d10.houses[9];

  // Job vs Business suitability scoring
  let jobScore = 0;
  let businessScore = 0;

  if (h6.planets.length > 0) jobScore += 1.5;
  if (['exalted', 'own', 'moolatrikona'].includes(chart.planets[h6.lord]?.dignity)) jobScore += 1.5;
  if (C.KENDRA.includes(saturn.house) || C.UPACHAYA.includes(saturn.house)) jobScore += 1.5;
  if (shadbala?.planets?.Saturn?.isStrong) jobScore += 1;

  if (chart.houses[6].planets.length > 0 || [1, 7, 10, 11].includes(chart.planets[chart.houseLords[7]].house)) businessScore += 1.5;
  if (['exalted', 'own', 'moolatrikona'].includes(mercury.dignity) || C.KENDRA.includes(mercury.house)) businessScore += 1.5;
  if (['exalted', 'own', 'moolatrikona'].includes(sun.dignity) || C.KENDRA.includes(sun.house)) businessScore += 1;
  if ([1, 2, 10, 11].includes(chart.planets[h11.lord]?.house)) businessScore += 1.5;
  if (['exalted', 'own', 'moolatrikona'].includes(h10LordP.dignity) && C.KENDRA.includes(h10LordP.house)) businessScore += 1;

  const suitability = businessScore > jobScore + 0.75
    ? 'Business / Independent Leadership Favored'
    : jobScore > businessScore + 0.75
      ? 'Structured Service / Corporate Leadership Favored'
      : 'Hybrid (Strong Corporate / MNC Track with Independent Consulting Potential)';

  const relevantPlanets = new Set([
    h10Lord, h6.lord, h11.lord, h2.lord, 'Saturn', d10H10.lord, karakas.amatyakaraka,
    ...h10.planets, ...h6.planets,
  ].filter(Boolean));
  const moon10Sign = signOfHouse(10, chart.rasi.sign);
  const targetSigns = [...new Set([h10.sign, h10LordP.sign, h11.sign, moon10Sign])];

  const growthWindows = scanDoubleTransitWindows({
    dashaTimeline, samples, startJD, endJD, relevantPlanets, targetSigns,
  });

  const domainMap = {
    Sun: 'Government, administration, executive leadership, medicine',
    Moon: 'Public relations, hospitality, psychology, healthcare, media',
    Mars: 'Engineering, defense, surgery, real estate, operations',
    Mercury: 'Software/tech, analytics, finance, commerce, writing',
    Jupiter: 'Advisory, law, education, banking, strategy',
    Venus: 'Design, luxury, media/entertainment, architecture, diplomacy',
    Saturn: 'Infrastructure, manufacturing, data systems, law, long-term institutions',
  };

  const foreignNote = h10LordP.house === 12
    ? ` (10th lord ${h10Lord} in H12 strongly favors MNCs, remote/global teams, or overseas opportunities.)`
    : '';

  return {
    tenthHouse: {
      sign: h10.signName,
      lord: h10Lord,
      occupants: h10.planets,
      aspectedBy: h10.aspectedBy,
    },
    tenthLordDetails: {
      planet: h10Lord,
      placedInHouse: h10LordP.house,
      sign: h10LordP.signName,
      dignity: h10LordP.dignity,
      shadbalaStrong: shadbala?.planets?.[h10Lord]?.isStrong ?? null,
    },
    amatyakaraka: karakas.amatyakaraka,
    serviceAndWealthHouses: {
      sixthHouseLord: h6.lord,
      sixthOccupants: h6.planets,
      secondHouseLord: h2.lord,
      eleventhHouseLord: h11.lord,
      eleventhOccupants: h11.planets,
    },
    dasamsaD10: {
      d10Ascendant: d10.ascendant.signName,
      d10TenthSign: d10H10.signName,
      d10TenthLord: d10H10.lord,
      d10TenthOccupants: d10H10.planets,
    },
    suitability: {
      verdict: suitability,
      jobScore: round(jobScore, 1),
      businessScore: round(businessScore, 1),
    },
    suggestedDomains: (domainMap[h10Lord] || 'Cross-functional leadership and specialized consulting') + foreignNote,
    growthWindows,
  };
}

function analyzeLifePillars({
  chart, shadbala, dashaTimeline, yogas, ephemeris,
  gender = 'other', transitSamples = null, startJD = nowJD(), horizonYears = 10,
}) {
  const endJD = addYearsToJD(startJD, horizonYears);
  const samples = transitSamples || sampleTransits({ ephemeris, startJD, endJD, stepDays: 45 });
  const karakas = jaiminiKarakas(chart);

  return {
    karakas,
    marriage: {
      ...analyzeMarriage({ chart, shadbala, dashaTimeline, yogas, karakas, gender, samples, startJD, endJD }),
      marriageType: analyzeMarriageType(chart),
    },
    career: analyzeCareer({ chart, shadbala, dashaTimeline, karakas, samples, startJD, endJD }),
  };
}

module.exports = { analyzeLifePillars, analyzeMarriage, analyzeCareer };
