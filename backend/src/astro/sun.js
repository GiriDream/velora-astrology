/**
 * astro/sun.js — Sunrise / sunset / solar noon (±2 minutes, pure JS)
 * ----------------------------------------------------------------------------
 * Uses the "sunrise equation" (Meeus / Wikipedia) with the standard −0.833°
 * zenith (upper-limb + refraction). Accurate to ~1–2 minutes for moderate
 * latitudes – enough for Panchangam (Rahu Kalam etc.). For high-precision
 * work a swisseph `swe_rise_trans` driver can replace this without touching
 * the callers.
 */
const { parseDate, utcFromParts } = require('./time');

const rad = (d) => (d * Math.PI) / 180;
const deg = (r) => (r * 180) / Math.PI;
const DAY_MS = 86400000;
const OBLIQUITY = 23.4397;

/**
 * @param {{dateLocal:string, lat:number, lon:number}} p  (local calendar date)
 * @returns {{sunriseJD:number, sunsetJD:number, solarNoonJD:number, isPolarDay:boolean, isPolarNight:boolean}}
 */
function sunTimesForLocalDate({ dateLocal, lat, lon }) {
  const { year, month, day } = parseDate(dateLocal);
  const n = utcFromParts(year, month, day) / DAY_MS + 2440588 - 2451545; // integer days since J2000

  const jStar = n - lon / 360; // mean solar time
  const M = ((357.5291 + 0.98560028 * jStar) % 360 + 360) % 360; // solar mean anomaly
  const C = 1.9148 * Math.sin(rad(M)) + 0.02 * Math.sin(rad(2 * M)) + 0.0003 * Math.sin(rad(3 * M)); // equation of centre
  const lambda = ((M + C + 180 + 102.9372) % 360 + 360) % 360; // ecliptic longitude
  const solarNoonJD = 2451545.0 + jStar + 0.0053 * Math.sin(rad(M)) - 0.0069 * Math.sin(rad(2 * lambda));
  const declination = deg(Math.asin(Math.sin(rad(lambda)) * Math.sin(rad(OBLIQUITY))));

  const sinDec = Math.sin(rad(declination));
  const cosDec = Math.cos(rad(declination));
  const cosOmega = (Math.sin(rad(-0.833)) - Math.sin(rad(lat)) * sinDec) / (Math.cos(rad(lat)) * cosDec);

  if (cosOmega < -1) return { sunriseJD: null, sunsetJD: null, solarNoonJD, isPolarDay: true, isPolarNight: false };
  if (cosOmega > 1) return { sunriseJD: null, sunsetJD: null, solarNoonJD, isPolarDay: false, isPolarNight: true };

  const omega = deg(Math.acos(cosOmega)); // hour angle in degrees
  return {
    sunriseJD: solarNoonJD - omega / 360,
    sunsetJD: solarNoonJD + omega / 360,
    solarNoonJD,
    isPolarDay: false,
    isPolarNight: false,
  };
}

module.exports = { sunTimesForLocalDate };
