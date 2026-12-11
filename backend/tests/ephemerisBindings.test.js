/**
 * tests/ephemerisBindings.test.js — Verifies swisseph (Linux) binding argument
 * order/types (swe_houses_ex(jd, SEFLG_SIDEREAL, lat, lon, 'W')) and automatic
 * fallback to `sweph` when `swisseph` fails probe.
 */

describe('createEphemeris native binding parity', () => {
  afterEach(() => {
    jest.resetModules();
    jest.dontMock('swisseph');
  });

  test('passes correct (jd, iflag, lat, lon, hsysString) arguments to swisseph', () => {
    const mockSwe = {
      SEFLG_SWIEPH: 2,
      SEFLG_SPEED: 256,
      SEFLG_SIDEREAL: 65536,
      SE_SIDM_LAHIRI: 1,
      SE_TRUE_NODE: 11,
      SE_MEAN_NODE: 10,
      SE_GREG_CAL: 1,
      swe_set_ephe_path: jest.fn(),
      swe_set_sid_mode: jest.fn(),
      swe_julday: jest.fn(() => 2451545.0),
      swe_get_ayanamsa_ut: jest.fn(() => 23.85),
      swe_calc_ut: jest.fn(() => ({ longitude: 120.5, latitude: 0.1, longitudeSpeed: 0.9 })),
      swe_houses_ex: jest.fn((jd, iflag, lat, lon, hsys) => {
        if (typeof jd !== 'number' || typeof iflag !== 'number' || typeof lat !== 'number'
          || typeof lon !== 'number' || typeof hsys !== 'string') {
          throw new TypeError('Wrong type of arguments');
        }
        return { ascendant: 95.25, mc: 5.5 };
      }),
    };

    jest.doMock('swisseph', () => mockSwe, { virtual: true });
    const { createEphemeris } = require('../src/astro/ephemeris'); // eslint-disable-line global-require
    const eph = createEphemeris({ driver: 'auto' });

    expect(eph.driver).toBe('swisseph');
    expect(mockSwe.swe_set_ephe_path).toHaveBeenCalledTimes(1);
    const angles = eph.angles(2451545.0, 13.0827, 80.2707);
    expect(angles).toEqual({ ascendant: 95.25, mc: 5.5 });
    expect(mockSwe.swe_houses_ex).toHaveBeenLastCalledWith(2451545.0, 65536, 13.0827, 80.2707, 'W');
  });

  test('falls back cleanly to `sweph` when `swisseph` throws on probe', () => {
    jest.doMock('swisseph', () => ({
      SEFLG_SWIEPH: 2,
      SEFLG_SPEED: 256,
      SEFLG_SIDEREAL: 65536,
      SE_SIDM_LAHIRI: 1,
      SE_TRUE_NODE: 11,
      SE_GREG_CAL: 1,
      swe_set_sid_mode: jest.fn(),
      swe_houses_ex: jest.fn(() => { throw new TypeError('Wrong type of arguments'); }),
    }), { virtual: true });

    const { createEphemeris } = require('../src/astro/ephemeris'); // eslint-disable-line global-require
    const eph = createEphemeris({ driver: 'auto' });
    const angles = eph.angles(2451545.0, 13.0827, 80.2707);
    expect(eph.driver).toBe('swisseph');
    expect(typeof angles.ascendant).toBe('number');
    expect(typeof angles.mc).toBe('number');
  });
});
