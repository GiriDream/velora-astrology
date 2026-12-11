/**
 * astro/ephemeris.js — Ephemeris driver layer (Sidereal, Lahiri)
 * ----------------------------------------------------------------------------
 * The rest of the engine NEVER talks to a library directly; it talks to the
 * small interface returned by createEphemeris():
 *
 *   julianDay({year, month, day, hourUT}) → jdUT
 *   ayanamsa(jdUT)                          → degrees (Lahiri)
 *   positions(jdUT)                         → { Sun:{longitude,latitude,speed}, …, Rahu, Ketu }
 *   angles(jdUT, lat, lon)                  → { ascendant, mc }   (sidereal longitudes)
 *
 * All longitudes returned are SIDEREAL (tropical − Lahiri ayanamsa).
 *
 * Drivers
 *   'swisseph'   Swiss Ephemeris via the `swisseph` native addon (production).
 *                Needs a C++ toolchain (python + VS Build Tools on Windows,
 *                build-essential on Linux) – see docs/ARCHITECTURE.md.
 *   'astronomy'  Pure-JS fallback (astronomy-engine + linear Lahiri model,
 *                ≈ ±1 arc-minute). Used in CI and on hosts without a toolchain.
 *                Positions are accurate to the arc-minute; a planet within a few
 *                arc-minutes of a sign boundary should be treated as "boundary".
 *
 * 'auto' (default) prefers swisseph and falls back to astronomy-engine, logging
 * which driver is active. Pin EPHEMERIS_DRIVER=swisseph in production to fail fast.
 */
const path = require('path');
const C = require('../constants/astro');

const norm360 = (x) => ((x % 360) + 360) % 360;
const DAY_MS = 86400000;
const jdToDate = (jd) => new Date((jd - 2440587.5) * DAY_MS);
const BUNDLED_EPHE_DIR = path.resolve(__dirname, '../../assets/ephe');

// ---------------------------------------------------------------------------
// Driver: Swiss Ephemeris (native) — supports `swisseph` or prebuilt `sweph`
// ---------------------------------------------------------------------------
function createSwissephBindings(swe, settings) {
  if (typeof swe.swe_set_ephe_path === 'function') {
    swe.swe_set_ephe_path(BUNDLED_EPHE_DIR);
  }
  const FLAGS = swe.SEFLG_SWIEPH | swe.SEFLG_SPEED | swe.SEFLG_SIDEREAL;
  const LONG_FLAGS = swe.SEFLG_SWIEPH | swe.SEFLG_SIDEREAL;
  swe.swe_set_sid_mode(swe.SE_SIDM_LAHIRI, 0, 0);
  const NODE_ID = settings.nodeType === 'mean' ? swe.SE_MEAN_NODE : swe.SE_TRUE_NODE;
  const HSYS = String(settings.houseSystem || 'W').charAt(0);

  const lonOf = (r) => {
    // swisseph ≥0.10 returns {longitude, latitude, distance, longitudeSpeed…}; older builds return arrays.
    if (Array.isArray(r)) return { longitude: r[0], latitude: r[1], speed: r[3] };
    return { longitude: r.longitude, latitude: r.latitude, speed: r.longitudeSpeed };
  };

  return {
    name: 'swisseph',
    julianDay: ({ year, month, day, hourUT }) => swe.swe_julday(year, month, day, hourUT, swe.SE_GREG_CAL),
    ayanamsa: (jd) => swe.swe_get_ayanamsa_ut(jd),
    positions: (jd) => {
      const out = {};
      for (const name of [...C.SEVEN_PLANETS, 'Rahu']) {
        const id = name === 'Rahu' ? NODE_ID : C.PLANET_IDS[name];
        const r = lonOf(swe.swe_calc_ut(jd, id, FLAGS));
        out[name] = { longitude: norm360(r.longitude), latitude: r.latitude, speed: r.speed };
      }
      out.Ketu = { longitude: norm360(out.Rahu.longitude + 180), latitude: -out.Rahu.latitude, speed: out.Rahu.speed };
      return out;
    },
    /** Fast path: sidereal longitudes only, for the requested bodies (no speeds). */
    longitudes: (jd, names) => {
      const out = {};
      for (const name of names) {
        const id = name === 'Rahu' ? NODE_ID : C.PLANET_IDS[name];
        out[name] = norm360(lonOf(swe.swe_calc_ut(jd, id, LONG_FLAGS)).longitude);
      }
      return out;
    },
    angles: (jd, lat, lon) => {
      const h = swe.swe_houses_ex(jd, swe.SEFLG_SIDEREAL, lat, lon, HSYS);
      return { ascendant: norm360(h.ascendant), mc: norm360(h.mc) };
    },
  };
}

function createSwephBindings(sweph, settings) {
  const SC = sweph.constants;
  sweph.set_ephe_path(BUNDLED_EPHE_DIR);
  sweph.set_sid_mode(SC.SE_SIDM_LAHIRI, 0, 0);
  const FLAGS = SC.SEFLG_SWIEPH | SC.SEFLG_SPEED | SC.SEFLG_SIDEREAL;
  const LONG_FLAGS = SC.SEFLG_SWIEPH | SC.SEFLG_SIDEREAL;
  const NODE_ID = settings.nodeType === 'mean' ? SC.SE_MEAN_NODE : SC.SE_TRUE_NODE;
  const HSYS = String(settings.houseSystem || 'W').charAt(0);

  return {
    name: 'swisseph',
    julianDay: ({ year, month, day, hourUT }) => sweph.julday(year, month, day, hourUT, SC.SE_GREG_CAL),
    ayanamsa: (jd) => sweph.get_ayanamsa_ut(jd),
    positions: (jd) => {
      const out = {};
      for (const name of [...C.SEVEN_PLANETS, 'Rahu']) {
        const id = name === 'Rahu' ? NODE_ID : C.PLANET_IDS[name];
        const res = sweph.calc_ut(jd, id, FLAGS);
        const [lon, lat, , speed] = res.data;
        out[name] = { longitude: norm360(lon), latitude: lat, speed };
      }
      out.Ketu = { longitude: norm360(out.Rahu.longitude + 180), latitude: -out.Rahu.latitude, speed: out.Rahu.speed };
      return out;
    },
    /** Fast path: sidereal longitudes only, for the requested bodies (no speeds). */
    longitudes: (jd, names) => {
      const out = {};
      for (const name of names) {
        const id = name === 'Rahu' ? NODE_ID : C.PLANET_IDS[name];
        const res = sweph.calc_ut(jd, id, LONG_FLAGS);
        out[name] = norm360(res.data[0]);
      }
      return out;
    },
    angles: (jd, lat, lon) => {
      const h = sweph.houses_ex(jd, SC.SEFLG_SIDEREAL, lat, lon, HSYS);
      return { ascendant: norm360(h.data.points[0]), mc: norm360(h.data.points[1]) };
    },
  };
}

function createSwissDriver(settings) {
  let firstErr;
  try {
    const swe = require('swisseph'); // eslint-disable-line global-require
    const bindings = createSwissephBindings(swe, settings);
    // Sanity-probe arguments against the native addon so an incompatible build falls back to `sweph`.
    bindings.angles(2451545.0, 13.08, 80.27);
    return bindings;
  } catch (e) {
    firstErr = e;
  }
  try {
    const sweph = require('sweph'); // eslint-disable-line global-require
    return createSwephBindings(sweph, settings);
  } catch (e) {
    const msg = firstErr ? `${firstErr.message}; ${e.message}` : e.message;
    throw new Error(`swisseph native addon is not available (${msg}). Build it (see docs) or set EPHEMERIS_DRIVER=astronomy.`);
  }
}

// ---------------------------------------------------------------------------
// Driver: astronomy-engine (pure JS)
// ---------------------------------------------------------------------------
const LAHIRI_J2000 = 23.8531; // 23°51'11"
const LAHIRI_RATE_PER_YEAR = 0.013967; // ≈ 50.28"/yr

function createAstronomyDriver(settings) {
  let A;
  try {
    A = require('astronomy-engine'); // eslint-disable-line global-require
  } catch (e) {
    throw new Error(`astronomy-engine is not installed (${e.message}).`);
  }
  const BODY = {
    Sun: A.Body.Sun, Moon: A.Body.Moon, Mercury: A.Body.Mercury, Venus: A.Body.Venus,
    Mars: A.Body.Mars, Jupiter: A.Body.Jupiter, Saturn: A.Body.Saturn,
  };

  /** Tropical geocentric true-ecliptic-of-date longitude. */
  const tropicalLon = (body, jd) => A.Ecliptic(A.GeoVector(body, new A.AstroTime(jdToDate(jd)), true)).elon;

  /** Daily motion in degrees (negative = retrograde), from a 1-day finite difference. */
  const speedOf = (body, jd) => {
    const a = tropicalLon(body, jd);
    const b = tropicalLon(body, jd - 1);
    let d = a - b;
    if (d > 180) d -= 360;
    if (d < -180) d += 360;
    return d;
  };

  /** Mean ascending node (Meeus 47.7). */
  const meanNode = (jd) => {
    const d = jd - 2451545.0;
    return norm360(125.04452 - 0.05295377 * d);
  };

  /**
   * True node: the Moon's ecliptic longitude at its ascending-node passages,
   * linearly interpolated between the passages bracketing jd.
   */
  const trueNode = (jd) => {
    const center = jdToDate(jd).getTime();
    const events = [];
    let ev = A.SearchMoonNode(new A.AstroTime(new Date(center - 30 * DAY_MS)));
    for (let i = 0; i < 6 && events.length < 3; i++) {
      if (ev.status === 'ascending') events.push(ev);
      ev = A.NextMoonNode(ev);
    }
    if (!events.length) return meanNode(jd);
    const lonAt = (e) => tropicalLon(A.Body.Moon, e.time.ut + 2451545.0);
    const before = [...events].reverse().find((e) => e.time.date.getTime() <= center);
    const after = events.find((e) => e.time.date.getTime() >= center);
    if (before && after && after !== before) {
      const f = (center - before.time.date.getTime()) / (after.time.date.getTime() - before.time.date.getTime());
      let l0 = lonAt(before);
      let l1 = lonAt(after);
      if (l1 - l0 > 180) l1 -= 360;
      if (l1 - l0 < -180) l1 += 360;
      return norm360(l0 + f * (l1 - l0));
    }
    return lonAt(before || after);
  };

  const ayanamsa = (jd) => {
    const years = (jd - 2451545.0) / 365.25;
    return LAHIRI_J2000 + LAHIRI_RATE_PER_YEAR * years;
  };

  const toSidereal = (tropical, jd) => norm360(tropical - ayanamsa(jd));

  return {
    name: 'astronomy',
    julianDay: ({ year, month, day, hourUT }) => Date.UTC(year, month - 1, day) / DAY_MS + 2440587.5 + hourUT / 24,
    ayanamsa,
    positions: (jd) => {
      const out = {};
      for (const name of C.SEVEN_PLANETS) {
        const elat = A.Ecliptic(A.GeoVector(BODY[name], new A.AstroTime(jdToDate(jd)), true)).elat;
        out[name] = { longitude: toSidereal(tropicalLon(BODY[name], jd), jd), latitude: elat, speed: speedOf(BODY[name], jd) };
      }
      const rahu = settings.nodeType === 'mean' ? meanNode(jd) : trueNode(jd);
      out.Rahu = { longitude: toSidereal(rahu, jd), latitude: 0, speed: -0.053 };
      out.Ketu = { longitude: norm360(out.Rahu.longitude + 180), latitude: 0, speed: -0.053 };
      return out;
    },
    /** Fast path: sidereal longitudes only, for the requested bodies (no speeds). */
    longitudes: (jd, names) => {
      const out = {};
      for (const name of names) {
        if (name === 'Rahu') out.Rahu = toSidereal(settings.nodeType === 'mean' ? meanNode(jd) : trueNode(jd), jd);
        else if (name === 'Ketu') out.Ketu = norm360(toSidereal(settings.nodeType === 'mean' ? meanNode(jd) : trueNode(jd), jd) + 180);
        else out[name] = toSidereal(tropicalLon(BODY[name], jd), jd);
      }
      return out;
    },
    angles: (jd, lat, lon) => {
      const time = new A.AstroTime(jdToDate(jd));
      const gastHours = A.SiderealTime(time); // Greenwich apparent sidereal time
      const ramc = norm360(gastHours * 15 + lon); // right ascension of the MC, degrees
      const eps = (A.e_tilt ? A.e_tilt(time).tobl : 23.4393 - 0.013 * (jd - 2451545.0) / 36525) * Math.PI / 180;
      const R = ramc * Math.PI / 180;
      const phi = lat * Math.PI / 180;
      const asc = Math.atan2(Math.cos(R), -(Math.sin(R) * Math.cos(eps) + Math.tan(phi) * Math.sin(eps)));
      const mc = Math.atan2(Math.sin(R) / Math.cos(eps), Math.cos(R));
      return {
        ascendant: toSidereal((asc * 180 / Math.PI), jd),
        mc: toSidereal((mc * 180 / Math.PI), jd),
      };
    },
  };
}

// ---------------------------------------------------------------------------
// Factory
// ---------------------------------------------------------------------------
const DRIVERS = { swisseph: createSwissDriver, astronomy: createAstronomyDriver };
let cached = null;

/**
 * @param {{driver?:'auto'|'swisseph'|'astronomy', nodeType?:'true'|'mean', houseSystem?:string}} [options]
 */
function createEphemeris(options = {}) {
  const settings = { driver: 'auto', nodeType: 'true', houseSystem: 'W', ...options };
  if (cached && !options.forceNew && cached.settings.driver === settings.driver
      && cached.settings.nodeType === settings.nodeType && cached.settings.houseSystem === settings.houseSystem) return cached;

  if (settings.driver === 'auto' || settings.driver === 'swisseph') {
    try {
      const impl = createSwissDriver(settings);
      cached = { ...impl, settings, driver: 'swisseph', isFallback: false };
      return cached;
    } catch (e) {
      if (settings.driver === 'swisseph') throw e;
      // eslint-disable-next-line no-console
      console.warn(`[ephemeris] swisseph unavailable (${e.message.split('.')[0]}). Falling back to astronomy-engine (±1′).`);
    }
  }
  const impl = createAstronomyDriver(settings);
  cached = { ...impl, settings, driver: 'astronomy', isFallback: true };
  return cached;
}

module.exports = { createEphemeris };
