/**
 * astro/ashtakavarga.js — Bhinnashtakavarga (BAV) & Sarvashtakavarga (SAV)
 * ----------------------------------------------------------------------------
 * Classical BPHS bindu tables. For every one of the 7 planets, each of the 8
 * contributors (Sun, Moon, Mars, Mercury, Jupiter, Venus, Saturn, Lagna) gives
 * a bindu to the signs lying in the listed houses COUNTED FROM the contributor's
 * own natal sign.
 *
 * Integrity check (enforced in tests): BAV totals are
 *   Sun 48, Moon 49, Mars 39, Mercury 54, Jupiter 56, Venus 52, Saturn 39
 * and SAV total = 337.
 *
 * Used for Gochara accuracy: a Jupiter/Saturn transit through a sign is judged
 * not only by its house from the Moon but by how many bindus that sign holds.
 */

// BAV[target][contributor] = list of houses (1-12) from the contributor that receive a bindu
const BAV_TABLE = {
  Sun: {
    Sun: [1, 2, 4, 7, 8, 9, 10, 11], Moon: [3, 6, 10, 11], Mars: [1, 2, 4, 7, 8, 9, 10, 11],
    Mercury: [3, 5, 6, 9, 10, 11, 12], Jupiter: [5, 6, 9, 11], Venus: [6, 7, 12],
    Saturn: [1, 2, 4, 7, 8, 9, 10, 11], Lagna: [3, 4, 6, 10, 11, 12],
  },
  Moon: {
    Sun: [3, 6, 7, 8, 10, 11], Moon: [1, 3, 6, 7, 10, 11], Mars: [2, 3, 5, 6, 9, 10, 11],
    Mercury: [1, 3, 4, 5, 7, 8, 10, 11], Jupiter: [1, 4, 7, 8, 10, 11, 12], Venus: [3, 4, 5, 7, 9, 10, 11],
    Saturn: [3, 5, 6, 11], Lagna: [3, 6, 10, 11],
  },
  Mars: {
    Sun: [3, 5, 6, 10, 11], Moon: [3, 6, 11], Mars: [1, 2, 4, 7, 8, 10, 11],
    Mercury: [3, 5, 6, 11], Jupiter: [6, 10, 11, 12], Venus: [6, 8, 11, 12],
    Saturn: [1, 4, 7, 8, 9, 10, 11], Lagna: [1, 3, 6, 10, 11],
  },
  Mercury: {
    Sun: [5, 6, 9, 11, 12], Moon: [2, 4, 6, 8, 10, 11], Mars: [1, 2, 4, 7, 8, 9, 10, 11],
    Mercury: [1, 3, 5, 6, 9, 10, 11, 12], Jupiter: [6, 8, 11, 12], Venus: [1, 2, 3, 4, 5, 8, 9, 11],
    Saturn: [1, 2, 4, 7, 8, 9, 10, 11], Lagna: [1, 2, 4, 6, 8, 10, 11],
  },
  Jupiter: {
    Sun: [1, 2, 3, 4, 7, 8, 9, 10, 11], Moon: [2, 5, 7, 9, 11], Mars: [1, 2, 4, 7, 8, 10, 11],
    Mercury: [1, 2, 4, 5, 6, 9, 10, 11], Jupiter: [1, 2, 3, 4, 7, 8, 10, 11], Venus: [2, 5, 6, 9, 10, 11],
    Saturn: [3, 5, 6, 12], Lagna: [1, 2, 4, 5, 6, 7, 9, 10, 11],
  },
  Venus: {
    Sun: [8, 11, 12], Moon: [1, 2, 3, 4, 5, 8, 9, 11, 12], Mars: [3, 5, 6, 9, 11, 12],
    Mercury: [3, 5, 6, 9, 11], Jupiter: [5, 8, 9, 10, 11], Venus: [1, 2, 3, 4, 5, 8, 9, 10, 11],
    Saturn: [3, 4, 5, 8, 9, 10, 11], Lagna: [1, 2, 3, 4, 5, 8, 9, 11],
  },
  Saturn: {
    Sun: [1, 2, 4, 7, 8, 10, 11], Moon: [3, 6, 11], Mars: [3, 5, 6, 10, 11, 12],
    Mercury: [6, 8, 9, 10, 11, 12], Jupiter: [5, 6, 11, 12], Venus: [6, 11, 12],
    Saturn: [3, 5, 6, 11], Lagna: [1, 3, 4, 6, 10, 11],
  },
};

const AV_PLANETS = Object.keys(BAV_TABLE);
const CONTRIBUTORS = ['Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn', 'Lagna'];
const EXPECTED_TOTALS = { Sun: 48, Moon: 49, Mars: 39, Mercury: 54, Jupiter: 56, Venus: 52, Saturn: 39 };

/**
 * @param {{planets:Object, lagna:{sign:number}}} chart  D1 chart (sign indexes 0..11)
 * @returns {{bav:Object<string,number[]>, sav:number[], totals:Object, savTotal:number}}
 */
function computeAshtakavarga(chart) {
  const natalSign = (who) => (who === 'Lagna' ? chart.lagna.sign : chart.planets[who].sign);
  const bav = {};
  const totals = {};
  const sav = new Array(12).fill(0);

  for (const target of AV_PLANETS) {
    const row = new Array(12).fill(0);
    for (const src of CONTRIBUTORS) {
      const from = natalSign(src);
      for (const house of BAV_TABLE[target][src]) {
        row[(from + house - 1) % 12] += 1;
      }
    }
    bav[target] = row;
    totals[target] = row.reduce((a, b) => a + b, 0);
    row.forEach((v, i) => { sav[i] += v; });
  }
  return { bav, sav, totals, savTotal: sav.reduce((a, b) => a + b, 0) };
}

// Average bindus per sign (total / 12) used to normalise transit scoring
const BAV_AVERAGE = Object.fromEntries(Object.entries(EXPECTED_TOTALS).map(([k, v]) => [k, v / 12]));
const SAV_AVERAGE = 337 / 12;

/**
 * Normalised [-1, 1] favourability of a planet transiting `sign`:
 * 60 % its own BAV bindus in that sign, 40 % the SAV bindus of the sign.
 */
function transitBinduFactor(av, planet, sign) {
  const b = av.bav[planet]?.[sign];
  if (b == null) return 0;
  const bavF = (b - BAV_AVERAGE[planet]) / BAV_AVERAGE[planet];
  const savF = (av.sav[sign] - SAV_AVERAGE) / SAV_AVERAGE;
  return Math.max(-1, Math.min(1, 0.6 * bavF + 0.4 * savF * 1.6));
}

module.exports = {
  BAV_TABLE, AV_PLANETS, EXPECTED_TOTALS, computeAshtakavarga, transitBinduFactor,
};
