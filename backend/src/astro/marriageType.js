/**
 * astro/marriageType.js: "Love vs Arranged Marriage" tendency analysis.
 *
 * IMPORTANT: this is a transparent, rule-based *tendency* score built from classical Parashari
 * indicators. It is NOT a prediction and cannot be "100% accurate": there is no agreed ground truth in
 * astrology, schools differ on which indicators matter, and real marriages are shaped by family,
 * culture and choices. Every percentage can be traced to the listed factors (no AI, no randomness).
 *
 * Love-marriage indicators: 5th (romance) <-> 7th (marriage) link, Venus-Mars / Venus-Rahu / Moon-Venus
 *   contact, Rahu on the 5th/7th axis, 11th (fulfilment of desire) link, Mars on 5th/7th, navamsa 5th-7th link.
 * Arranged-marriage indicators: Jupiter on the 7th house / 7th lord (elders' blessing), 7th lord linked to
 *   2nd / 4th / 9th (family) lords or placed there, Saturn on the 7th (traditional, mature), benefics on
 *   the 7th, strong Jupiter, navamsa 7th lord tied to Jupiter or family houses.
 */

const METHOD_VERSION = 'marriage-type-1.0';
const NATURAL_BENEFICS = ['Venus', 'Mercury', 'Moon'];
const STRONG_DIGNITIES = ['exalted', 'own', 'moolatrikona'];
const PRIOR = 1; // equal prior on each side so a single weak factor can't swing to 0/100

const round1 = (n) => Math.round(n * 10) / 10;

/** Build small helper functions over a D1-like or D9-like chart. */
function makeView(planets, houses, houseLords, aspectsOn) {
  const houseOf = (p) => planets[p]?.house;
  const lordOfHouse = (n) => houseLords[n] || houseLords[String(n)];
  const housesRuledBy = (p) => Object.keys(houseLords)
    .filter((n) => houseLords[n] === p).map(Number);

  const aspects = (from, to) => Boolean(aspectsOn?.[to]?.includes(from));

  /** How strongly planet p influences house n: 3 = occupies, 2 = aspects, 0 = none. */
  const influence = (p, n) => {
    if (houseOf(p) === n) return 3;
    if (houses[n - 1]?.aspectedBy?.includes(p)) return 2;
    return 0;
  };

  /**
   * Strongest classical link between two planets.
   * { strength: 3 | 2.5 | 2, kind } or null. `placement` (a sits in a house ruled by b) only for house lords.
   */
  function link(a, b, { placement = true } = {}) {
    if (!a || !b || !planets[a] || !planets[b]) return null;
    if (a === b) return { strength: 3, kind: 'same planet rules both' };
    if (houseOf(a) === houseOf(b)) return { strength: 3, kind: `conjunction in house ${houseOf(a)}` };
    if (placement) {
      const aInB = housesRuledBy(b).includes(houseOf(a));
      const bInA = housesRuledBy(a).includes(houseOf(b));
      if (aInB && bInA) return { strength: 3, kind: 'exchange (parivartana)' };
      if (aInB) return { strength: 3, kind: `${a} placed in house ${houseOf(a)} ruled by ${b}` };
      if (bInA) return { strength: 3, kind: `${b} placed in house ${houseOf(b)} ruled by ${a}` };
    }
    if (aspects(a, b) && aspects(b, a)) return { strength: 2.5, kind: 'mutual aspect' };
    if (aspects(a, b) || aspects(b, a)) return { strength: 2, kind: 'aspect' };
    return null;
  }

  const best = (...links) => links.filter(Boolean).sort((x, y) => y.strength - x.strength)[0] || null;
  return { houseOf, lordOfHouse, influence, link, best, planets };
}

function analyzeMarriageType(chart) {
  const v = makeView(chart.planets, chart.houses, chart.houseLords, chart.aspectsOn);
  const d9 = chart.divisional?.D9;
  const v9 = d9 ? makeView(d9.planets, d9.houses, d9.houseLords, null) : null;

  const L = (n) => v.lordOfHouse(n);
  const [l1, l2, l4, l5, l7, l9, l11] = [1, 2, 4, 5, 7, 9, 11].map(L);

  const factors = [];
  const add = (side, id, label, weight, evidence) => {
    if (weight > 0) factors.push({ side, id, label, weight: round1(weight), evidence });
  };
  const scaled = (base, strength) => base * (strength / 3);

  // ---------------- LOVE-MARRIAGE INDICATORS ----------------
  const l57 = v.link(l5, l7);
  if (l57) add('love', 'L_5_7', '5th lord linked with 7th lord (romance becomes marriage)',
    scaled(3.5, l57.strength), `5th lord ${l5} and 7th lord ${l7}: ${l57.kind}`);

  const venusMars = v.link('Venus', 'Mars', { placement: false });
  if (venusMars) add('love', 'L_VENUS_MARS', 'Venus linked with Mars (attraction, passion)',
    scaled(2, venusMars.strength), `Venus and Mars: ${venusMars.kind}`);

  const venusRahu = v.link('Venus', 'Rahu', { placement: false });
  if (venusRahu) add('love', 'L_VENUS_RAHU', 'Venus linked with Rahu (unconventional or self-chosen bond)',
    scaled(2, venusRahu.strength), `Venus and Rahu: ${venusRahu.kind}`);

  const rahuAxis = Math.max(v.influence('Rahu', 5), v.influence('Rahu', 7), v.influence('Ketu', 5), v.influence('Ketu', 7));
  if (rahuAxis) add('love', 'L_RAHU_AXIS', 'Rahu/Ketu on the 5th or 7th house',
    rahuAxis === 3 ? 2 : 1, rahuAxis === 3 ? 'Rahu or Ketu occupies the 5th or 7th house' : 'Rahu or Ketu aspects the 5th or 7th house');

  const rahu7L = v.link('Rahu', l7, { placement: false });
  if (rahu7L) add('love', 'L_RAHU_7LORD', '7th lord connected with Rahu',
    scaled(1.5, rahu7L.strength), `Rahu and 7th lord ${l7}: ${rahu7L.kind}`);

  const venus57 = Math.max(v.houseOf('Venus') === 5 ? 3 : 0, v.houseOf('Venus') === 7 ? 3 : 0);
  if (venus57) add('love', 'L_VENUS_5_7', 'Venus placed in the 5th or 7th house', 1.5, `Venus in house ${v.houseOf('Venus')}`);

  const moonVenus = v.link('Moon', 'Venus', { placement: false });
  if (moonVenus) add('love', 'L_MOON_VENUS', 'Moon linked with Venus (emotional rapport)',
    scaled(1, moonVenus.strength), `Moon and Venus: ${moonVenus.kind}`);

  const l11x = v.best(v.link(l11, l5), v.link(l11, l7));
  if (l11x) add('love', 'L_11_LINK', '11th lord (fulfilment of desires) linked with 5th/7th lord',
    scaled(1.5, l11x.strength), `11th lord ${l11} with 5th/7th lord: ${l11x.kind}`);

  const marsInfl = Math.max(v.influence('Mars', 5), v.influence('Mars', 7));
  if (marsInfl) add('love', 'L_MARS_5_7', 'Mars influences the 5th or 7th house (impulsive, self-driven choice)',
    scaled(1.2, marsInfl), marsInfl === 3 ? 'Mars occupies the 5th or 7th house' : 'Mars aspects the 5th or 7th house');

  const l1x = v.best(v.link(l1, l5), v.link(l1, l7));
  if (l1x) add('love', 'L_LAGNA_LINK', 'Ascendant lord linked with 5th/7th lord (partner chosen by self)',
    scaled(1, l1x.strength), `Ascendant lord ${l1} with 5th/7th lord: ${l1x.kind}`);

  if (v9) {
    const d9l5 = v9.lordOfHouse(5);
    const d9l7 = v9.lordOfHouse(7);
    const d957 = v9.link(d9l5, d9l7);
    if (d957) add('love', 'L_D9_5_7', 'Navamsa (D9): 5th lord linked with 7th lord',
      scaled(1.5, d957.strength), `D9 5th lord ${d9l5} and 7th lord ${d9l7}: ${d957.kind}`);
  }

  // ---------------- ARRANGED-MARRIAGE INDICATORS ----------------
  const jup7 = v.influence('Jupiter', 7);
  if (jup7) add('arranged', 'A_JUPITER_7', "Jupiter occupies/aspects the 7th house (elders' blessing, traditional match)",
    scaled(2.5, jup7), jup7 === 3 ? 'Jupiter occupies the 7th house' : 'Jupiter aspects the 7th house');

  if (l7 === 'Jupiter') add('arranged', 'A_JUPITER_7LORD', 'Jupiter is the 7th lord', 1.5, '7th lord is Jupiter (guided, dharmic alliance)');
  else {
    const jl7 = v.link('Jupiter', l7, { placement: false });
    if (jl7) add('arranged', 'A_JUPITER_7LORD', '7th lord connected with Jupiter', scaled(2, jl7.strength), `Jupiter and 7th lord ${l7}: ${jl7.kind}`);
  }

  // family houses: 2nd (family), 4th (home/mother), 9th (father/elders)
  let familyTotal = 0;
  [['2nd', l2], ['4th', l4], ['9th', l9]].forEach(([name, lord]) => {
    if (lord === l7) return; // same planet: already counted elsewhere
    const lk = v.link(l7, lord);
    if (lk) {
      const w = scaled(1.5, lk.strength);
      familyTotal += w;
      add('arranged', `A_FAMILY_${name}`, `7th lord linked with ${name} lord (family involvement)`, w, `7th lord ${l7} and ${name} lord ${lord}: ${lk.kind}`);
    }
  });
  // cap combined family influence so it cannot dominate
  if (familyTotal > 3.5) {
    const scale = 3.5 / familyTotal;
    factors.filter((f) => f.id.startsWith('A_FAMILY_')).forEach((f) => { f.weight = round1(f.weight * scale); });
  }

  const l7House = v.houseOf(l7);
  if ([2, 4, 9].includes(l7House)) add('arranged', 'A_7LORD_FAMILY_HOUSE', '7th lord placed in the 2nd, 4th or 9th house', 1.5, `7th lord ${l7} in house ${l7House}`);

  const sat7 = v.influence('Saturn', 7);
  if (sat7) add('arranged', 'A_SATURN_7', 'Saturn influences the 7th house (conventional, mature, family-arranged)',
    scaled(1.5, sat7), sat7 === 3 ? 'Saturn occupies the 7th house' : 'Saturn aspects the 7th house');

  const satVenus = v.link('Saturn', 'Venus', { placement: false });
  if (satVenus) add('arranged', 'A_SATURN_VENUS', 'Saturn linked with Venus (duty-bound, traditional bonding)',
    scaled(1, satVenus.strength), `Saturn and Venus: ${satVenus.kind}`);

  const beneficsOn7 = NATURAL_BENEFICS.filter((p) => v.influence(p, 7) > 0);
  if (beneficsOn7.length >= 2) add('arranged', 'A_BENEFICS_7', 'Several benefics support the 7th house', 1, `${beneficsOn7.join(', ')} influence the 7th house`);

  const jup = chart.planets.Jupiter;
  if (jup && (STRONG_DIGNITIES.includes(jup.dignity) || [1, 4, 7, 10].includes(jup.house))) {
    add('arranged', 'A_JUPITER_STRONG', 'Jupiter (marriage and family significator) is strong', 1,
      STRONG_DIGNITIES.includes(jup.dignity) ? `Jupiter is ${jup.dignity}` : `Jupiter in kendra house ${jup.house}`);
  }

  if (v9) {
    const d9l7 = v9.lordOfHouse(7);
    const d9jup = v9.link('Jupiter', d9l7, { placement: false });
    const d9house = v9.houseOf(d9l7);
    if (d9jup || [2, 4, 9].includes(d9house)) {
      add('arranged', 'A_D9_FAMILY', 'Navamsa (D9) 7th lord tied to Jupiter or family houses', 1,
        d9jup ? `D9 7th lord ${d9l7} with Jupiter: ${d9jup.kind}` : `D9 7th lord ${d9l7} in D9 house ${d9house}`);
    }
  }

  // ---------------- SCORE -> PERCENT ----------------
  const sum = (side) => round1(factors.filter((f) => f.side === side).reduce((s, f) => s + f.weight, 0));
  const love = sum('love');
  const arranged = sum('arranged');

  let lovePercent = Math.round(((love + PRIOR) / (love + arranged + 2 * PRIOR)) * 100);
  lovePercent = Math.min(95, Math.max(5, lovePercent)); // never claim certainty
  const arrangedPercent = 100 - lovePercent;

  const gap = Math.abs(lovePercent - arrangedPercent);
  let verdict;
  if (lovePercent >= 65) verdict = 'Leans towards a love marriage';
  else if (lovePercent <= 35) verdict = 'Leans towards an arranged marriage';
  else verdict = 'Mixed: love-cum-arranged (a self-known partner introduced or approved by family)';
  const strength = gap >= 40 ? 'strong' : gap >= 20 ? 'moderate' : 'slight';
  const evidenceTotal = love + arranged;
  const confidence = evidenceTotal >= 8 ? 'higher' : evidenceTotal >= 4 ? 'medium' : 'low';

  return {
    methodVersion: METHOD_VERSION,
    lovePercent,
    arrangedPercent,
    verdict,
    tendencyStrength: strength,
    evidenceLevel: confidence,
    totals: { love, arranged },
    factors: factors.sort((a, b) => b.weight - a.weight),
    disclaimer: 'This is a rule-based tendency indicator from classical chart factors, not a guarantee. Astrological schools differ and no method can be 100% accurate; family, culture and personal choices decide real outcomes.',
  };
}

module.exports = { analyzeMarriageType, METHOD_VERSION };
