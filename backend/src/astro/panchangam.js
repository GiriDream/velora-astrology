/**
 * astro/panchangam.js — Daily Panchangam (Tithi, Nakshatra, Yoga, Karana, Rahu Kalam)
 * ----------------------------------------------------------------------------
 * Computes the five limbs (Pancha-Anga) at local sunrise (classical Vedic
 * convention) or at a requested instant, plus daytime inauspicious muhurtas
 * (Rahu Kalam, Yamagandam, Gulika Kalam) in the user's local IANA timezone.
 */
const { DateTime } = require('luxon');
const { nakshatraOf } = require('./dasha');
const { sunTimesForLocalDate } = require('./sun');
const { weekdayOf, WEEKDAY_LORDS } = require('./shadbala');
const { jdToEpochMs, resolveBirthInstant } = require('./time');
const { norm360 } = require('./chart');

const TITHIS = [
  'Pratipada', 'Dwitiya', 'Tritiya', 'Chaturthi', 'Panchami',
  'Shashthi', 'Saptami', 'Ashtami', 'Navami', 'Dashami',
  'Ekadashi', 'Dwadashi', 'Trayodashi', 'Chaturdashi', 'Purnima',
  'Pratipada', 'Dwitiya', 'Tritiya', 'Chaturthi', 'Panchami',
  'Shashthi', 'Saptami', 'Ashtami', 'Navami', 'Dashami',
  'Ekadashi', 'Dwadashi', 'Trayodashi', 'Chaturdashi', 'Amavasya',
];

const NITHYA_YOGAS = [
  'Vishkambha', 'Priti', 'Ayushman', 'Saubhagya', 'Shobhana', 'Atiganda', 'Sukarma', 'Dhriti', 'Shula',
  'Ganda', 'Vriddhi', 'Dhruva', 'Vyaghata', 'Harshana', 'Vajra', 'Siddhi', 'Vyatipata', 'Variyana',
  'Parigha', 'Shiva', 'Siddha', 'Sadhya', 'Shubha', 'Shukla', 'Brahma', 'Indra', 'Vaidhriti',
];

const MOVABLE_KARANAS = ['Bava', 'Balava', 'Kaulava', 'Taitila', 'Garaja', 'Vanija', 'Vishti (Bhadra)'];

// 1-indexed out of 8 daylight segments, by weekday (0=Sunday..6=Saturday)
const RAHU_SEGMENT = [8, 2, 7, 5, 6, 4, 3];
const YAMA_SEGMENT = [5, 4, 3, 2, 1, 7, 6];
const GULIKA_SEGMENT = [7, 6, 5, 4, 3, 2, 1];

const WEEKDAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function karanaName(idx) {
  if (idx === 0) return 'Kimstughna';
  if (idx === 57) return 'Shakuni';
  if (idx === 58) return 'Chatushpada';
  if (idx === 59) return 'Nagava';
  return MOVABLE_KARANAS[(idx - 1) % 7];
}

function fmtLocal(jd, tz) {
  if (!jd) return null;
  return DateTime.fromMillis(jdToEpochMs(jd), { zone: tz }).toFormat('HH:mm');
}

function segmentWindow(sunriseJD, sunsetJD, segIndex1Based, tz) {
  if (!sunriseJD || !sunsetJD) return null;
  const part = (sunsetJD - sunriseJD) / 8;
  const startJD = sunriseJD + (segIndex1Based - 1) * part;
  const endJD = startJD + part;
  return {
    start: fmtLocal(startJD, tz),
    end: fmtLocal(endJD, tz),
    range: `${fmtLocal(startJD, tz)} – ${fmtLocal(endJD, tz)}`,
  };
}

/**
 * Compute Daily Panchangam for a calendar date & geographic location.
 *
 * @param {{dateLocal:string, lat:number, lon:number, tzIdentifier:string, ephemeris:object}} p
 */
function computePanchangam({ dateLocal, lat, lon, tzIdentifier, ephemeris }) {
  const sunTimes = sunTimesForLocalDate({ dateLocal, lat, lon });
  // Fallback to local noon if polar day/night
  const refInstant = sunTimes.sunriseJD
    ? sunTimes.sunriseJD
    : resolveBirthInstant({ dateLocal, timeLocal: '12:00', tzIdentifier }).jdUT;

  const pos = ephemeris.positions(refInstant);
  const sunLon = pos.Sun.longitude;
  const moonLon = pos.Moon.longitude;

  const diff = norm360(moonLon - sunLon);
  const tithiIdx = Math.min(29, Math.floor(diff / 12));
  const paksha = tithiIdx < 15 ? 'Shukla Paksha (Waxing)' : 'Krishna Paksha (Waning)';
  const tithiElapsedPct = Math.round(((diff % 12) / 12) * 100);

  const nak = nakshatraOf(moonLon);

  const yogaSum = norm360(sunLon + moonLon);
  const yogaSpan = 360 / 27;
  const yogaIdx = Math.min(26, Math.floor(yogaSum / yogaSpan));

  const karanaIdx = Math.min(59, Math.floor(diff / 6));

  const localMidday = DateTime.fromISO(dateLocal, { zone: tzIdentifier }).set({ hour: 12 });
  const weekday = localMidday.weekday % 7; // Luxon 7=Sun -> 0, 1=Mon..6=Sat

  return {
    dateLocal,
    tzIdentifier,
    location: { lat, lon },
    vara: {
      weekday: WEEKDAY_NAMES[weekday],
      lord: WEEKDAY_LORDS[weekday],
    },
    tithi: {
      number: (tithiIdx % 15) + 1,
      name: TITHIS[tithiIdx],
      paksha,
      elapsedPercent: tithiElapsedPct,
    },
    nakshatra: {
      name: nak.name,
      lord: nak.lord,
      pada: nak.pada,
    },
    yoga: {
      name: NITHYA_YOGAS[yogaIdx],
      index: yogaIdx + 1,
    },
    karana: {
      name: karanaName(karanaIdx),
      index: karanaIdx + 1,
    },
    sunTimes: {
      sunrise: fmtLocal(sunTimes.sunriseJD, tzIdentifier),
      sunset: fmtLocal(sunTimes.sunsetJD, tzIdentifier),
      solarNoon: fmtLocal(sunTimes.solarNoonJD, tzIdentifier),
      isPolarDay: sunTimes.isPolarDay,
      isPolarNight: sunTimes.isPolarNight,
    },
    muhurtas: {
      rahuKalam: segmentWindow(sunTimes.sunriseJD, sunTimes.sunsetJD, RAHU_SEGMENT[weekday], tzIdentifier),
      yamagandam: segmentWindow(sunTimes.sunriseJD, sunTimes.sunsetJD, YAMA_SEGMENT[weekday], tzIdentifier),
      gulikaKalam: segmentWindow(sunTimes.sunriseJD, sunTimes.sunsetJD, GULIKA_SEGMENT[weekday], tzIdentifier),
      abhijit: sunTimes.solarNoonJD
        ? {
            start: fmtLocal(sunTimes.solarNoonJD - 24 / (24 * 60), tzIdentifier),
            end: fmtLocal(sunTimes.solarNoonJD + 24 / (24 * 60), tzIdentifier),
            range: `${fmtLocal(sunTimes.solarNoonJD - 24 / 1440, tzIdentifier)} – ${fmtLocal(sunTimes.solarNoonJD + 24 / 1440, tzIdentifier)}`,
          }
        : null,
    },
  };
}

module.exports = { computePanchangam };
