/**
 * astro/chart.js — Kundli model: D1 (Rasi), D9 (Navamsa), D10 (Dasamsa)
 * ----------------------------------------------------------------------------
 * Turns raw sidereal longitudes into a structured chart object that every
 * later module (yogas, dasha analysis, transit, AI context) consumes.
 *
 * Houses are WHOLE-SIGN (Rasi = Bhava), the Parashari default. Bhava madhyas
 * from swe_houses_ex are kept on `angles` for Shadbala's Dig Bala.
 *
 * Divisional schemes implemented (Parashara):
 *   D2  Hora       odd sign: 0–15° Leo, 15–30° Cancer; even sign reversed
 *   D3  Drekkana   odd: 1st/5th/9th from the sign · even: from the 9th (3 × 10°)
 *   D7  Saptamsa   odd: from the sign · even: from the 7th (7 × 4°17'9")
 *   D9  Navamsa    continuous from Aries (9 × 3°20') — equivalent to
 *                  movable/fixed/dual starting from 1st/9th/5th
 *   D10 Dasamsa    odd: from the sign · even: from the 9th (10 × 3°)
 *   D12 Dvadasamsa from the sign (12 × 2°30')
 *   D30 Trimsamsa  odd: from Aries · even: from Libra (30 × 1°)
 */
const C = require('../constants/astro');
const { nakshatraOf } = require('./dasha');

const norm360 = (x) => ((x % 360) + 360) % 360;
const round = (x, d = 4) => Math.round(x * 10 ** d) / 10 ** d;
const signOf = (lon) => Math.floor(norm360(lon) / 30);
const degInSign = (lon) => norm360(lon) % 30;
const signLord = (sign) => C.SIGN_LORDS[sign];
/** Whole-sign house number of `sign` when the ascendant is `ascSign`. */
const houseOf = (sign, ascSign) => ((sign - ascSign) % 12 + 12) % 12 + 1;
/** Sign that is `house` houses from `ascSign` (1-based). */
const signOfHouse = (house, ascSign) => (ascSign + house - 1) % 12;
/** Sign that is `offset` signs ahead (7 = 7th house from). */
const signAhead = (sign, offset) => (sign + offset - 1) % 12;
const angularDistance = (a, b) => {
  const d = Math.abs(norm360(a) - norm360(b));
  return d > 180 ? 360 - d : d;
};

/** Sign of a planet in a given varga (divisional chart). */
const isOdd = (sign) => sign % 2 === 0;
function vargaSign(lon, divisor) {
  const sign = signOf(lon);
  const part = 30 / divisor;
  const idx = Math.min(divisor - 1, Math.floor((norm360(lon) % 30) / part));
  switch (divisor) {
    case 2: return isOdd(sign) ? (idx === 0 ? 4 : 3) : (idx === 0 ? 3 : 4);
    case 3: return isOdd(sign) ? (sign + 4 * idx) % 12 : (sign + 8 + 4 * idx) % 12;
    case 7: return isOdd(sign) ? (sign + idx) % 12 : (sign + 6 + idx) % 12;
    case 9: return Math.floor(norm360(lon) / (30 / 9)) % 12;
    case 10: return isOdd(sign) ? (sign + idx) % 12 : (sign + 8 + idx) % 12;
    case 12: return sign;
    case 30: return isOdd(sign) ? idx % 12 : (6 + idx) % 12;
    default: throw new Error(`Unsupported varga D${divisor}`);
  }
}

/** Sign-based dignity of a planet. */
function dignityOf(planet, sign, deg) {
  const ex = C.EXALTATION[planet];
  if (ex) {
    if (ex.sign === sign) return 'exalted';
    if ((ex.sign + 6) % 12 === sign) return 'debilitated';
  }
  const mt = C.MOOLATRIKONA[planet];
  if (mt && mt.sign === sign && deg >= mt.from && deg < mt.to) return 'moolatrikona';
  if ((C.OWN_SIGNS[planet] || []).includes(sign)) {
    // Moon: Taurus 20–30 is own sign, 4–20 is moolatrikona
    if (planet === 'Moon' && sign === 1 && deg >= 20) return 'own';
    return 'own';
  }
  return 'other';
}

/** Natural relationship of `planet` to the lord of the sign it occupies. */
function relationToSignLord(planet, sign) {
  const lord = signLord(sign);
  if (lord === planet) return 'own';
  const table = C.NATURAL_FRIENDS[planet];
  if (!table) return 'neutral';
  if (table.friends.includes(lord)) return 'friend';
  if (table.enemies.includes(lord)) return 'enemy';
  return 'neutral';
}

/** Does `planet` (a node?) cast aspects? */
const aspectsOf = (planet, settings) => {
  const base = C.ASPECTS[planet] || C.ASPECTS.default;
  if ((planet === 'Rahu' || planet === 'Ketu') && settings.nodeAspects === false) return [];
  return base;
};

/** Graha drishti: does `planet` in `fromSign` aspect the sign `targetSign`? */
function aspectsSign(planet, fromSign, targetSign, settings) {
  const offset = ((targetSign - fromSign) % 12 + 12) % 12 + 1;
  return aspectsOf(planet, settings).includes(offset);
}

/** Degree-based strength (0..1) of a 7th-house aspect between two longitudes. */
function drishtiStrength(lonFrom, lonTo) {
  const d = angularDistance(lonFrom, lonTo);
  return Math.max(0, 1 - Math.abs(d - 180) / 30);
}

/**
 * Build the full chart object.
 *
 * @param {{positions:Object<string,{longitude:number,speed:number,latitude:number}>,
 *          ascendant:number, mc:number, settings?:object}} p
 */
function buildChart({ positions, ascendant, mc, settings = {} }) {
  const s = { nodeAspects: false, ...settings };
  const ascSign = signOf(ascendant);

  const planets = {};
  const sunLon = positions.Sun.longitude;
  for (const name of C.ALL_BODIES) {
    const pos = positions[name];
    if (!pos) continue;
    const lon = norm360(pos.longitude);
    const sign = signOf(lon);
    const deg = degInSign(lon);
    const retro = name !== 'Sun' && name !== 'Moon' && pos.speed < 0;
    let combust = false;
    if (C.COMBUSTION_ORB[name]) {
      let orb = C.COMBUSTION_ORB[name];
      if (name === 'Mercury' && retro) orb = C.COMBUSTION_ORB.MercuryRetro;
      if (name === 'Venus' && retro) orb = C.COMBUSTION_ORB.VenusRetro;
      combust = angularDistance(lon, sunLon) < orb;
    }
    const dignity = dignityOf(name, sign, deg);
    planets[name] = {
      name,
      longitude: round(lon),
      sign, signName: C.SIGNS[sign], degree: round(deg, 2),
      degreeArc: toArc(deg),
      house: houseOf(sign, ascSign),
      speed: round(pos.speed, 5),
      retrograde: retro,
      combust,
      dignity,
      relation: dignity === 'other' ? relationToSignLord(name, sign) : dignity,
      nakshatra: nakshatraOf(lon),
      vargas: { D2: vargaSign(lon, 2), D3: vargaSign(lon, 3), D7: vargaSign(lon, 7), D9: vargaSign(lon, 9), D10: vargaSign(lon, 10), D12: vargaSign(lon, 12), D30: vargaSign(lon, 30) },
    };
  }

  // ---- houses (whole sign) & lordships ------------------------------------
  const houses = [];
  for (let h = 1; h <= 12; h++) {
    const sign = signOfHouse(h, ascSign);
    const lord = signLord(sign);
    const occupants = C.ALL_BODIES.filter((p) => planets[p] && planets[p].sign === sign);
    const aspectedBy = C.ALL_BODIES.filter((p) => planets[p] && planets[p].sign !== sign && aspectsSign(p, planets[p].sign, sign, s));
    houses.push({
      house: h, sign, signName: C.SIGNS[sign], lord,
      type: C.KENDRA.includes(h) ? 'kendra' : C.TRIKONA.includes(h) ? 'trikona' : C.DUSTHANA.includes(h) ? 'dusthana' : 'other',
      planets: occupants,
      aspectedBy,
    });
  }
  const houseLords = Object.fromEntries(houses.map((h) => [h.house, h.lord]));
  const lordships = {};
  for (const p of C.SEVEN_PLANETS) lordships[p] = houses.filter((h) => h.lord === p).map((h) => h.house);

  const aspectsOn = {};
  for (const target of C.ALL_BODIES) {
    if (!planets[target]) continue;
    aspectsOn[target] = C.ALL_BODIES.filter((p) => p !== target && planets[p] && aspectsSign(p, planets[p].sign, planets[target].sign, s));
  }

  // ---- functional nature per lagna (lordship based) ------------------------
  const functionalNature = {};
  const lordshipScores = {};
  for (const p of C.SEVEN_PLANETS) {
    let score = 0;
    lordships[p].forEach((h) => {
      if (h === 1) score += 1.5;
      if (h === 4 || h === 7 || h === 10) score += 0.5;
      if (h === 5 || h === 9) score += 1.5;
      if (h === 6) score -= 0.75;
      if (h === 8) score -= 1.5;
      if (h === 12) score -= 0.75;
      if (h === 3) score -= 0.25;
      if (h === 2 || h === 11) score += 0.25;
    });
    lordshipScores[p] = score;
    functionalNature[p] = score >= 1 ? 'benefic' : score <= -1 ? 'malefic' : 'neutral';
  }

  const moon = planets.Moon;
  const chart = {
    system: 'parashari',
    houseSystem: 'whole_sign',
    ascendant: { longitude: round(ascendant), sign: ascSign, signName: C.SIGNS[ascSign], degree: round(degInSign(ascendant), 4), nakshatra: nakshatraOf(ascendant) },
    angles: { ascendant: norm360(ascendant), mc: norm360(mc), ic: norm360(mc + 180), descendant: norm360(ascendant + 180) },
    mc: { longitude: round(mc), sign: signOf(mc), signName: C.SIGNS[signOf(mc)] },
    rasi: { sign: moon.sign, signName: moon.signName, lord: signLord(moon.sign) },
    lagna: { sign: ascSign, signName: C.SIGNS[ascSign], lord: signLord(ascSign) },
    nakshatra: moon.nakshatra,
    planets, houses, houseLords, lordships, lordshipScores, aspectsOn, functionalNature,
    divisional: {
      D9: buildDivisional(ascendant, positions, 9, s),
      D10: buildDivisional(ascendant, positions, 10, s),
    },
    helpers: {}, // filled below (kept on the object for rule authors)
  };
  chart.helpers = makeHelpers(chart, s);
  return chart;
}

function toArc(deg) {
  const d = Math.floor(deg);
  const mFloat = (deg - d) * 60;
  const m = Math.floor(mFloat);
  const sec = Math.round((mFloat - m) * 60);
  return `${d}°${String(m).padStart(2, '0')}'${String(sec).padStart(2, '0')}"`;
}

/** Generic divisional chart (used for D9 & D10) with whole-sign houses from the varga lagna. */
function buildDivisional(ascLongitude, positions, divisor, settings) {
  const vargaAscSign = vargaSign(ascLongitude, divisor);
  const planets = {};
  for (const name of C.ALL_BODIES) {
    const pos = positions[name];
    if (!pos) continue;
    const sign = vargaSign(pos.longitude, divisor);
    const deg = degInSign(pos.longitude) % (30 / divisor); // degree within varga portion
    planets[name] = {
      name, sign, signName: C.SIGNS[sign], house: houseOf(sign, vargaAscSign),
      dignity: dignityOf(name, sign, degInSign(pos.longitude)),
      vargaDegree: round((deg / (30 / divisor)) * 30, 2),
    };
  }
  const houseLords = Object.fromEntries(Array.from({ length: 12 }, (_, i) => [i + 1, signLord(signOfHouse(i + 1, vargaAscSign))]));
  const lordships = {};
  for (const p of C.SEVEN_PLANETS) lordships[p] = Object.entries(houseLords).filter(([, l]) => l === p).map(([h]) => Number(h));
  const houses = Array.from({ length: 12 }, (_, i) => {
    const h = i + 1;
    const sign = signOfHouse(h, vargaAscSign);
    return { house: h, sign, signName: C.SIGNS[sign], lord: signLord(sign), planets: C.ALL_BODIES.filter((p) => planets[p] && planets[p].sign === sign) };
  });
  return { divisor, ascendant: { sign: vargaAscSign, signName: C.SIGNS[vargaAscSign], lord: signLord(vargaAscSign) }, planets, houses, houseLords, lordships };
}

/**
 * Helper bundle handed to every yoga rule – keeps rules one-liners.
 * All functions are pure and sign-based (whole-sign) unless stated.
 */
function makeHelpers(chart, settings) {
  const asc = chart.ascendant.sign;
  const P = chart.planets;
  const h = {
    chart, P, asc,
    signLord, houseOf, signOfHouse, signAhead, aspectsSign, dignityOf, vargaSign,
    houseOfSign: (sign) => houseOf(sign, asc),
    housesOf: (planet) => chart.lordships[planet] || [],
    /** house (1-12) a planet occupies in D1 */
    house: (planet) => (P[planet] ? P[planet].house : null),
    sign: (planet) => (P[planet] ? P[planet].sign : null),
    conjunct: (a, b) => !!P[a] && !!P[b] && P[a].sign === P[b].sign,
    aspectsPlanet: (from, to) => !!P[from] && !!P[to] && aspectsSign(from, P[from].sign, P[to].sign, settings),
    mutualAspect: (a, b) => h.aspectsPlanet(a, b) && h.aspectsPlanet(b, a),
    exchange: (a, b) => !!P[a] && !!P[b] && signLord(P[a].sign) === b && signLord(P[b].sign) === a,
    /** Parashari "sambandha": conjunction | exchange | mutual aspect */
    sambandha: (a, b) => h.conjunct(a, b) || h.exchange(a, b) || h.mutualAspect(a, b),
    /** association including one-way special drishti (Mars 4/8, Jupiter 5/9, Saturn 3/10) */
    association: (a, b) => h.sambandha(a, b) || h.aspectsPlanet(a, b) || h.aspectsPlanet(b, a),
    inHouses: (planet, list) => list.includes(P[planet].house),
    planetsInHouse: (house) => chart.houses[house - 1].planets,
    lordOfHouse: (house) => chart.houseLords[house],
    /** is `planet` in a kendra (1/4/7/10) from the sign `refSign` (Moon, Lagna…) */
    inKendraFrom: (planet, refSign) => C.KENDRA.includes(houseOf(P[planet].sign, refSign)),
    dispositor: (planet) => signLord(P[planet].sign),
    /** natural benefic/malefic (Moon counts as benefic only while waxing) */
    isBenefic: (planet) => C.NATURAL_BENEFICS.includes(planet) && (planet !== 'Moon' || isWaxing(chart)),
    isMalefic: (planet) => ['Sun', 'Mars', 'Saturn', 'Rahu', 'Ketu'].includes(planet)
      || (planet === 'Moon' && !isWaxing(chart)),
    waxing: () => isWaxing(chart),
    functional: (planet) => chart.functionalNature[planet],
  };
  return h;
}

function isWaxing(chart) {
  const { Sun, Moon } = chart.planets;
  const diff = norm360(Moon.longitude - Sun.longitude);
  return diff < 180;
}

module.exports = {
  buildChart, buildDivisional, makeHelpers, vargaSign, dignityOf, relationToSignLord, aspectsSign, drishtiStrength,
  signOf, degInSign, signLord, houseOf, signOfHouse, signAhead, angularDistance, norm360, toArc,
};
