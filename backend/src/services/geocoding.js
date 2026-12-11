/**
 * services/geocoding.js — Birth-Place Geocoding & IANA Timezone Resolution
 * ----------------------------------------------------------------------------
 * Resolves place names to { placeName, lat, lon, tzIdentifier }.
 * Uses a fast curated gazetteer first + Open-Meteo Geocoding API (reliable on
 * cloud hosts & includes exact IANA timezone) + OpenStreetMap Nominatim fallback,
 * never caching empty failure responses and never trusting client UTC offsets.
 */
const env = require('../config/env');
const { geocodeCache } = require('./astroCache');

const CITY_GAZETTEER = [
  { placeName: 'Chennai, Tamil Nadu, India', lat: 13.0827, lon: 80.2707, tzIdentifier: 'Asia/Kolkata' },
  { placeName: 'Coimbatore, Tamil Nadu, India', lat: 11.0168, lon: 76.9558, tzIdentifier: 'Asia/Kolkata' },
  { placeName: 'Madurai, Tamil Nadu, India', lat: 9.9252, lon: 78.1198, tzIdentifier: 'Asia/Kolkata' },
  { placeName: 'Salem, Tamil Nadu, India', lat: 11.6643, lon: 78.1460, tzIdentifier: 'Asia/Kolkata' },
  { placeName: 'Tiruchirappalli, Tamil Nadu, India', lat: 10.7905, lon: 78.7047, tzIdentifier: 'Asia/Kolkata' },
  { placeName: 'Erode, Tamil Nadu, India', lat: 11.3410, lon: 77.7172, tzIdentifier: 'Asia/Kolkata' },
  { placeName: 'Tiruppur, Tamil Nadu, India', lat: 11.1085, lon: 77.3411, tzIdentifier: 'Asia/Kolkata' },
  { placeName: 'Vellore, Tamil Nadu, India', lat: 12.9165, lon: 79.1325, tzIdentifier: 'Asia/Kolkata' },
  { placeName: 'Tirunelveli, Tamil Nadu, India', lat: 8.7139, lon: 77.7567, tzIdentifier: 'Asia/Kolkata' },
  { placeName: 'Thoothukudi, Tamil Nadu, India', lat: 8.7642, lon: 78.1348, tzIdentifier: 'Asia/Kolkata' },
  { placeName: 'Nagercoil, Tamil Nadu, India', lat: 8.1833, lon: 77.4119, tzIdentifier: 'Asia/Kolkata' },
  { placeName: 'Thanjavur, Tamil Nadu, India', lat: 10.7870, lon: 79.1378, tzIdentifier: 'Asia/Kolkata' },
  { placeName: 'Dindigul, Tamil Nadu, India', lat: 10.3624, lon: 77.9695, tzIdentifier: 'Asia/Kolkata' },
  { placeName: 'Hosur, Tamil Nadu, India', lat: 12.7409, lon: 77.8253, tzIdentifier: 'Asia/Kolkata' },
  { placeName: 'Kanchipuram, Tamil Nadu, India', lat: 12.8342, lon: 79.7036, tzIdentifier: 'Asia/Kolkata' },
  { placeName: 'Karur, Tamil Nadu, India', lat: 10.9601, lon: 78.0766, tzIdentifier: 'Asia/Kolkata' },
  { placeName: 'Cuddalore, Tamil Nadu, India', lat: 11.7480, lon: 79.7714, tzIdentifier: 'Asia/Kolkata' },
  { placeName: 'Kumbakonam, Tamil Nadu, India', lat: 10.9602, lon: 79.3845, tzIdentifier: 'Asia/Kolkata' },
  { placeName: 'Namakkal, Tamil Nadu, India', lat: 11.2189, lon: 78.1674, tzIdentifier: 'Asia/Kolkata' },
  { placeName: 'Dharmapuri, Tamil Nadu, India', lat: 12.1211, lon: 78.1582, tzIdentifier: 'Asia/Kolkata' },
  { placeName: 'Krishnagiri, Tamil Nadu, India', lat: 12.5186, lon: 78.2137, tzIdentifier: 'Asia/Kolkata' },
  { placeName: 'Puducherry, India', lat: 11.9416, lon: 79.8083, tzIdentifier: 'Asia/Kolkata' },
  { placeName: 'Bengaluru, Karnataka, India', lat: 12.9716, lon: 77.5946, tzIdentifier: 'Asia/Kolkata' },
  { placeName: 'Mysuru, Karnataka, India', lat: 12.2958, lon: 76.6394, tzIdentifier: 'Asia/Kolkata' },
  { placeName: 'Mumbai, Maharashtra, India', lat: 19.0760, lon: 72.8777, tzIdentifier: 'Asia/Kolkata' },
  { placeName: 'New Delhi, Delhi, India', lat: 28.6139, lon: 77.2090, tzIdentifier: 'Asia/Kolkata' },
  { placeName: 'Hyderabad, Telangana, India', lat: 17.3850, lon: 78.4867, tzIdentifier: 'Asia/Kolkata' },
  { placeName: 'Kolkata, West Bengal, India', lat: 22.5726, lon: 88.3639, tzIdentifier: 'Asia/Kolkata' },
  { placeName: 'Pune, Maharashtra, India', lat: 18.5204, lon: 73.8567, tzIdentifier: 'Asia/Kolkata' },
  { placeName: 'Ahmedabad, Gujarat, India', lat: 23.0225, lon: 72.5714, tzIdentifier: 'Asia/Kolkata' },
  { placeName: 'Surat, Gujarat, India', lat: 21.1702, lon: 72.8311, tzIdentifier: 'Asia/Kolkata' },
  { placeName: 'Jaipur, Rajasthan, India', lat: 26.9124, lon: 75.7873, tzIdentifier: 'Asia/Kolkata' },
  { placeName: 'Kochi, Kerala, India', lat: 9.9312, lon: 76.2673, tzIdentifier: 'Asia/Kolkata' },
  { placeName: 'Thiruvananthapuram, Kerala, India', lat: 8.5241, lon: 76.9366, tzIdentifier: 'Asia/Kolkata' },
  { placeName: 'Kozhikode, Kerala, India', lat: 11.2588, lon: 75.7804, tzIdentifier: 'Asia/Kolkata' },
  { placeName: 'Vijayawada, Andhra Pradesh, India', lat: 16.5062, lon: 80.6480, tzIdentifier: 'Asia/Kolkata' },
  { placeName: 'Visakhapatnam, Andhra Pradesh, India', lat: 17.6868, lon: 83.2185, tzIdentifier: 'Asia/Kolkata' },
  { placeName: 'Nagpur, Maharashtra, India', lat: 21.1458, lon: 79.0882, tzIdentifier: 'Asia/Kolkata' },
  { placeName: 'Indore, Madhya Pradesh, India', lat: 22.7196, lon: 75.8577, tzIdentifier: 'Asia/Kolkata' },
  { placeName: 'Varanasi, Uttar Pradesh, India', lat: 25.3176, lon: 82.9739, tzIdentifier: 'Asia/Kolkata' },
  { placeName: 'Lucknow, Uttar Pradesh, India', lat: 26.8467, lon: 80.9462, tzIdentifier: 'Asia/Kolkata' },
  { placeName: 'Chandigarh, India', lat: 30.7333, lon: 76.7794, tzIdentifier: 'Asia/Kolkata' },
  { placeName: 'Bhubaneswar, Odisha, India', lat: 20.2961, lon: 85.8245, tzIdentifier: 'Asia/Kolkata' },
  { placeName: 'Patna, Bihar, India', lat: 25.5941, lon: 85.1376, tzIdentifier: 'Asia/Kolkata' },
  { placeName: 'Guwahati, Assam, India', lat: 26.1445, lon: 91.7362, tzIdentifier: 'Asia/Kolkata' },
  { placeName: 'Colombo, Sri Lanka', lat: 6.9271, lon: 79.8612, tzIdentifier: 'Asia/Colombo' },
  { placeName: 'Jaffna, Sri Lanka', lat: 9.6615, lon: 80.0255, tzIdentifier: 'Asia/Colombo' },
  { placeName: 'Kuala Lumpur, Malaysia', lat: 3.1390, lon: 101.6869, tzIdentifier: 'Asia/Kuala_Lumpur' },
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
  my: 'Asia/Kuala_Lumpur',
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
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&timezone=auto&forecast_days=1`;
    const res = await fetch(url, { signal: AbortSignal.timeout(3000) });
    if (res.ok) {
      const data = await res.json();
      if (data?.timezone) return data.timezone;
    }
  } catch {
    // Fallback cleanly when offline or rate-limited
  }
  return inferTimezoneHeuristic(lat, lon, countryCode);
}

async function searchOpenMeteo(query) {
  try {
    const primaryTerm = String(query).split(',')[0].trim();
    if (primaryTerm.length < 2) return [];
    const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(primaryTerm)}&count=8&language=en&format=json`;
    const res = await fetch(url, { signal: AbortSignal.timeout(3500) });
    if (!res.ok) return [];
    const data = await res.json();
    const items = Array.isArray(data?.results) ? data.results : [];
    const tokens = query.toLowerCase().split(',').slice(1).map((t) => t.trim()).filter(Boolean);

    return items
      .map((item) => {
        const parts = [item.name, item.admin1, item.country].filter(Boolean);
        const placeName = [...new Set(parts)].join(', ');
        return {
          placeName,
          lat: Math.round(Number(item.latitude) * 10000) / 10000,
          lon: Math.round(Number(item.longitude) * 10000) / 10000,
          tzIdentifier: item.timezone || inferTimezoneHeuristic(Number(item.latitude), Number(item.longitude), item.country_code),
        };
      })
      .filter((r) => tokens.length === 0 || tokens.every((tok) => r.placeName.toLowerCase().includes(tok)));
  } catch {
    return [];
  }
}

async function searchNominatim(query) {
  try {
    const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=5&q=${encodeURIComponent(query)}`;
    const res = await fetch(url, {
      headers: { 'User-Agent': env.GEOCODE_USER_AGENT },
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return [];
    const items = await res.json();
    return Promise.all((Array.isArray(items) ? items : []).map(async (item) => {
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
  } catch {
    return [];
  }
}

function dedupePlaces(list) {
  const seen = new Set();
  const out = [];
  for (const item of list) {
    const key = `${String(item.placeName || '').toLowerCase()}|${Math.round((item.lat || 0) * 10)}|${Math.round((item.lon || 0) * 10)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item);
    if (out.length >= 6) break;
  }
  return out;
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

  const cached = geocodeCache.get(lower);
  if (Array.isArray(cached) && cached.length > 0) {
    return cached;
  }

  let online = await searchOpenMeteo(q);
  if (online.length < 3) {
    const nom = await searchNominatim(q);
    online = [...online, ...nom];
  }

  const merged = dedupePlaces([...localMatches, ...online]);
  if (merged.length > 0) {
    geocodeCache.set(lower, merged);
  }
  return merged;
}

module.exports = {
  searchPlaces,
  inferTimezoneHeuristic,
  lookupTimezoneOnline,
  CITY_GAZETTEER,
};
