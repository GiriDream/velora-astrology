/**
 * services/geocoding.js — Birth-Place Geocoding & IANA Timezone Resolution
 * ----------------------------------------------------------------------------
 * Resolves place names to { placeName, lat, lon, tzIdentifier }.
 * Uses a fast curated gazetteer first + live OpenStreetMap Nominatim lookup,
 * and resolves IANA timezone via country/coordinate mapping + optional Open-Meteo
 * timezone API (never trusting a client-supplied UTC offset).
 */
const env = require('../config/env');
const { geocodeCache } = require('./astroCache');

const CITY_GAZETTEER = [
  { placeName: 'Chennai, Tamil Nadu, India', lat: 13.0827, lon: 80.2707, tzIdentifier: 'Asia/Kolkata' },
  { placeName: 'Bengaluru, Karnataka, India', lat: 12.9716, lon: 77.5946, tzIdentifier: 'Asia/Kolkata' },
  { placeName: 'Mumbai, Maharashtra, India', lat: 19.0760, lon: 72.8777, tzIdentifier: 'Asia/Kolkata' },
  { placeName: 'New Delhi, Delhi, India', lat: 28.6139, lon: 77.2090, tzIdentifier: 'Asia/Kolkata' },
  { placeName: 'Hyderabad, Telangana, India', lat: 17.3850, lon: 78.4867, tzIdentifier: 'Asia/Kolkata' },
  { placeName: 'Kolkata, West Bengal, India', lat: 22.5726, lon: 88.3639, tzIdentifier: 'Asia/Kolkata' },
  { placeName: 'Pune, Maharashtra, India', lat: 18.5204, lon: 73.8567, tzIdentifier: 'Asia/Kolkata' },
  { placeName: 'Ahmedabad, Gujarat, India', lat: 23.0225, lon: 72.5714, tzIdentifier: 'Asia/Kolkata' },
  { placeName: 'Jaipur, Rajasthan, India', lat: 26.9124, lon: 75.7873, tzIdentifier: 'Asia/Kolkata' },
  { placeName: 'Kochi, Kerala, India', lat: 9.9312, lon: 76.2673, tzIdentifier: 'Asia/Kolkata' },
  { placeName: 'Thiruvananthapuram, Kerala, India', lat: 8.5241, lon: 76.9366, tzIdentifier: 'Asia/Kolkata' },
  { placeName: 'Coimbatore, Tamil Nadu, India', lat: 11.0168, lon: 76.9558, tzIdentifier: 'Asia/Kolkata' },
  { placeName: 'Madurai, Tamil Nadu, India', lat: 9.9252, lon: 78.1198, tzIdentifier: 'Asia/Kolkata' },
  { placeName: 'Varanasi, Uttar Pradesh, India', lat: 25.3176, lon: 82.9739, tzIdentifier: 'Asia/Kolkata' },
  { placeName: 'Lucknow, Uttar Pradesh, India', lat: 26.8467, lon: 80.9462, tzIdentifier: 'Asia/Kolkata' },
  { placeName: 'Chandigarh, India', lat: 30.7333, lon: 76.7794, tzIdentifier: 'Asia/Kolkata' },
  { placeName: 'Bhubaneswar, Odisha, India', lat: 20.2961, lon: 85.8245, tzIdentifier: 'Asia/Kolkata' },
  { placeName: 'New York, NY, USA', lat: 40.7128, lon: -74.0060, tzIdentifier: 'America/New_York' },
  { placeName: 'San Francisco, CA, USA', lat: 37.7749, lon: -122.4194, tzIdentifier: 'America/Los_Angeles' },
  { placeName: 'Chicago, IL, USA', lat: 41.8781, lon: -87.6298, tzIdentifier: 'America/Chicago' },
  { placeName: 'London, United Kingdom', lat: 51.5074, lon: -0.1278, tzIdentifier: 'Europe/London' },
  { placeName: 'Toronto, ON, Canada', lat: 43.6532, lon: -79.3832, tzIdentifier: 'America/Toronto' },
  { placeName: 'Singapore', lat: 1.3521, lon: 103.8198, tzIdentifier: 'Asia/Singapore' },
  { placeName: 'Dubai, UAE', lat: 25.2048, lon: 55.2708, tzIdentifier: 'Asia/Dubai' },
  { placeName: 'Sydney, Australia', lat: -33.8688, lon: 151.2093, tzIdentifier: 'Australia/Sydney' },
  { placeName: 'Tokyo, Japan', lat: 35.6762, lon: 139.6503, tzIdentifier: 'Asia/Tokyo' },
];

const COUNTRY_TZ_FALLBACK = {
  in: 'Asia/Kolkata',
  gb: 'Europe/London',
  uk: 'Europe/London',
  sg: 'Asia/Singapore',
  ae: 'Asia/Dubai',
  jp: 'Asia/Tokyo',
  np: 'Asia/Kathmandu',
  lk: 'Asia/Colombo',
  bd: 'Asia/Dhaka',
  pk: 'Asia/Karachi',
  de: 'Europe/Berlin',
  fr: 'Europe/Paris',
};

function inferTimezoneHeuristic(lat, lon, countryCode = '') {
  const cc = String(countryCode).toLowerCase();
  if (COUNTRY_TZ_FALLBACK[cc]) return COUNTRY_TZ_FALLBACK[cc];
  // India bounding box fallback
  if (lat >= 6 && lat <= 37 && lon >= 68 && lon <= 97.5) return 'Asia/Kolkata';
  // US continental rough bands
  if (lat >= 24 && lat <= 50 && lon >= -125 && lon <= -66) {
    if (lon > -85) return 'America/New_York';
    if (lon > -102) return 'America/Chicago';
    if (lon > -115) return 'America/Denver';
    return 'America/Los_Angeles';
  }
  const offsetHours = Math.round(lon / 15);
  if (offsetHours === 0) return 'UTC';
  // Etc/GMT sign convention is inverted (Etc/GMT-5 = UTC+5)
  const sign = offsetHours > 0 ? '-' : '+';
  return `Etc/GMT${sign}${Math.abs(offsetHours)}`;
}

async function lookupTimezoneOnline(lat, lon, countryCode) {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&timezone=auto&forecast_days=1`;
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    if (res.ok) {
      const data = await res.json();
      if (data?.timezone) return data.timezone;
    }
  } catch {
    // Fallback cleanly when offline or rate-limited
  }
  return inferTimezoneHeuristic(lat, lon, countryCode);
}

/**
 * Search places by query string. Returns up to 6 normalized candidates.
 */
async function searchPlaces(query) {
  const q = String(query || '').trim();
  if (q.length < 2) return [];

  const lower = q.toLowerCase();
  const localMatches = CITY_GAZETTEER.filter((c) => c.placeName.toLowerCase().includes(lower));
  if (localMatches.length >= 3 || env.NODE_ENV === 'test') {
    return localMatches.slice(0, 6);
  }

  return geocodeCache.getOrLoad(lower, async () => {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 4000);
      const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=5&q=${encodeURIComponent(q)}`;
      const res = await fetch(url, {
        headers: { 'User-Agent': env.GEOCODE_USER_AGENT },
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (res.ok) {
        const items = await res.json();
        const online = await Promise.all(items.map(async (item) => {
          const lat = Number(item.lat);
          const lon = Number(item.lon);
          const cc = item.address?.country_code || '';
          const tzIdentifier = await lookupTimezoneOnline(lat, lon, cc);
          return {
            placeName: item.display_name,
            lat: Math.round(lat * 10000) / 10000,
            lon: Math.round(lon * 10000) / 10000,
            tzIdentifier,
          };
        }));
        const merged = [...localMatches, ...online];
        return merged.slice(0, 6);
      }
    } catch {
      // Fallback to local gazetteer
    }

    return localMatches.slice(0, 6);
  });
}

module.exports = {
  searchPlaces,
  inferTimezoneHeuristic,
  lookupTimezoneOnline,
  CITY_GAZETTEER,
};
