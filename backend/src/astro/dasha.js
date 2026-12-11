/**
 * astro/dasha.js — Vimshottari Mahadasha / Antar Dasha (Bhukti) / Pratyantar Dasha
 * ----------------------------------------------------------------------------
 * 100% deterministic math. No ephemeris, no DB, no AI.
 *
 * Rules (BPHS "Vimshottari Dasha"):
 *   1. The Moon's nakshatra at birth fixes the FIRST Mahadasha lord.
 *   2. Balance of the first MD = (1 − elapsedFractionOfNakshatra) × years(lord).
 *   3. Every sub-period duration = parentDuration × years(subLord) / 120.
 *      (Sum over the 9 lords telescopes to exactly the parent duration.)
 *   4. Sub-periods start with the parent's own lord and follow the Vimshottari order.
 *   5. A clipped (partial) first period is reconstructed from its theoretical
 *      start so that its internal sub-periods are proportionally correct.
 *
 * A "year" is `yearDays` days (default 365.25 – the JHora / Jagannatha Hora default;
 * 365.2425 or the sidereal year 365.25636 are offered as settings).
 */
const {
  NAKSHATRAS, NAKSHATRA_SPAN, NAKSHATRA_PADA_SPAN,
  VIMSHOTTARI_ORDER, DASHA_YEARS, DASHA_TOTAL_YEARS, DEFAULT_DASHA_YEAR_DAYS,
} = require('../constants/astro');
const { safeJdToISO, addYearsToJD } = require('./time');

const norm360 = (x) => ((x % 360) + 360) % 360;
const round = (x, d = 6) => Math.round(x * 10 ** d) / 10 ** d;

/** Nakshatra, pada and elapsed fraction for a sidereal longitude. */
function nakshatraOf(longitude) {
  const lon = norm360(longitude);
  const index = Math.min(NAKSHATRAS.length - 1, Math.floor(lon / NAKSHATRA_SPAN));
  const elapsed = lon - index * NAKSHATRA_SPAN;
  const meta = NAKSHATRAS[index];
  return {
    index,
    name: meta.name,
    lord: meta.lord,
    pada: Math.min(3, Math.floor(elapsed / NAKSHATRA_PADA_SPAN)) + 1,
    elapsedFraction: round(elapsed / NAKSHATRA_SPAN),
    degreeInNakshatra: round(elapsed),
  };
}

function makePeriod(lord, startJD, days, yearDays, clipFromJD) {
  const partial = startJD < clipFromJD;
  return {
    lord,
    startJD: round(partial ? clipFromJD : startJD),
    endJD: round(startJD + days),
    startDate: safeJdToISO(partial ? clipFromJD : startJD),
    endDate: safeJdToISO(startJD + days),
    years: round(days / yearDays, 4),
    isPartial: partial,
  };
}

/**
 * Build the 9 sub-periods of a parent period, clipped at `clipFromJD`.
 * `parentDays` is the FULL (unclipped) length of the parent period and
 * `theoreticalStartJD` its unclipped start – both are needed so that a
 * birth-clipped period still gets proportionally correct children.
 */
function buildSubPeriods(parentLord, theoreticalStartJD, parentDays, clipFromJD, yearDays, level) {
  const startIdx = VIMSHOTTARI_ORDER.indexOf(parentLord);
  const out = [];
  let offset = 0;
  for (let i = 0; i < 9; i++) {
    const lord = VIMSHOTTARI_ORDER[(startIdx + i) % 9];
    const days = (parentDays * DASHA_YEARS[lord]) / DASHA_TOTAL_YEARS;
    const start = theoreticalStartJD + offset;
    offset += days;
    if (start + days <= clipFromJD) continue; // entirely before birth
    const period = makePeriod(lord, start, days, yearDays, clipFromJD);
    if (level === 'antardasha') {
      period.pratyantardashas = buildSubPeriods(lord, start, days, clipFromJD, yearDays, 'pratyantardasha');
    }
    out.push(period);
  }
  return out;
}

/**
 * Full Vimshottari timeline from birth to `horizonYears`.
 *
 * @param {{moonLongitude:number, birthJD:number, yearDays?:number, horizonYears?:number, includePratyantar?:boolean}} p
 */
function computeVimshottari({
  moonLongitude, birthJD,
  yearDays = DEFAULT_DASHA_YEAR_DAYS,
  horizonYears = 100,
  includePratyantar = true,
}) {
  const nak = nakshatraOf(moonLongitude);
  const firstLordIdx = VIMSHOTTARI_ORDER.indexOf(nak.lord);
  const fullFirstDays = DASHA_YEARS[nak.lord] * yearDays;
  const theoreticalStart = birthJD - nak.elapsedFraction * fullFirstDays; // first MD's true beginning
  const balanceDays = theoreticalStart + fullFirstDays - birthJD;
  const endJD = addYearsToJD(birthJD, horizonYears);

  const mahadashas = [];
  let cursor = theoreticalStart;
  let idx = firstLordIdx;
  while (cursor < endJD && mahadashas.length < 12) {
    const lord = VIMSHOTTARI_ORDER[idx % 9];
    const days = DASHA_YEARS[lord] * yearDays;
    const md = makePeriod(lord, cursor, days, yearDays, birthJD);
    md.isBirthPeriod = mahadashas.length === 0;
    md.antardashas = buildSubPeriods(lord, cursor, days, birthJD, yearDays, 'antardasha');
    if (!includePratyantar) md.antardashas.forEach((ad) => delete ad.pratyantardashas);
    mahadashas.push(md);
    cursor += days;
    idx += 1;
  }

  return {
    system: 'vimshottari',
    yearDays,
    nakshatraAtBirth: { name: nak.name, lord: nak.lord, pada: nak.pada, index: nak.index },
    balanceAtBirth: { lord: nak.lord, remainingYears: round(balanceDays / yearDays, 4) },
    mahadashas,
  };
}

const pick = ({ lord, startJD, endJD, startDate, endDate }) => ({ lord, startJD, endJD, startDate, endDate });

function findPeriod(arr, jd) {
  let lo = 0;
  let hi = arr.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const item = arr[mid];
    if (jd < item.startJD) hi = mid - 1;
    else if (jd >= item.endJD) lo = mid + 1;
    else return item;
  }
  return null;
}

/** Locate the MD / AD / PD running at a JD. */
function getPeriodAt(timeline, jd) {
  const md = findPeriod(timeline.mahadashas, jd);
  if (!md) return null;
  const ad = findPeriod(md.antardashas, jd);
  const pd = ad && ad.pratyantardashas ? findPeriod(ad.pratyantardashas, jd) : null;
  return {
    mahadasha: pick(md),
    antardasha: ad ? pick(ad) : null,
    pratyantardasha: pd ? pick(pd) : null,
    label: [md.lord, ad && ad.lord, pd && pd.lord].filter(Boolean).join('-'),
  };
}

/** Flatten all antardashas with their MD lord attached (useful for scanning). */
function listAntardashas(timeline) {
  return timeline.mahadashas.flatMap((md) => md.antardashas.map((ad) => ({ mdLord: md.lord, ...ad })));
}

module.exports = { nakshatraOf, computeVimshottari, getPeriodAt, listAntardashas, buildSubPeriods };
