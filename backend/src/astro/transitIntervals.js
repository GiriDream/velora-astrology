/**
 * astro/transitIntervals.js — Exact sign-ingress timeline for the slow planets
 * ----------------------------------------------------------------------------
 * Jupiter, Saturn and Rahu/Ketu only change sign a handful of times per decade, so
 * instead of averaging coarse samples we build a list of INTERVALS during which
 * the sign-state is constant. Boundaries are refined by bisection to < 0.5 day, so
 * ingress / retrograde re-entry dates are real dates, not sampling artefacts.
 *
 * interval = { startJD, endJD, signs:{Jupiter,Saturn,Rahu,Ketu} }
 */
const { signOf } = require('./chart');

const BODIES = ['Jupiter', 'Saturn', 'Rahu'];

function signsAt(ephemeris, jd) {
  const lon = ephemeris.longitudes
    ? ephemeris.longitudes(jd, BODIES)
    : Object.fromEntries(BODIES.map((b) => [b, ephemeris.positions(jd)[b].longitude]));
  const rahu = signOf(lon.Rahu);
  return { Jupiter: signOf(lon.Jupiter), Saturn: signOf(lon.Saturn), Rahu: rahu, Ketu: (rahu + 6) % 12 };
}

const same = (a, b) => a.Jupiter === b.Jupiter && a.Saturn === b.Saturn && a.Rahu === b.Rahu;

/**
 * @param {{ephemeris:object, startJD:number, endJD:number, stepDays?:number}} p
 * @returns {Array<{startJD:number,endJD:number,signs:object}>}
 */
function buildTransitTimeline({ ephemeris, startJD, endJD, stepDays = 12 }) {
  const boundaries = []; // [{jd, signsAfter}]
  let prevJD = startJD;
  let prevSigns = signsAt(ephemeris, startJD);
  const first = prevSigns;

  const refine = (aJD, aSigns, bJD, bSigns) => {
    if (bJD - aJD < 0.5) {
      boundaries.push({ jd: bJD, signs: bSigns });
      return;
    }
    const mJD = (aJD + bJD) / 2;
    const mSigns = signsAt(ephemeris, mJD);
    if (!same(aSigns, mSigns)) refine(aJD, aSigns, mJD, mSigns);
    if (!same(mSigns, bSigns)) refine(mJD, mSigns, bJD, bSigns);
  };

  for (let jd = startJD + stepDays; jd < endJD + stepDays; jd += stepDays) {
    const cur = Math.min(jd, endJD);
    const curSigns = signsAt(ephemeris, cur);
    if (!same(prevSigns, curSigns)) refine(prevJD, prevSigns, cur, curSigns);
    prevJD = cur;
    prevSigns = curSigns;
    if (cur >= endJD) break;
  }

  boundaries.sort((x, y) => x.jd - y.jd);
  const out = [];
  let cursor = startJD;
  let state = first;
  for (const b of boundaries) {
    if (b.jd > cursor) out.push({ startJD: cursor, endJD: b.jd, signs: state });
    cursor = b.jd;
    state = b.signs;
  }
  out.push({ startJD: cursor, endJD, signs: state });
  return out;
}

/** Interval containing jd (binary search). */
function intervalAt(timeline, jd) {
  let lo = 0;
  let hi = timeline.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (jd >= timeline[mid].endJD) lo = mid + 1;
    else hi = mid;
  }
  return timeline[lo];
}

/** Intervals overlapping [aJD, bJD), clipped to the range. */
function intervalsBetween(timeline, aJD, bJD) {
  const out = [];
  for (const iv of timeline) {
    if (iv.endJD <= aJD) continue;
    if (iv.startJD >= bJD) break;
    out.push({ ...iv, startJD: Math.max(iv.startJD, aJD), endJD: Math.min(iv.endJD, bJD) });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Process-wide cache: ingress dates are universal (not per-user), so we compute
// 20-year blocks once and reuse them for every chart.
// ---------------------------------------------------------------------------
const BLOCK_YEARS = 20;
const BLOCK_DAYS = BLOCK_YEARS * 365.25;
const BLOCK_ORIGIN_JD = 2415020.5; // 1900-01-01
const blockCache = new Map();

function blockTimeline(ephemeris, k) {
  const key = `${ephemeris.driver || ephemeris.name}:${ephemeris.settings?.nodeType || 'true'}:${k}`;
  if (!blockCache.has(key)) {
    const startJD = BLOCK_ORIGIN_JD + k * BLOCK_DAYS;
    blockCache.set(key, buildTransitTimeline({ ephemeris, startJD, endJD: startJD + BLOCK_DAYS, stepDays: 12 }));
  }
  return blockCache.get(key);
}

/**
 * Cached transit timeline for [startJD, endJD], stitched from 20-year blocks.
 * Adjacent intervals with identical sign-state are coalesced.
 */
function getTransitTimeline({ ephemeris, startJD, endJD }) {
  const k0 = Math.floor((startJD - BLOCK_ORIGIN_JD) / BLOCK_DAYS);
  const k1 = Math.floor((endJD - BLOCK_ORIGIN_JD) / BLOCK_DAYS);
  const merged = [];
  for (let k = k0; k <= k1; k++) {
    for (const iv of blockTimeline(ephemeris, k)) {
      if (iv.endJD <= startJD || iv.startJD >= endJD) continue;
      const clipped = { ...iv, startJD: Math.max(iv.startJD, startJD), endJD: Math.min(iv.endJD, endJD) };
      const last = merged[merged.length - 1];
      if (last && last.signs.Jupiter === clipped.signs.Jupiter && last.signs.Saturn === clipped.signs.Saturn
          && last.signs.Rahu === clipped.signs.Rahu) {
        last.endJD = clipped.endJD;
      } else {
        merged.push(clipped);
      }
    }
  }
  return merged;
}

/**
 * Pre-compute the cached 20-year blocks (about 1940-2120) in the background, yielding to the
 * event loop between blocks so the API stays responsive. The first chart after a server
 * start is then instant instead of taking several seconds.
 */
async function warmTransitCache(ephemeris, fromYear = 1940, toYear = 2120, { pauseMs = 0 } = {}) {
  const k0 = Math.floor(((fromYear - 1900) * 365.25) / BLOCK_DAYS);
  const k1 = Math.floor(((toYear - 1900) * 365.25) / BLOCK_DAYS);
  for (let k = k0; k <= k1; k++) {
    blockTimeline(ephemeris, k);
    // eslint-disable-next-line no-await-in-loop
    await new Promise((resolve) => (pauseMs > 0 ? setTimeout(resolve, pauseMs) : setImmediate(resolve)));
  }
}

module.exports = {
  buildTransitTimeline, getTransitTimeline, intervalAt, intervalsBetween, signsAt, warmTransitCache,
};
