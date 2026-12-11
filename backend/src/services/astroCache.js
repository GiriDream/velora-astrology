/**
 * services/astroCache.js — Centralized domain caches for Kundli, Predictions,
 * Horoscope Readings, Forecasts, Panchangam, and Geocoding.
 */
const { TtlCache } = require('../utils/cache');

const profileListCache = new TtlCache({ defaultTtlMs: 2 * 60_000, maxEntries: 500 });
const profileCache = new TtlCache({ defaultTtlMs: 5 * 60_000, maxEntries: 500 });
const predictionCache = new TtlCache({ defaultTtlMs: 5 * 60_000, maxEntries: 500 });
const horoscopeCache = new TtlCache({ defaultTtlMs: 10 * 60_000, maxEntries: 500 });
const forecastCache = new TtlCache({ defaultTtlMs: 10 * 60_000, maxEntries: 1000 });
const transitCache = new TtlCache({ defaultTtlMs: 10 * 60_000, maxEntries: 500 });
const panchangamCache = new TtlCache({ defaultTtlMs: 6 * 60 * 60_000, maxEntries: 1000 });
const geocodeCache = new TtlCache({ defaultTtlMs: 24 * 60 * 60_000, maxEntries: 500 });

function invalidateProfileCaches(userId, profileId) {
  const uid = String(userId);
  const pid = String(profileId);
  profileListCache.del(uid);
  profileCache.del(`${uid}:${pid}`);
  predictionCache.del(`${uid}:${pid}`);
  horoscopeCache.delPrefix(`${uid}:${pid}:`);
  forecastCache.delPrefix(`${uid}:${pid}:`);
  transitCache.delPrefix(`${uid}:${pid}:`);
}

function invalidateUserCaches(userId) {
  const uid = String(userId);
  profileListCache.del(uid);
  profileCache.delPrefix(`${uid}:`);
  predictionCache.delPrefix(`${uid}:`);
  horoscopeCache.delPrefix(`${uid}:`);
  forecastCache.delPrefix(`${uid}:`);
  transitCache.delPrefix(`${uid}:`);
}

module.exports = {
  profileListCache,
  profileCache,
  predictionCache,
  horoscopeCache,
  forecastCache,
  transitCache,
  panchangamCache,
  geocodeCache,
  invalidateProfileCaches,
  invalidateUserCaches,
};
