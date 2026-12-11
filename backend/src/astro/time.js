/**
 * astro/time.js
 * ----------------------------------------------------------------------------
 * Birth-time resolution and calendar helpers.
 *
 * Rule #1 of a reliable kundli: NEVER trust a client-supplied UTC offset.
 * The client sends a wall-clock time + an IANA zone id (resolved from the
 * birth place). We convert here using luxon (IANA tzdb) and we explicitly
 * detect the two pathological cases:
 *
 *   - NONEXISTENT_LOCAL_TIME  (spring-forward gap, e.g. 02:30 on a DST start day)
 *   - AMBIGUOUS_LOCAL_TIME    (fall-back overlap, the wall time happens twice)
 *
 * Both are surfaced as warnings so the UI can ask the user to confirm.
 */
const { DateTime } = require('luxon');

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_RE = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/;

const DAY_MS = 86400000;

/** "14:37" | "14:37:20" → { hour, minute, second } */
function parseTime(timeLocal) {
  const m = TIME_RE.exec(String(timeLocal).trim());
  if (!m) throw new Error(`Invalid birth time "${timeLocal}". Expected HH:mm or HH:mm:ss (24h).`);
  const hour = Number(m[1]);
  const minute = Number(m[2]);
  const second = m[3] ? Number(m[3]) : 0;
  if (hour > 23 || minute > 59 || second > 59) throw new Error(`Invalid birth time "${timeLocal}".`);
  return { hour, minute, second };
}

/** "1991-07-15" → { year, month, day } (strict: zero padded ISO calendar date) */
function parseDate(dateLocal) {
  const m = DATE_RE.exec(String(dateLocal).trim());
  if (!m) throw new Error(`Invalid birth date "${dateLocal}". Expected YYYY-MM-DD.`);
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  const dt = DateTime.fromObject({ year, month, day }, { zone: 'utc' });
  if (!dt.isValid) throw new Error(`Invalid calendar date "${dateLocal}": ${dt.invalidReason}`);
  return { year, month, day };
}

/** Date.UTC that is safe for years < 100 (Date.UTC maps 0–99 to 1900–1999). */
function utcFromParts(y, mo, d, h = 0, mi = 0, s = 0) {
  const dt = DateTime.utc(y, mo, d, h, mi, s, { locale: 'en-US' });
  if (!dt.isValid) throw new Error(`Invalid date parts: ${dt.invalidReason}`);
  return dt.toMillis();
}

function sameWall(epochMs, wall, zone) {
  const d = DateTime.fromMillis(epochMs, { zone });
  return d.year === wall.year && d.month === wall.month && d.day === wall.day
    && d.hour === wall.hour && d.minute === wall.minute && d.second === wall.second;
}

/**
 * Resolve a local wall-clock birth time to a UTC instant.
 *
 * @param {{dateLocal:string, timeLocal:string, tzIdentifier:string}} input
 * @returns {{epochMs:number, jdUT:number, utcISO:string, offsetMinutes:number,
 *            isInDST:boolean, zoneAbbreviation:string, warnings:string[]}}
 */
function resolveBirthInstant({ dateLocal, timeLocal, tzIdentifier }) {
  const wall = { ...parseDate(dateLocal), ...parseTime(timeLocal) };
  const zone = tzIdentifier;
  const probe = DateTime.fromObject(wall, { zone });
  if (!probe.isValid) throw new Error(`Cannot resolve time zone "${tzIdentifier}": ${probe.invalidReason}`);

  // Candidate UTC offsets around the instant (covers transitions within ±26h).
  const guess = probe.toMillis();
  const candidates = [...new Set([-26, 0, 26].map((h) => DateTime.fromMillis(guess + h * 3600000, { zone }).offset))];
  const wallUtc = utcFromParts(wall.year, wall.month, wall.day, wall.hour, wall.minute, wall.second);
  const validOffsets = candidates.filter((off) => sameWall(wallUtc - off * 60000, wall, zone));

  const warnings = [];
  let epochMs;
  if (validOffsets.length === 0) {
    // Spring-forward gap: the wall time never happened. We take luxon's forward
    // shift and tell the caller so the UI can ask the user to double-check.
    warnings.push('NONEXISTENT_LOCAL_TIME');
    epochMs = guess;
  } else if (validOffsets.length > 1) {
    // Fall-back overlap: happens twice. Default to the EARLIER instant, flag it.
    warnings.push('AMBIGUOUS_LOCAL_TIME');
    epochMs = wallUtc - Math.max(...validOffsets) * 60000;
  } else {
    epochMs = wallUtc - validOffsets[0] * 60000;
  }

  const dt = DateTime.fromMillis(epochMs, { zone });
  return {
    epochMs,
    jdUT: epochMs / DAY_MS + 2440587.5,
    utcISO: dt.toUTC().toISO(),
    offsetMinutes: dt.offset,
    isInDST: dt.isInDST,
    zoneAbbreviation: dt.offsetNameShort,
    warnings,
  };
}

// ---------------------------------------------------------------------------
// Julian Day helpers (UT)
// ---------------------------------------------------------------------------
const jdToEpochMs = (jd) => (jd - 2440587.5) * DAY_MS;
const jdToISO = (jd) => new Date(jdToEpochMs(jd)).toISOString().replace('.000Z', 'Z');
/** ISO string or null when outside JS Date range (years < 0000 or > 9999). */
const safeJdToISO = (jd) => {
  const ms = jdToEpochMs(jd);
  if (!Number.isFinite(ms) || Math.abs(ms) > 8.64e15) return null;
  return jdToISO(jd);
};
const jdFromYMDH = (year, month, day, hourUT) => utcFromParts(year, month, day) / DAY_MS + 2440587.5 + hourUT / 24;

/** Calendar-accurate "age in years" → JD (uses luxon so leap years are honoured). */
function addYearsToJD(jd, years) {
  const dt = DateTime.fromMillis(jdToEpochMs(jd), { zone: 'utc' });
  return dt.plus({ years }).toMillis() / DAY_MS + 2440587.5;
}

/** Current JD (UT) – injected so tests can pin "now". */
const nowJD = () => Date.now() / DAY_MS + 2440587.5;

/** "Mar 2015" style month label for narrative text. */
function monthYearLabel(jd, zone = 'utc') {
  const dt = DateTime.fromMillis(jdToEpochMs(jd), { zone });
  return dt.toFormat('LLL yyyy');
}

function formatRange(startJD, endJD, zone = 'utc') {
  const a = monthYearLabel(startJD, zone);
  const b = monthYearLabel(endJD, zone);
  return a === b ? a : `${a} – ${b}`;
}

module.exports = {
  parseDate, parseTime, resolveBirthInstant,
  jdToEpochMs, jdToISO, safeJdToISO, jdFromYMDH, addYearsToJD, nowJD,
  monthYearLabel, formatRange, utcFromParts,
};
