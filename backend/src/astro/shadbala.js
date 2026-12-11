/**
 * astro/shadbala.js — Six-fold planetary strength (Shadbala), in Virupas
 * ----------------------------------------------------------------------------
 *   Sthana Bala   (exact)  = Uccha + Saptavargaja + Ojayugma + Kendradi + Drekkana
 *   Dig Bala      (exact)  = 60 × (1 − arc(planet, weakest angle) / 180)
 *   Kala Bala     (subset) = Nathonnatha + Paksha + Hora + Vara + Masa + Abda + Ayana
 *                             (Tribhaga & Yuddha omitted → `approximate: true`)
 *   Cheshta Bala  (approx) = elongation-based proxy for true motion strength
 *   Naisargika    (exact)  = fixed natural strength table
 *   Drik Bala     (approx) = sign-based benefic/malefic aspects × drishti strength
 *
 * Total (Rupa = 60 Virupas) is compared with the classical minimum per planet to
 * give `ratio` (≥ 1 ⇒ the planet can deliver its promises). Components flagged
 * `approximate` should be validated against a reference (JHora) before being
 * shown to end users as "exact".
 */
const C = require('../constants/astro');
const { angularDistance, norm360, signOf, houseOf, vargaSign } = require('./chart');

const round = (x, d = 2) => Math.round(x * 10 ** d) / 10 ** d;
const WEEKDAY_LORDS = ['Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn'];
const HORA_ORDER = ['Sun', 'Venus', 'Mercury', 'Moon', 'Saturn', 'Jupiter', 'Mars']; // Chaldean, descending
const MALE = ['Sun', 'Mars', 'Jupiter'];
const FEMALE = ['Moon', 'Venus', 'Mercury']; // Mercury's gender is configurable; BPHS treats it as eunuch
const SUPERIOR = ['Mars', 'Jupiter', 'Saturn'];

/** Weekday index (0 = Sunday) from a Julian Day (UT). */
const weekdayOf = (jd) => (Math.floor(jd + 0.5) + 1) % 7;

// ---- Sthana Bala ------------------------------------------------------------
function ucchaBala(planet, p) {
  const ex = C.EXALTATION[planet];
  if (!ex) return 0;
  const debilitationLon = (ex.sign + 6) * 30 + ex.deg;
  return (60 * angularDistance(p.longitude, debilitationLon)) / 180;
}

function saptavargajaBala(planet, p) {
  let total = 0;
  const detail = {};
  for (const d of [1, 2, 3, 7, 9, 12, 30]) {
    const sign = d === 1 ? p.sign : vargaSign(p.longitude, d);
    const dignity = dignityInVarga(planet, sign, p.longitude);
    const pts = C.SAPTAVARGAJA_POINTS[dignity];
    detail[`D${d}`] = { sign: C.SIGNS[sign], dignity, points: pts };
    total += pts;
  }
  return { value: total, detail };
}

function dignityInVarga(planet, sign, lon) {
  const ex = C.EXALTATION[planet];
  if (ex && ex.sign === sign) return 'own'; // exaltation sign counts as own for Saptavargaja
  const mt = C.MOOLATRIKONA[planet];
  if (mt && mt.sign === sign) return 'moolatrikona';
  if ((C.OWN_SIGNS[planet] || []).includes(sign)) return 'own';
  const lord = C.SIGN_LORDS[sign];
  const f = C.NATURAL_FRIENDS[planet];
  if (!f) return 'neutral';
  if (f.friends.includes(lord)) return 'friend';
  if (f.enemies.includes(lord)) return 'enemy';
  return 'neutral';
}

function ojayugmaBala(planet, p) {
  const odd = p.sign % 2 === 0;
  if (MALE.includes(planet)) return odd ? 15 : 0;
  if (FEMALE.includes(planet)) return odd ? 0 : 15;
  return 0;
}

function kendradiBala(p, ascSign) {
  const h = houseOf(p.sign, ascSign);
  if (C.KENDRA.includes(h)) return 60;
  if (C.PANAPARA.includes(h)) return 30;
  return 15; // Apoklima
}

function drekkanaBala(planet, p) {
  const idx = Math.min(2, Math.floor((p.longitude % 30) / 10));
  const odd = p.sign % 2 === 0;
  // odd sign: 1st male, 2nd female, 3rd eunuch · even sign: 1st female, 2nd eunuch, 3rd male
  const gender = odd ? ['male', 'female', 'eunuch'][idx] : ['female', 'eunuch', 'male'][idx];
  if (MALE.includes(planet) && gender === 'male') return 15;
  if (FEMALE.includes(planet) && gender === 'female') return 15;
  return 0;
}

// ---- Dig Bala ---------------------------------------------------------------
const DIG_WEAKEST = { Jupiter: 'descendant', Mercury: 'descendant', Sun: 'ic', Mars: 'ic', Saturn: 'ascendant', Moon: 'mc', Venus: 'mc' };
function digBala(planet, p, angles) {
  const weak = DIG_WEAKEST[planet];
  if (!weak) return null; // nodes have no Dig Bala
  return 60 * (1 - angularDistance(p.longitude, angles[weak]) / 180);
}

// ---- Kala Bala --------------------------------------------------------------
function kalaBala(planet, chart, ctx) {
  const { Sun, Moon } = chart.planets;
  const p = chart.planets[planet];
  const parts = {};
  if (planet === 'Sun') parts.nathonnatha = 60 * (1 - angularDistance(p.longitude, chart.angles.mc) / 180);
  if (planet === 'Moon') parts.nathonnatha = 60 * (1 - angularDistance(p.longitude, chart.angles.ic) / 180);

  const e = (x) => norm360(x.longitude - Sun.longitude);
  const dMoon = e(Moon) < 180 ? e(Moon) : 360 - e(Moon);
  if (planet === 'Moon') {
    parts.paksha = (60 * dMoon) / 180;
  } else if (planet !== 'Sun') {
    const ep = e(p);
    const d = ep < 180 ? ep : 360 - ep;
    const sameSide = (ep < 180) === (e(Moon) < 180);
    const benefic = C.NATURAL_BENEFICS.includes(planet);
    const sign = (benefic ? 1 : -1) * (sameSide ? 1 : -1);
    parts.paksha = sign * 60 * (d / 180);
  } else {
    parts.paksha = 0;
  }

  const uttarayana = Sun.longitude >= 270 || Sun.longitude < 90; // Sun in Capricorn–Gemini
  const UTTARAYANA_GROUP = ['Sun', 'Mercury', 'Jupiter', 'Venus'];
  parts.ayana = UTTARAYANA_GROUP.includes(planet) === uttarayana ? 60 : 0;

  if (ctx.horaLord === planet) parts.hora = 60;
  if (ctx.varaLord === planet) parts.vara = 60;
  if (ctx.masaLord === planet) parts.masa = 60;
  if (ctx.abdaLord === planet) parts.abda = 60;

  return Object.values(parts).reduce((a, b) => a + b, 0);
}

// ---- Cheshta Bala (proxy) ---------------------------------------------------
function cheshtaBala(planet, chart) {
  if (planet === 'Sun') return 0;
  const { Sun } = chart.planets;
  const d = angularDistance(chart.planets[planet].longitude, Sun.longitude);
  if (planet === 'Mercury') return 60 * Math.min(1, d / 28);
  if (planet === 'Venus') return 60 * Math.min(1, d / 47);
  return (60 * d) / 180; // Moon & superior planets: strongest near opposition (retrograde)
}

// ---- Drik Bala (approx) -----------------------------------------------------
function drikBala(planet, chart) {
  const P = chart.planets;
  const moonWaxing = norm360(P.Moon.longitude - P.Sun.longitude) < 180;
  const benefic = (q) => (q === 'Jupiter' || q === 'Venus' || (q === 'Moon' && moonWaxing)
    || (q === 'Mercury' && !chart.aspectsOn.Mercury.concat(planetsWith('Mercury', chart)).some((r) => C.NATURAL_MALEFICS.includes(r) && r !== 'Mercury')));
  let total = 0;
  const contributions = {};
  for (const q of C.SEVEN_PLANETS) {
    if (q === planet) continue;
    const aspect = aspectStrength(q, P[q], P[planet]);
    if (aspect <= 0) continue;
    const val = (benefic(q) ? 1 : -1) * 60 * aspect;
    contributions[q] = round(val);
    total += val;
  }
  return { value: total, contributions };
}
const planetsWith = (name, chart) => chart.houses[chart.planets[name].house - 1].planets;

function aspectStrength(q, from, to) {
  const offset = ((to.sign - from.sign) % 12 + 12) % 12 + 1;
  const base = C.ASPECTS[q] || C.ASPECTS.default;
  if (offset === 7) return Math.max(0, 1 - Math.abs(angularDistance(from.longitude, to.longitude) - 180) / 30);
  return base.includes(offset) ? 0.5 : 0;
}

// ---- Orchestrator -----------------------------------------------------------
/**
 * @param {object} chart           built by chart.buildChart
 * @param {object} ctx             { jdUT, horaLord, varaLord, masaLord, abdaLord }
 */
function computeShadbala(chart, ctx) {
  const result = {};
  for (const planet of C.SEVEN_PLANETS) {
    const p = chart.planets[planet];
    const sv = saptavargajaBala(planet, p);
    const sthana = {
      uccha: round(ucchaBala(planet, p)),
      saptavargaja: round(sv.value), saptavargajaDetail: sv.detail,
      ojayugma: ojayugmaBala(planet, p),
      kendradi: kendradiBala(p, chart.ascendant.sign),
      drekkana: drekkanaBala(planet, p),
    };
    const sthanaTotal = sthana.uccha + sthana.saptavargaja + sthana.ojayugma + sthana.kendradi + sthana.drekkana;
    const dig = round(digBala(planet, p, chart.angles));
    const kala = round(kalaBala(planet, chart, ctx));
    const cheshta = round(cheshtaBala(planet, chart));
    const drik = drikBala(planet, chart);
    const naisargika = C.NAISARGIKA_BALA[planet];
    const total = sthanaTotal + dig + kala + cheshta + naisargika + drik.value;
    const required = C.REQUIRED_SHADBALA[planet];
    result[planet] = {
      planet,
      totalVirupas: round(total),
      rupa: round(total / 60, 2),
      requiredVirupas: required,
      ratio: round(total / required, 3),
      isStrong: total >= required,
      components: {
        sthana: { total: round(sthanaTotal), ...sthana, approximate: false },
        dig: { value: dig, approximate: false },
        kala: { value: kala, approximate: true, note: 'Tribhaga & Yuddha omitted' },
        cheshta: { value: cheshta, approximate: true, note: 'elongation proxy for true-motion strength' },
        naisargika: { value: naisargika, approximate: false },
        drik: { value: round(drik.value), contributions: drik.contributions, approximate: true },
      },
    };
  }
  const ranking = Object.values(result).sort((a, b) => b.totalVirupas - a.totalVirupas).map((r) => r.planet);
  return { unit: 'virupa', ranking, planets: result };
}

/** Hora lord at a UT instant: 24 equal horas from sunrise, starting with the weekday lord. */
function horaLordAt(jdUT, sunriseJD, weekday) {
  const varaLord = WEEKDAY_LORDS[weekday];
  const horasSinceSunrise = Math.floor((jdUT - sunriseJD) * 24);
  const idx = HORA_ORDER.indexOf(varaLord);
  const n = ((horasSinceSunrise % 24) + 24) % 24;
  return HORA_ORDER[(idx + n) % 7];
}

module.exports = { computeShadbala, horaLordAt, weekdayOf, WEEKDAY_LORDS };
