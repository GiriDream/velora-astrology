/**
 * marriageType.test.js: love vs arranged marriage tendency (rule-based, transparent).
 */
const { analyzeMarriageType } = require('../src/astro/marriageType');
const { computeNatalKundli } = require('../src/astro');

const NAMES = ['Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn', 'Rahu', 'Ketu'];

/** Build a minimal D1-like chart. Baseline has no love/arranged indicator at all. */
function makeChart({ place = {}, lords = {}, aspected = {}, dignity = {} } = {}) {
  // Every key planet sits in a "neutral" house (3, 6, 8, 10, 12 are ruled by Ketu here) so that no pair of
  // relevant lords is linked by conjunction, aspect or placement.
  const basePlace = { Sun: 3, Moon: 6, Mars: 3, Mercury: 3, Jupiter: 12, Venus: 8, Saturn: 10, Rahu: 9, Ketu: 6 };
  const baseLords = { 1: 'Sun', 2: 'Moon', 3: 'Ketu', 4: 'Mercury', 5: 'Jupiter', 6: 'Ketu', 7: 'Saturn', 8: 'Ketu', 9: 'Mars', 10: 'Ketu', 11: 'Venus', 12: 'Ketu' };
  const pl = { ...basePlace, ...place };
  const houseLords = { ...baseLords, ...lords };
  const planets = Object.fromEntries(NAMES.map((n) => [n, { name: n, house: pl[n], dignity: dignity[n] || 'other' }]));
  const houses = Array.from({ length: 12 }, (_, i) => ({ house: i + 1, aspectedBy: aspected[i + 1] || [], planets: [] }));
  const aspectsOn = Object.fromEntries(NAMES.map((n) => [n, []]));
  return { planets, houses, houseLords, aspectsOn, divisional: {} };
}

const ids = (r) => r.factors.map((f) => f.id);

describe('Love vs Arranged marriage tendency', () => {
  test('a chart with no indicators is an even 50/50 with low evidence', () => {
    const r = analyzeMarriageType(makeChart());
    expect(r.factors).toEqual([]);
    expect(r.lovePercent).toBe(50);
    expect(r.arrangedPercent).toBe(50);
    expect(r.evidenceLevel).toBe('low');
  });

  test('5th-7th lord link + Venus-Mars + Rahu on 7th lean towards love marriage', () => {
    const r = analyzeMarriageType(makeChart({
      place: { Jupiter: 5, Saturn: 5, Venus: 4, Mars: 4, Rahu: 7 }, // 5th lord Jupiter & 7th lord Saturn conjunct in 5; Venus+Mars conjunct
    }));
    expect(ids(r)).toEqual(expect.arrayContaining(['L_5_7', 'L_VENUS_MARS', 'L_RAHU_AXIS']));
    expect(r.lovePercent).toBeGreaterThanOrEqual(65);
    expect(r.verdict).toMatch(/love marriage/i);
  });

  test('Jupiter on 7th + 7th lord in 9th + Saturn aspect lean towards arranged marriage', () => {
    const r = analyzeMarriageType(makeChart({
      place: { Jupiter: 7, Saturn: 9, Rahu: 3 }, // 7th lord Saturn placed in the 9th, Jupiter in the 7th
      lords: { 5: 'Moon' },             // keep the 5th lord away from the 7th house (that would be a love sign)
      aspected: { 7: ['Saturn'] },
    }));
    expect(ids(r)).toEqual(expect.arrayContaining(['A_JUPITER_7', 'A_7LORD_FAMILY_HOUSE', 'A_SATURN_7']));
    expect(r.arrangedPercent).toBeGreaterThanOrEqual(65);
    expect(r.verdict).toMatch(/arranged/i);
  });

  test('conflicting indicators give a mixed (love-cum-arranged) verdict', () => {
    const r = analyzeMarriageType(makeChart({
      place: { Jupiter: 5, Saturn: 5 },       // 5th-7th link (love, 3.5)
      aspected: { 7: ['Jupiter'] },           // Jupiter aspects 7th (arranged)
    }));
    expect(r.lovePercent + r.arrangedPercent).toBe(100);
    expect(r.lovePercent).toBeGreaterThan(35);
    expect(r.lovePercent).toBeLessThan(65);
    expect(r.verdict).toMatch(/mixed/i);
  });

  test('percentages always sum to 100 and never claim certainty (5..95)', () => {
    const extremeLove = analyzeMarriageType(makeChart({
      place: { Jupiter: 5, Saturn: 5, Venus: 5, Mars: 5, Rahu: 5, Moon: 5 }, aspected: { 5: ['Mars'], 7: ['Mars'] },
    }));
    expect(extremeLove.lovePercent + extremeLove.arrangedPercent).toBe(100);
    expect(extremeLove.lovePercent).toBeLessThanOrEqual(95);
    expect(extremeLove.lovePercent).toBeGreaterThan(65);
    const extremeArranged = analyzeMarriageType(makeChart({
      place: { Jupiter: 7, Saturn: 9, Rahu: 3 }, lords: { 5: 'Moon' }, aspected: { 7: ['Saturn', 'Venus', 'Moon', 'Mercury'] }, dignity: { Jupiter: 'exalted' },
    }));
    expect(extremeArranged.arrangedPercent).toBeLessThanOrEqual(95);
    expect(extremeArranged.lovePercent).toBeGreaterThanOrEqual(5);
    expect(extremeArranged.arrangedPercent).toBeGreaterThan(80);
  });

  test('every factor is explainable: has side, weight, label and chart evidence', () => {
    const r = analyzeMarriageType(makeChart({ place: { Jupiter: 5, Saturn: 5, Rahu: 7 } }));
    r.factors.forEach((f) => {
      expect(['love', 'arranged']).toContain(f.side);
      expect(f.weight).toBeGreaterThan(0);
      expect(f.label.length).toBeGreaterThan(5);
      expect(f.evidence.length).toBeGreaterThan(5);
    });
    expect(r.disclaimer).toMatch(/not a guarantee/i);
    expect(r.disclaimer).toMatch(/100% accurate/i);
  });

  test('works on a real computed chart, is deterministic and is part of the marriage pillar', () => {
    const input = {
      name: 'Priya', gender: 'female', dateLocal: '1994-04-12', timeLocal: '11:20',
      placeName: 'Chennai, India', lat: 13.0827, lon: 80.2707, tzIdentifier: 'Asia/Kolkata',
    };
    const a = computeNatalKundli(input);
    const b = computeNatalKundli(input);
    const t = a.predictions.lifePillars.marriage.marriageType;
    expect(t.lovePercent + t.arrangedPercent).toBe(100);
    expect(t.methodVersion).toBe('marriage-type-1.0');
    expect(t).toEqual(b.predictions.lifePillars.marriage.marriageType);
    expect(t).toEqual(analyzeMarriageType(a.chart));
  });
});
