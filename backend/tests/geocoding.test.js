/**
 * tests/geocoding.test.js — Verifies place-of-birth autocomplete for Tamil Nadu / global cities,
 * Open-Meteo fallback, and non-caching of transient empty failures.
 */
const request = require('supertest');
const app = require('../src/app');
const { geocodeCache } = require('../src/services/astroCache');

describe('Place of birth geocoding autocomplete', () => {
  beforeEach(() => {
    geocodeCache.clear();
  });

  test('returns Salem, Tamil Nadu, India immediately when searching salem', async () => {
    const res = await request(app).get('/api/geocode/search?q=salem');
    expect(res.status).toBe(200);
    expect(res.body.results.length).toBeGreaterThanOrEqual(1);
    expect(res.body.results[0]).toMatchObject({
      placeName: 'Salem, Tamil Nadu, India',
      tzIdentifier: 'Asia/Kolkata',
    });
  });

  test('does not cache empty results when upstream geocoders fail in production/dev', async () => {
    const origFetch = global.fetch;
    const env = require('../src/config/env'); // eslint-disable-line global-require
    const prevEnv = env.NODE_ENV;
    env.NODE_ENV = 'production';
    global.fetch = jest.fn(async () => ({ ok: false, status: 503 }));

    try {
      const { searchPlaces } = require('../src/services/geocoding'); // eslint-disable-line global-require
      const empty = await searchPlaces('SomeSmallVillageXYZ');
      expect(empty).toEqual([]);
      expect(geocodeCache.get('somesmallvillagexyz')).toBeUndefined();

      global.fetch = jest.fn(async (url) => {
        if (String(url).includes('geocoding-api.open-meteo.com')) {
          return {
            ok: true,
            json: async () => ({
              results: [{
                name: 'Ooty',
                admin1: 'Tamil Nadu',
                country: 'India',
                country_code: 'IN',
                latitude: 11.4102,
                longitude: 76.6950,
                timezone: 'Asia/Kolkata',
              }],
            }),
          };
        }
        return { ok: false, status: 403 };
      });

      const found = await searchPlaces('Ooty');
      expect(found[0]).toMatchObject({
        placeName: 'Ooty, Tamil Nadu, India',
        tzIdentifier: 'Asia/Kolkata',
      });
    } finally {
      env.NODE_ENV = prevEnv;
      global.fetch = origFetch;
    }
  });
});
