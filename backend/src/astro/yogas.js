/**
 * astro/yogas.js — Deep Deterministic Vedic Yoga Detection & Activation Timing Engine
 * ----------------------------------------------------------------------------
 * Scans D1 (with D9 Navamsa, D10 Dasamsa & Shadbala verification) for classical
 * Parashari Yogas and Doshas:
 *   - Kendra-Trikona Rajayogas (with Dusthana/Rahu-Ketu modification nuance)
 *   - True Yogakaraka (non-1st Kendra + non-1st Trikona lord)
 *   - Parivartana Yogas (Maha, Kahala, Dainya sign exchanges)
 *   - Dhana Yogas (2/5/9/11 & Lagna wealth links)
 *   - Pancha Mahapurusha (Ruchaka, Bhadra, Hamsa, Malavya, Sasa)
 *   - Special Yogas (Gajakesari, Budhaditya, Neecha Bhanga, Vipareeta, Amala,
 *     Saraswati, Lakshmi, Adhi, Chandra-Mangala)
 *   - Lunar & Solar Yogas (Sunapha, Anapha, Durudhara, Veshi, Voshi, Ubhayachari)
 *   - Challenging Yogas / Doshas (Kemadruma, Kaal Sarp, Guru Chandal, Manglik,
 *     Shakata, Grahan, Vish, Shrapit) with exact mitigation vs active status.
 *
 * Cross-references 100-year Vimshottari Antardashas + Jupiter/Saturn Gochara
 * for exact month/year activation windows ("When Will It Work?").
 */
const C = require('../constants/astro');
const { ordinal } = require('./text');
const { houseOf, signOfHouse, makeHelpers, norm360 } = require('./chart');
const { listAntardashas } = require('./dasha');
const { checkDoubleTransit } = require('./transit');
const { getTransitTimeline } = require('./transitIntervals');
const { formatRange, nowJD, safeJdToISO } = require('./time');

const round = (x, d = 2) => Math.round(x * 10 ** d) / 10 ** d;

function planetStrengthFactor(planet, chart, shadbala) {
  let factor = 1.0;
  const p = chart.planets[planet];
  if (!p) return 0.5;
  if (p.dignity === 'exalted') factor += 0.35;
  else if (p.dignity === 'moolatrikona') factor += 0.25;
  else if (p.dignity === 'own') factor += 0.2;
  else if (p.dignity === 'debilitated') factor -= 0.35;
  if (p.combust) factor -= 0.25;
  if (p.retrograde && !['Rahu', 'Ketu'].includes(planet)) factor += 0.08; // Cheshta Bala boost

  // Dusthana placement penalty (H6, H8, H12) unless it's a Vipareeta/foreign context
  if (C.DUSTHANA.includes(p.house)) factor -= 0.15;

  // Rahu/Ketu conjunction nuance
  if (['Rahu', 'Ketu'].every((n) => n !== planet)) {
    if (chart.planets.Rahu?.sign === p.sign || chart.planets.Ketu?.sign === p.sign) {
      factor -= 0.1;
    }
  }

  // D9 Navamsa dignity / Vargottama bonus
  const d9P = chart.divisional?.D9?.planets?.[planet];
  if (d9P) {
    if (d9P.sign === p.sign) factor += 0.2; // Vargottama
    if (['exalted', 'own', 'moolatrikona'].includes(d9P.dignity)) factor += 0.15;
    if (d9P.dignity === 'debilitated') factor -= 0.15;
  }

  // Shadbala ratio contribution
  const sb = shadbala?.planets?.[planet];
  if (sb && Number.isFinite(sb.ratio)) {
    factor += Math.max(-0.25, Math.min(0.3, (sb.ratio - 1) * 0.4));
  }
  return Math.max(0.2, Math.min(1.8, factor));
}

function classifyStrength(score) {
  if (score >= 1.2) return 'High';
  if (score >= 0.8) return 'Moderate';
  return 'Mild';
}

function pairName(a, b) {
  return [a, b].sort().join('-');
}

/**
 * Detect all major & intermediate Parashari Yogas and Doshas deterministically.
 */
function detectYogas(chart, shadbala = null) {
  const h = chart.helpers || makeHelpers(chart, { nodeAspects: false });
  const P = chart.planets;
  const yogas = [];

  const pushYoga = (y) => {
    const avgFactor = y.formingPlanets.length
      ? y.formingPlanets.reduce((acc, pl) => acc + planetStrengthFactor(pl, chart, shadbala), 0) / y.formingPlanets.length
      : 1.0;
    const adjustedScore = round(avgFactor * (y.baseMultiplier ?? 1), 2);
    yogas.push({
      ...y,
      strengthScore: adjustedScore,
      strength: y.statusOverride || (y.cancelled ? 'Cancelled' : classifyStrength(adjustedScore)),
      d9Verified: y.formingPlanets.some((pl) => {
        const d9p = chart.divisional?.D9?.planets?.[pl];
        return d9p && (d9p.sign === P[pl]?.sign || ['exalted', 'own', 'moolatrikona'].includes(d9p.dignity));
      }),
    });
  };

  // 1. True Yogakaraka (planet owning a NON-1st Kendra 4/7/10 AND a NON-1st Trikona 5/9)
  for (const pName of C.SEVEN_PLANETS) {
    const owns = h.housesOf(pName);
    const hasKendra = owns.some((x) => [4, 7, 10].includes(x));
    const hasTrikona = owns.some((x) => [5, 9].includes(x));
    if (hasKendra && hasTrikona) {
      const pHouse = h.house(pName);
      const strongPlace = C.KENDRA.includes(pHouse) || C.TRIKONA.includes(pHouse) || pHouse === 11;
      pushYoga({
        id: `RAJA_YK_${pName.toUpperCase()}`,
        name: `Yogakaraka Rajayoga (${pName})`,
        category: 'Rajayoga',
        polarity: 'benefic',
        formingPlanets: [pName],
        housesInvolved: [...owns, pHouse],
        targetSigns: [P[pName].sign],
        baseMultiplier: strongPlace ? 1.3 : 0.9,
        effect: `${pName} is a true Yogakaraka ruling both Kendra (${ordinal(owns.find((x) => [4, 7, 10].includes(x)))}) and Trikona (${ordinal(owns.find((x) => [5, 9].includes(x)))}), conferring authority and rise in status.`,
        ruleMatched: `${pName} owns houses ${owns.join(' & ')}; placed in H${pHouse}.`,
      });
    }
  }

  // 2. Parivartana Yogas (Sign Exchanges between any two planets)
  const seenExchange = new Set();
  for (let i = 0; i < C.SEVEN_PLANETS.length; i++) {
    for (let j = i + 1; j < C.SEVEN_PLANETS.length; j++) {
      const a = C.SEVEN_PLANETS[i];
      const b = C.SEVEN_PLANETS[j];
      if (!h.exchange(a, b)) continue;
      const key = pairName(a, b);
      seenExchange.add(key);

      const hA = h.house(a);
      const hB = h.house(b);
      const involvesDusthana = C.DUSTHANA.includes(hA) || C.DUSTHANA.includes(hB)
        || h.housesOf(a).some((x) => C.DUSTHANA.includes(x))
        || h.housesOf(b).some((x) => C.DUSTHANA.includes(x));
      const involves3rd = hA === 3 || hB === 3;

      const pType = involvesDusthana
        ? 'Dainya Parivartana (Mixed / Karma Exchange)'
        : involves3rd
          ? 'Kahala Parivartana (Effort & Courage Exchange)'
          : 'Maha Parivartana Yoga (Auspicious Exchange)';

      const debilNote = (P[a].dignity === 'debilitated' || P[b].dignity === 'debilitated')
        ? ' Also reinforces Neecha Bhanga through mutual dispositor exchange.'
        : '';

      pushYoga({
        id: `PARIVARTANA_${key.toUpperCase().replace('-', '_')}`,
        name: `${pType} (${a} ↔ ${b})`,
        category: involvesDusthana ? 'Special Yoga' : 'Rajayoga',
        polarity: involvesDusthana ? 'neutral' : 'benefic',
        formingPlanets: [a, b],
        housesInvolved: [hA, hB],
        targetSigns: [P[a].sign, P[b].sign],
        baseMultiplier: involvesDusthana ? 0.95 : 1.25,
        effect: `${a} (in H${hA}, ${P[a].signName}) and ${b} (in H${hB}, ${P[b].signName}) exchange signs, locking houses ${hA} and ${hB} into mutual activation.${debilNote}`,
        ruleMatched: `${a} occupies ${b}'s sign (${P[a].signName}) while ${b} occupies ${a}'s sign (${P[b].signName}).`,
      });
    }
  }

  // 3. Rajayogas (Kendra-Trikona lord sambandha)
  const seenRaja = new Set();
  for (const kh of C.KENDRA) {
    for (const th of C.TRIKONA) {
      const kLord = h.lordOfHouse(kh);
      const tLord = h.lordOfHouse(th);
      if (kLord === tLord) continue;
      const key = pairName(kLord, tLord);
      if (seenRaja.has(key)) continue;
      if (h.sambandha(kLord, tLord)) {
        seenRaja.add(key);
        const hK = h.house(kLord);
        const hT = h.house(tLord);
        const houses = [...new Set([kh, th, hK, hT])];
        const in12th = hK === 12 && hT === 12;
        const inDusthana = C.DUSTHANA.includes(hK) || C.DUSTHANA.includes(hT);
        const rahuTouched = h.conjunct(kLord, 'Rahu') || h.conjunct(tLord, 'Rahu');

        let nuance = '';
        if (in12th) {
          nuance = ' Because this forms in the 12th house, results manifest strongly through foreign lands, MNCs, research, or behind-the-scenes roles alongside higher expenses.';
        } else if (inDusthana) {
          nuance = ' Dusthana placement adds initial struggle or relocation before delivering breakthroughs.';
        }
        if (rahuTouched) {
          nuance += ' Rahu conjunction amplifies ambition and unconventional paths while requiring clarity.';
        }

        pushYoga({
          id: `RAJA_${key.toUpperCase().replace('-', '_')}`,
          name: `${kh === 10 && th === 9 ? 'Dharma-Karmadhipati Rajayoga' : 'Kendra-Trikona Rajayoga'} (${kLord} + ${tLord})`,
          category: 'Rajayoga',
          polarity: 'benefic',
          formingPlanets: [kLord, tLord],
          housesInvolved: houses,
          targetSigns: [...new Set([P[kLord].sign, P[tLord].sign])],
          baseMultiplier: inDusthana ? 0.85 : 1.2,
          effect: `Link between ${ordinal(kh)} lord ${kLord} and ${ordinal(th)} lord ${tLord} builds status, career elevation, and authority.${nuance}`,
          ruleMatched: `${kLord} (L${kh}, in H${hK}) and ${tLord} (L${th}, in H${hT}) form Parashari sambandha.`,
        });
      }
    }
  }

  // 4. Dhana Yogas (2nd, 5th, 9th, 11th & Lagna wealth links)
  const seenDhana = new Set();
  const dhanaPairs = [[2, 11], [2, 5], [2, 9], [5, 9], [5, 11], [9, 11], [1, 2], [1, 11]];
  for (const [h1, h2] of dhanaPairs) {
    const l1 = h.lordOfHouse(h1);
    const l2 = h.lordOfHouse(h2);
    if (l1 === l2) continue;
    const key = pairName(l1, l2);
    if (seenDhana.has(key)) continue;
    if (h.sambandha(l1, l2)) {
      seenDhana.add(key);
      const inDusthana = C.DUSTHANA.includes(h.house(l1)) || C.DUSTHANA.includes(h.house(l2));
      pushYoga({
        id: `DHANA_${key.toUpperCase().replace('-', '_')}`,
        name: `Dhana Yoga (${l1} + ${l2})`,
        category: 'Dhana Yoga',
        polarity: 'benefic',
        formingPlanets: [l1, l2],
        housesInvolved: [...new Set([h1, h2, h.house(l1), h.house(l2)])],
        targetSigns: [...new Set([P[l1].sign, P[l2].sign])],
        baseMultiplier: inDusthana ? 0.85 : 1.1,
        effect: `Wealth-generating link between ${ordinal(h1)} lord ${l1} and ${ordinal(h2)} lord ${l2}${inDusthana ? ' (routed through foreign/investment/expenditure channels due to Dusthana placement)' : ', boosting income and asset accumulation'}.`,
        ruleMatched: `${l1} (L${h1}) and ${l2} (L${h2}) form sambandha.`,
      });
    }
  }

  // 5. Pancha Mahapurusha Yogas
  const mahapurusha = [
    { planet: 'Mars', name: 'Ruchaka Yoga', desc: 'Courage, physical vitality, command, and executive leadership.' },
    { planet: 'Mercury', name: 'Bhadra Yoga', desc: 'Sharp intellect, eloquence, business acumen, and analytical mastery.' },
    { planet: 'Jupiter', name: 'Hamsa Yoga', desc: 'Wisdom, ethical authority, teaching, spiritual grace, and respect.' },
    { planet: 'Venus', name: 'Malavya Yoga', desc: 'Artistic refinement, luxury, harmonious partnerships, and charm.' },
    { planet: 'Saturn', name: 'Sasa Yoga', desc: 'Enduring authority, disciplined leadership, organizational power, and mass influence.' },
  ];
  for (const mp of mahapurusha) {
    const p = P[mp.planet];
    if (p && C.KENDRA.includes(p.house) && ['own', 'moolatrikona', 'exalted'].includes(p.dignity)) {
      pushYoga({
        id: `MP_${mp.planet.toUpperCase()}`,
        name: `${mp.name} (Pancha Mahapurusha)`,
        category: 'Pancha Mahapurusha',
        polarity: 'benefic',
        formingPlanets: [mp.planet],
        housesInvolved: [p.house],
        targetSigns: [p.sign],
        baseMultiplier: p.dignity === 'exalted' ? 1.3 : 1.15,
        effect: mp.desc,
        ruleMatched: `${mp.planet} in Kendra (H${p.house}) in ${p.dignity} sign ${p.signName}.`,
      });
    }
  }

  // 6. Special Yogas
  // 6a. Gajakesari Yoga (Jupiter in Kendra from Moon)
  const jupFromMoon = houseOf(P.Jupiter.sign, P.Moon.sign);
  if (C.KENDRA.includes(jupFromMoon)) {
    const jupDebil = P.Jupiter.dignity === 'debilitated';
    const moonH8 = P.Moon.house === 8;
    const mult = jupDebil || moonH8 ? 0.8 : 1.18;
    pushYoga({
      id: 'GAJAKESARI',
      name: 'Gajakesari Yoga',
      category: 'Special Yoga',
      polarity: 'benefic',
      formingPlanets: ['Jupiter', 'Moon'],
      housesInvolved: [P.Jupiter.house, P.Moon.house],
      targetSigns: [...new Set([P.Jupiter.sign, P.Moon.sign])],
      baseMultiplier: mult,
      effect: `Jupiter is in Kendra (${ordinal(jupFromMoon)}) from Moon, giving strategic wisdom, goodwill, and resilience.${jupDebil ? ' Tempered by Jupiter debilitation until Neecha Bhanga matures.' : ''}${moonH8 ? ' Moon in 8th brings emotional depth and sudden transformations.' : ''}`,
      ruleMatched: `Jupiter in ${ordinal(jupFromMoon)} from Moon (${P.Moon.signName}); Jupiter ${P.Jupiter.dignity}, Moon in H${P.Moon.house}.`,
    });
  }

  // 6b. Amala Yoga (Natural benefic in 10th from Lagna or Moon)
  const beneficsIn10Lagna = ['Jupiter', 'Venus', 'Mercury'].filter((pl) => P[pl]?.house === 10);
  const beneficsIn10Moon = ['Jupiter', 'Venus', 'Mercury'].filter((pl) => houseOf(P[pl].sign, P.Moon.sign) === 10);
  const amalaPlanets = [...new Set([...beneficsIn10Lagna, ...beneficsIn10Moon])];
  if (amalaPlanets.length > 0) {
    pushYoga({
      id: 'AMALA',
      name: `Amala Kirti Yoga (${amalaPlanets.join(', ')})`,
      category: 'Special Yoga',
      polarity: 'benefic',
      formingPlanets: amalaPlanets,
      housesInvolved: amalaPlanets.map((pl) => P[pl].house),
      targetSigns: amalaPlanets.map((pl) => P[pl].sign),
      baseMultiplier: amalaPlanets.some((pl) => P[pl].dignity === 'debilitated') ? 0.85 : 1.1,
      effect: 'Natural benefic in the 10th from Lagna or Moon supports ethical reputation, lasting goodwill, and respected achievements.',
      ruleMatched: `${amalaPlanets.join(', ')} placed in 10th from ${beneficsIn10Lagna.length ? 'Lagna' : 'Moon'}.`,
    });
  }

  // 6c. Budhaditya Yoga (Sun + Mercury in same sign)
  if (h.conjunct('Sun', 'Mercury')) {
    pushYoga({
      id: 'BUDHADITYA',
      name: 'Budhaditya Yoga',
      category: 'Special Yoga',
      polarity: 'benefic',
      formingPlanets: ['Sun', 'Mercury'],
      housesInvolved: [P.Sun.house],
      targetSigns: [P.Sun.sign],
      baseMultiplier: P.Mercury.combust ? 0.82 : 1.12,
      effect: `Sun-Mercury conjunction in house ${P.Sun.house} sharpens intelligence, communication, and career visibility${P.Mercury.combust ? ' (moderated by Mercury combustion)' : ''}.`,
      ruleMatched: `Sun and Mercury conjunct in ${P.Sun.signName} (H${P.Sun.house}).`,
    });
  }

  // 6d. Chandra-Mangala Yoga (Moon + Mars conjunction or mutual 7th aspect)
  if (h.conjunct('Moon', 'Mars') || houseOf(P.Mars.sign, P.Moon.sign) === 7) {
    pushYoga({
      id: 'CHANDRA_MANGALA',
      name: 'Chandra-Mangala Yoga',
      category: 'Dhana Yoga',
      polarity: 'benefic',
      formingPlanets: ['Moon', 'Mars'],
      housesInvolved: [P.Moon.house, P.Mars.house],
      targetSigns: [P.Moon.sign, P.Mars.sign],
      baseMultiplier: 1.0,
      effect: 'Moon-Mars connection drives financial enterprise, decisiveness, and property/asset focus.',
      ruleMatched: 'Moon and Mars in conjunction or 1/7 opposition.',
    });
  }

  // 6e. Saraswati Yoga (Jupiter, Venus, Mercury in Kendra/Trikona/2nd & strong Jupiter)
  if (
    ['Jupiter', 'Venus', 'Mercury'].every((pl) => [1, 2, 4, 5, 7, 9, 10].includes(P[pl].house))
    && P.Jupiter.dignity !== 'debilitated'
  ) {
    pushYoga({
      id: 'SARASWATI',
      name: 'Saraswati Yoga',
      category: 'Special Yoga',
      polarity: 'benefic',
      formingPlanets: ['Jupiter', 'Venus', 'Mercury'],
      housesInvolved: [P.Jupiter.house, P.Venus.house, P.Mercury.house],
      targetSigns: [...new Set([P.Jupiter.sign, P.Venus.sign, P.Mercury.sign])],
      baseMultiplier: 1.25,
      effect: 'Jupiter, Venus, and Mercury well placed in auspicious houses bless scholarship, eloquence, arts, and intellectual mastery.',
      ruleMatched: 'Jupiter, Venus & Mercury occupy Kendra/Trikona/2nd with strong Jupiter.',
    });
  }

  // 6f. Adhi Yoga (Benefics in 6, 7, 8 from Moon)
  const adhiPlanets = ['Mercury', 'Jupiter', 'Venus'].filter((pl) => [6, 7, 8].includes(houseOf(P[pl].sign, P.Moon.sign)));
  if (adhiPlanets.length >= 2) {
    pushYoga({
      id: 'ADHI_YOGA',
      name: `Chandra Adhi Yoga (${adhiPlanets.join(' + ')})`,
      category: 'Special Yoga',
      polarity: 'benefic',
      formingPlanets: adhiPlanets,
      housesInvolved: adhiPlanets.map((pl) => P[pl].house),
      targetSigns: adhiPlanets.map((pl) => P[pl].sign),
      baseMultiplier: adhiPlanets.length === 3 ? 1.3 : 1.08,
      effect: 'Benefics occupying 6th/7th/8th from the Moon give leadership, protection over rivals, and comfortable authority.',
      ruleMatched: `${adhiPlanets.join(', ')} sit in 6/7/8th from Moon.`,
    });
  }

  // 6g. Lunar Yogas (Sunapha, Anapha, Durudhara) & Kemadruma
  const moon2 = (P.Moon.sign + 1) % 12;
  const moon12 = (P.Moon.sign + 11) % 12;
  const inMoon2 = ['Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn'].filter((pl) => P[pl]?.sign === moon2);
  const inMoon12 = ['Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn'].filter((pl) => P[pl]?.sign === moon12);
  if (inMoon2.length > 0 && inMoon12.length > 0) {
    const pls = [...inMoon2, ...inMoon12];
    pushYoga({
      id: 'DURUDHARA',
      name: `Durudhara Yoga (${pls.join(' & ')})`,
      category: 'Lunar Yoga',
      polarity: 'benefic',
      formingPlanets: ['Moon', ...pls],
      housesInvolved: [P.Moon.house, ...pls.map((p) => P[p].house)],
      targetSigns: [P.Moon.sign],
      baseMultiplier: 1.12,
      effect: 'Moon flanked on both sides provides balanced support, steady wealth, and dependable social backing.',
      ruleMatched: `${inMoon2.join(', ')} in 2nd from Moon and ${inMoon12.join(', ')} in 12th from Moon.`,
    });
  } else if (inMoon2.length > 0) {
    pushYoga({
      id: 'SUNAPHA',
      name: `Sunapha Yoga (${inMoon2.join(', ')})`,
      category: 'Lunar Yoga',
      polarity: 'benefic',
      formingPlanets: ['Moon', ...inMoon2],
      housesInvolved: [P.Moon.house, ...inMoon2.map((p) => P[p].house)],
      targetSigns: [P.Moon.sign, ...inMoon2.map((p) => P[p].sign)],
      baseMultiplier: 1.05,
      effect: 'Planet in 2nd from Moon confers self-earned wealth, sharp judgment, and independent resourcefulness.',
      ruleMatched: `${inMoon2.join(', ')} occupies 2nd house from Moon (${P.Moon.signName}).`,
    });
  } else if (inMoon12.length > 0) {
    pushYoga({
      id: 'ANAPHA',
      name: `Anapha Yoga (${inMoon12.join(', ')})`,
      category: 'Lunar Yoga',
      polarity: 'benefic',
      formingPlanets: ['Moon', ...inMoon12],
      housesInvolved: [P.Moon.house, ...inMoon12.map((p) => P[p].house)],
      targetSigns: [P.Moon.sign, ...inMoon12.map((p) => P[p].sign)],
      baseMultiplier: 1.02,
      effect: `${inMoon12.join(', ')} in 12th from Moon bestows composure, self-discipline, quiet dignity, and enduring reputation.`,
      ruleMatched: `${inMoon12.join(', ')} occupies 12th house from Moon (${P.Moon.signName}).`,
    });
  } else if (!['Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn'].some((pl) => P[pl]?.sign === P.Moon.sign)) {
    // Kemadruma Yoga: Moon has no planet (except Sun/Nodes) in 2nd, 12th OR conjunct it
    const kendraFromMoon = ['Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn'].some(
      (pl) => P[pl] && C.KENDRA.includes(houseOf(P[pl].sign, P.Moon.sign))
    );
    const kendraFromLagna = ['Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn'].some(
      (pl) => P[pl] && C.KENDRA.includes(P[pl].house)
    );
    const jupAspectsMoon = h.aspectsPlanet('Jupiter', 'Moon');
    const cancelled = kendraFromMoon || kendraFromLagna || jupAspectsMoon;
    pushYoga({
      id: 'KEMADRUMA',
      name: 'Kemadruma Yoga',
      category: 'Challenging / Dosha',
      polarity: cancelled ? 'neutral' : 'challenging',
      cancelled,
      formingPlanets: ['Moon'],
      housesInvolved: [P.Moon.house],
      targetSigns: [P.Moon.sign],
      baseMultiplier: cancelled ? 0.5 : 1.0,
      effect: cancelled
        ? 'Kemadruma is formed around the Moon but cancelled by Kendra/Jupiter support (Kemadruma Bhanga), turning independence into self-made strength.'
        : 'No planets flank the Moon in 2nd/12th; periodically triggers self-reliance tests during Moon periods.',
      ruleMatched: `2nd & 12th signs from Moon empty.${cancelled ? ' Cancellation active via Kendra/Jupiter support.' : ''}`,
    });
  }

  // 6h. Solar Yogas (Veshi, Voshi, Ubhayachari)
  const sun2 = (P.Sun.sign + 1) % 12;
  const sun12 = (P.Sun.sign + 11) % 12;
  const inSun2 = ['Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn'].filter((pl) => P[pl]?.sign === sun2);
  const inSun12 = ['Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn'].filter((pl) => P[pl]?.sign === sun12);
  if (inSun2.length > 0 && inSun12.length > 0) {
    const pls = [...inSun2, ...inSun12];
    pushYoga({
      id: 'UBHAYACHARI',
      name: `Ubhayachari Yoga (${pls.join(' & ')})`,
      category: 'Solar Yoga',
      polarity: 'benefic',
      formingPlanets: ['Sun', ...pls],
      housesInvolved: [P.Sun.house],
      targetSigns: [P.Sun.sign],
      baseMultiplier: 1.1,
      effect: 'Sun flanked on both 2nd and 12th gives broad capability, executive presence, and balanced support.',
      ruleMatched: `${inSun2.join(', ')} in 2nd & ${inSun12.join(', ')} in 12th from Sun.`,
    });
  } else if (inSun2.length > 0) {
    pushYoga({
      id: 'VESHI',
      name: `Veshi Yoga (${inSun2.join(', ')})`,
      category: 'Solar Yoga',
      polarity: 'benefic',
      formingPlanets: ['Sun', ...inSun2],
      housesInvolved: [P.Sun.house, ...inSun2.map((p) => P[p].house)],
      targetSigns: [P.Sun.sign],
      baseMultiplier: 1.02,
      effect: `${inSun2.join(', ')} in 2nd from Sun supports truthfulness, steady financial focus, and balanced expression.`,
      ruleMatched: `${inSun2.join(', ')} occupies 2nd sign from Sun (${P.Sun.signName}).`,
    });
  } else if (inSun12.length > 0) {
    pushYoga({
      id: 'VOSHI',
      name: `Voshi Yoga (${inSun12.join(', ')})`,
      category: 'Solar Yoga',
      polarity: 'benefic',
      formingPlanets: ['Sun', ...inSun12],
      housesInvolved: [P.Sun.house, ...inSun12.map((p) => P[p].house)],
      targetSigns: [P.Sun.sign],
      baseMultiplier: 1.02,
      effect: `${inSun12.join(', ')} in 12th from Sun supports technical skill, charitable spirit, and analytical depth.`,
      ruleMatched: `${inSun12.join(', ')} occupies 12th sign from Sun (${P.Sun.signName}).`,
    });
  }

  // 6i. Neecha Bhanga Rajayoga
  for (const name of C.SEVEN_PLANETS) {
    const p = P[name];
    if (p.dignity !== 'debilitated') continue;
    const debSignLord = C.SIGN_LORDS[p.sign];
    const exInfo = C.EXALTATION[name];
    const exSignLord = exInfo ? C.SIGN_LORDS[exInfo.sign] : null;
    const exaltInDebSignLord = Object.entries(C.EXALTATION).find(([, v]) => v.sign === p.sign)?.[0];

    const reasons = [];
    if (debSignLord && (h.inKendraFrom(debSignLord, chart.lagna.sign) || h.inKendraFrom(debSignLord, P.Moon.sign))) {
      reasons.push(`${debSignLord} (lord of debilitation sign) is in Kendra from Lagna/Moon`);
    }
    if (exSignLord && (h.inKendraFrom(exSignLord, chart.lagna.sign) || h.inKendraFrom(exSignLord, P.Moon.sign))) {
      reasons.push(`${exSignLord} (lord of exaltation sign) is in Kendra from Lagna/Moon`);
    }
    if (exaltInDebSignLord && P[exaltInDebSignLord] && (h.inKendraFrom(exaltInDebSignLord, chart.lagna.sign) || h.inKendraFrom(exaltInDebSignLord, P.Moon.sign))) {
      reasons.push(`${exaltInDebSignLord} (exalted in ${p.signName}) is in Kendra from Lagna/Moon`);
    }
    if (debSignLord && h.exchange(name, debSignLord)) {
      reasons.push(`${name} and ${debSignLord} are in Parivartana (sign exchange)`);
    }
    if (debSignLord && h.aspectsPlanet(debSignLord, name)) {
      reasons.push(`aspected by debilitation lord ${debSignLord}`);
    }
    if (chart.divisional?.D9?.planets?.[name]?.dignity === 'exalted') {
      reasons.push(`${name} attains exaltation in D9 Navamsa`);
    }

    if (reasons.length > 0) {
      const forming = [...new Set([name, debSignLord].filter(Boolean))];
      pushYoga({
        id: `NEECHA_BHANGA_${name.toUpperCase()}`,
        name: `Neecha Bhanga Rajayoga (${name})`,
        category: 'Special Yoga',
        polarity: 'benefic',
        formingPlanets: forming,
        housesInvolved: [p.house],
        targetSigns: [p.sign],
        baseMultiplier: 1.1 + (reasons.length >= 2 ? 0.18 : 0),
        effect: `Debilitation of ${name} in ${p.signName} (H${p.house}) is cancelled (${reasons.length} conditions met), turning early delays or self-doubt into strong later-life mastery.`,
        ruleMatched: reasons.join('; '),
      });
    }
  }

  // 6j. Vipareeta Rajayoga (6/8/12 lords in 6/8/12)
  const vipMap = [
    { house: 6, name: 'Harsha Yoga' },
    { house: 8, name: 'Sarala Yoga' },
    { house: 12, name: 'Vimala Yoga' },
  ];
  for (const v of vipMap) {
    const lord = h.lordOfHouse(v.house);
    const pHouse = h.house(lord);
    if (C.DUSTHANA.includes(pHouse)) {
      pushYoga({
        id: `VIPAREETA_${v.house}_${lord.toUpperCase()}`,
        name: `Vipareeta Rajayoga — ${v.name} (${lord})`,
        category: 'Special Yoga',
        polarity: 'benefic',
        formingPlanets: [lord],
        housesInvolved: [v.house, pHouse],
        targetSigns: [P[lord].sign],
        baseMultiplier: 0.98,
        effect: `${ordinal(v.house)} lord ${lord} in Dusthana (H${pHouse}) turns adversity, competition, or sudden disruption into unexpected gains.`,
        ruleMatched: `Lord of house ${v.house} (${lord}) occupies house ${pHouse}.`,
      });
    }
  }

  // 6k. Lakshmi Yoga: 9th lord strong in Kendra/Trikona (own/exalted) with a strong Lagna lord
  {
    const l9 = h.lordOfHouse(9);
    const l1 = h.lordOfHouse(1);
    const strongSign = (pl) => ['own', 'moolatrikona', 'exalted'].includes(P[pl].dignity);
    const lagnaLordStrong = strongSign(l1)
      || ((C.KENDRA.includes(P[l1].house) || C.TRIKONA.includes(P[l1].house)) && P[l1].dignity !== 'debilitated' && !P[l1].combust);
    if (l9 && l1 && (C.KENDRA.includes(P[l9].house) || C.TRIKONA.includes(P[l9].house)) && strongSign(l9) && lagnaLordStrong) {
      pushYoga({
        id: 'LAKSHMI',
        name: `Lakshmi Yoga (${l9} + ${l1})`,
        category: 'Dhana Yoga',
        polarity: 'benefic',
        formingPlanets: [...new Set([l9, l1])],
        housesInvolved: [9, 1, P[l9].house],
        targetSigns: [...new Set([P[l9].sign, P[l1].sign])],
        baseMultiplier: 1.25,
        effect: `9th lord ${l9} is ${P[l9].dignity} in H${P[l9].house} with a strong Lagna lord ${l1}: fortune, grace, and sustained prosperity.`,
        ruleMatched: `9th lord ${l9} ${P[l9].dignity} in Kendra/Trikona (H${P[l9].house}); Lagna lord ${l1} strong.`,
      });
    }
  }

  // 6l. Dosha-type conjunctions (Vish, Shrapit, Angarak)
  const duoDoshas = [
    { id: 'VISH', a: 'Moon', b: 'Saturn', name: 'Vish Yoga (Moon + Saturn)', effect: 'Moon-Saturn conjunction brings emotional heaviness, delays, and early-life responsibility that matures into discipline.' },
    { id: 'SHRAPIT', a: 'Saturn', b: 'Rahu', name: 'Shrapit Dosha (Saturn + Rahu)', effect: 'Saturn-Rahu conjunction creates karmic delays, sudden obstacles, and a need for patience before breakthroughs.' },
    { id: 'ANGARAK', a: 'Mars', b: 'Rahu', name: 'Angarak Yoga (Mars + Rahu)', effect: 'Mars-Rahu conjunction heightens impulsiveness, risk-taking, and conflict; discipline in anger and speed is the remedy.' },
  ];
  for (const d of duoDoshas) {
    if (h.conjunct(d.a, d.b)) {
      pushYoga({
        id: d.id,
        name: d.name,
        category: 'Challenging / Dosha',
        polarity: 'challenging',
        formingPlanets: [d.a, d.b],
        housesInvolved: [P[d.a].house],
        targetSigns: [P[d.a].sign],
        baseMultiplier: 1.0,
        effect: `${d.effect} (House ${P[d.a].house}.)`,
        ruleMatched: `${d.a} and ${d.b} share ${P[d.a].signName} (H${P[d.a].house}).`,
      });
    }
  }

  // 7. Challenging Yogas / Doshas
  // 7a. Kaal Sarp Dosha
  const rahuLon = P.Rahu.longitude;
  const relLons = C.SEVEN_PLANETS.map((pl) => norm360(P[pl].longitude - rahuLon));
  const allLeft = relLons.every((d) => d > 0 && d < 180);
  const allRight = relLons.every((d) => d > 180 && d < 360);
  if (allLeft || allRight) {
    const KAAL_SARP_NAMES = [
      'Anant', 'Kulik', 'Vasuki', 'Shankhpal', 'Padma', 'Mahapadma',
      'Takshak', 'Karkotak', 'Shankhchud', 'Ghatak', 'Vishdhar', 'Sheshnag',
    ];
    const ksType = KAAL_SARP_NAMES[(P.Rahu.house - 1) % 12];
    pushYoga({
      id: 'KAAL_SARP',
      name: `${ksType} Kaal Sarp Yoga`,
      category: 'Challenging / Dosha',
      polarity: 'challenging',
      formingPlanets: ['Rahu', 'Ketu'],
      housesInvolved: [P.Rahu.house, P.Ketu.house],
      targetSigns: [P.Rahu.sign, P.Ketu.sign],
      baseMultiplier: 1.05,
      effect: `All seven planets are hemmed between Rahu (H${P.Rahu.house}) and Ketu (H${P.Ketu.house}), intensifying karmic swings and breakthroughs after persistence.`,
      ruleMatched: `All 7 planets fall on the ${allLeft ? 'Rahu→Ketu' : 'Ketu→Rahu'} arc.`,
    });
  }

  // 7b. Guru Chandal Yoga
  if (h.conjunct('Jupiter', 'Rahu') || h.conjunct('Jupiter', 'Ketu')) {
    const node = h.conjunct('Jupiter', 'Rahu') ? 'Rahu' : 'Ketu';
    pushYoga({
      id: 'GURU_CHANDAL',
      name: `Guru Chandal Yoga (Jupiter + ${node})`,
      category: 'Challenging / Dosha',
      polarity: 'challenging',
      formingPlanets: ['Jupiter', node],
      housesInvolved: [P.Jupiter.house],
      targetSigns: [P.Jupiter.sign],
      baseMultiplier: P.Jupiter.dignity === 'exalted' || P.Jupiter.dignity === 'own' ? 0.75 : 1.0,
      effect: `Jupiter conjoins ${node} in house ${P.Jupiter.house}, creating unconventional thinking and mentor/judgment testing.`,
      ruleMatched: `Jupiter and ${node} occupy ${P.Jupiter.signName} (H${P.Jupiter.house}).`,
    });
  }

  // 7c. Grahan Yoga (Sun/Moon conjunct Rahu/Ketu)
  for (const lum of ['Sun', 'Moon']) {
    for (const node of ['Rahu', 'Ketu']) {
      if (h.conjunct(lum, node)) {
        pushYoga({
          id: `GRAHAN_${lum.toUpperCase()}_${node.toUpperCase()}`,
          name: `Grahan Yoga (${lum} + ${node})`,
          category: 'Challenging / Dosha',
          polarity: 'challenging',
          formingPlanets: [lum, node],
          housesInvolved: [P[lum].house],
          targetSigns: [P[lum].sign],
          baseMultiplier: 0.95,
          effect: `${lum}-${node} conjunction in H${P[lum].house} heightens ambition and sensitivity around ${lum === 'Sun' ? 'authority & ego' : 'emotions & intuition'}.`,
          ruleMatched: `${lum} and ${node} share ${P[lum].signName} (H${P[lum].house}).`,
        });
      }
    }
  }

  // 7d. Shakata Yoga (Moon in 6, 8, or 12 from Jupiter)
  const moonFromJup = houseOf(P.Moon.sign, P.Jupiter.sign);
  if ([6, 8, 12].includes(moonFromJup)) {
    const jupKendra = C.KENDRA.includes(P.Jupiter.house);
    pushYoga({
      id: 'SHAKATA',
      name: 'Shakata Yoga',
      category: 'Challenging / Dosha',
      polarity: jupKendra ? 'neutral' : 'challenging',
      cancelled: jupKendra,
      formingPlanets: ['Moon', 'Jupiter'],
      housesInvolved: [P.Moon.house, P.Jupiter.house],
      targetSigns: [P.Moon.sign, P.Jupiter.sign],
      baseMultiplier: jupKendra ? 0.55 : 0.95,
      effect: jupKendra
        ? 'Shakata (Moon 6/8/12 from Jupiter) is mitigated by Jupiter in Kendra from Lagna, smoothing cyclical ups and downs.'
        : 'Moon in 6/8/12 from Jupiter brings cyclical fluctuations in momentum, requiring steady financial buffers.',
      ruleMatched: `Moon is ${ordinal(moonFromJup)} from Jupiter (${P.Jupiter.signName}).`,
    });
  }

  // 7e. Manglik (Kuja) Dosha with accurate Partial vs Full Mitigation
  const marsFromLagna = P.Mars.house;
  const marsFromMoon = houseOf(P.Mars.sign, P.Moon.sign);
  const marsFromVenus = houseOf(P.Mars.sign, P.Venus.sign);
  const hitRefs = [];
  if (C.MANGLIK_HOUSES.includes(marsFromLagna)) hitRefs.push(`Lagna H${marsFromLagna}`);
  if (C.MANGLIK_HOUSES.includes(marsFromMoon)) hitRefs.push(`Moon H${marsFromMoon}`);
  if (C.MANGLIK_HOUSES.includes(marsFromVenus)) hitRefs.push(`Venus H${marsFromVenus}`);
  if (hitRefs.length > 0) {
    const mitigations = [];
    if (['own', 'moolatrikona', 'exalted'].includes(P.Mars.dignity)) mitigations.push(`Mars is ${P.Mars.dignity}`);
    if (h.conjunct('Mars', 'Jupiter') || h.aspectsPlanet('Jupiter', 'Mars')) mitigations.push('Jupiter aspects Mars');
    // Classical exceptions (0-based signs): 2nd in Gemini/Virgo, 4th in Aries/Scorpio, 7th in Cancer/Capricorn,
    // 8th in Sagittarius/Pisces, 12th in Taurus/Libra.
    const MANGLIK_SIGN_EXCEPTIONS = { 2: [2, 5], 4: [0, 7], 7: [3, 9], 8: [8, 11], 12: [1, 6] };
    if (MANGLIK_SIGN_EXCEPTIONS[marsFromLagna]?.includes(P.Mars.sign)) {
      mitigations.push(`Mars in ${P.Mars.signName} in house ${marsFromLagna} is a classical exception`);
    }
    if (h.conjunct('Mars', 'Moon')) mitigations.push('Mars is conjunct the Moon (Chandra-Mangala)');

    const satAspectsMars = h.aspectsPlanet('Saturn', 'Mars');
    const marsDusthanaLord = h.housesOf('Mars').some((x) => C.DUSTHANA.includes(x));
    const strongHit = hitRefs.some((r) => r.includes('Lagna H1') || r.includes('Lagna H7') || r.includes('Lagna H8'));

    // Only treat as fully cancelled if strong mitigation AND no Lagna 1/7/8 + Saturn aggravation
    const fullyCancelled = mitigations.length > 0 && !strongHit && !satAspectsMars;
    const partialMitigation = !fullyCancelled && mitigations.length > 0;
    const statusLabel = fullyCancelled ? 'Cancelled' : partialMitigation ? 'Partial (Mitigated)' : 'Active';

    pushYoga({
      id: 'MANGLIK_DOSHA',
      name: 'Manglik (Kuja) Dosha',
      category: 'Challenging / Dosha',
      polarity: fullyCancelled ? 'neutral' : 'challenging',
      cancelled: fullyCancelled,
      statusOverride: statusLabel,
      formingPlanets: ['Mars'],
      housesInvolved: [P.Mars.house],
      targetSigns: [P.Mars.sign],
      baseMultiplier: fullyCancelled ? 0.55 : (partialMitigation ? 0.85 : 1.05),
      effect: fullyCancelled
        ? `Mars triggers Kuja Dosha (${hitRefs.join(', ')}) but is cancelled because ${mitigations.join(' and ')}.`
        : partialMitigation
          ? `Mars in ${hitRefs.join(', ')}${marsDusthanaLord ? ' (ruling Dusthana)' : ''}${satAspectsMars ? ' with Saturn opposition/aspect' : ''} indicates active Kuja energy, partially softened because ${mitigations.join(' and ')}. Recommend chart matching & patience in partnership dynamics.`
          : `Mars placed in sensitive relational houses (${hitRefs.join(', ')}); requires temperament alignment and mutual chart matching.`,
      ruleMatched: `Mars in ${hitRefs.join(', ')}.${mitigations.length ? ` Mitigations: ${mitigations.join('; ')}` : ''}${satAspectsMars ? ' Aggravated by Saturn aspect.' : ''}`,
    });
  }

  return yogas;
}

// ---------------------------------------------------------------------------
// Activation timing
// ---------------------------------------------------------------------------
const MIN_SPAN_DAYS = 10;

const overlap = (a0, a1, b0, b1) => {
  const s = Math.max(a0, b0);
  const e = Math.min(a1, b1);
  return e - s >= MIN_SPAN_DAYS ? [s, e] : null;
};

function mergeSpans(spans, gapDays = 21) {
  const sorted = [...spans].sort((a, b) => a.startJD - b.startJD);
  const out = [];
  for (const sp of sorted) {
    const last = out[out.length - 1];
    if (last && last.type === sp.type && sp.startJD - last.endJD <= gapDays) last.endJD = Math.max(last.endJD, sp.endJD);
    else out.push({ ...sp });
  }
  return out;
}

/**
 * Cross-reference detected Yogas with the Vimshottari tree (MD > AD > PD) and the
 * EXACT Jupiter/Saturn ingress timeline to find when each Yoga is likely to fruit.
 *
 * Classical logic (BPHS + K.N. Rao double-transit rule):
 *   1. A yoga is carried by the dashas of its forming planets (MD and/or AD).
 *   2. It manifests when Jupiter AND Saturn both influence (occupy or aspect) the
 *      yoga's signs  -> "double transit" sub-windows inside the dasha.
 *   3. Inside those sub-windows the Pratyantardasha of a forming planet is the
 *      sharpest trigger  -> the narrowest "manifest window".
 *
 * Each activation window therefore carries the whole Bhukti range (`dashaRangeLabel`)
 * AND the tighter `manifestWindows` (month/year precise).
 */
function attachActivationWindows({
  yogas, chart, dashaTimeline, ephemeris, transitTimeline = null, referenceJD = nowJD(),
}) {
  const antardashas = listAntardashas(dashaTimeline);
  if (!antardashas.length) return yogas;

  const minJD = antardashas[0].startJD;
  const maxJD = antardashas[antardashas.length - 1].endJD;
  const timeline = transitTimeline || getTransitTimeline({ ephemeris, startJD: minJD, endJD: maxJD });

  return yogas.map((yoga) => {
    const fp = new Set(yoga.formingPlanets);
    const targetSigns = yoga.targetSigns?.length
      ? yoga.targetSigns
      : yoga.housesInvolved.map((hh) => signOfHouse(hh, chart.lagna.sign));

    // 1. classify every transit interval for THIS yoga
    const yogaSpans = [];
    for (const iv of timeline) {
      let jup = false;
      let dbl = false;
      for (const t of targetSigns) {
        const dt = checkDoubleTransit(iv.signs.Jupiter, iv.signs.Saturn, t);
        if (dt.jupiterHits) jup = true;
        if (dt.active) dbl = true;
      }
      if (dbl) yogaSpans.push({ startJD: iv.startJD, endJD: iv.endJD, type: 'double' });
      else if (jup) yogaSpans.push({ startJD: iv.startJD, endJD: iv.endJD, type: 'jupiter' });
    }
    const spans = mergeSpans(yogaSpans);

    const windows = [];
    for (const ad of antardashas) {
      const mdMatch = fp.has(ad.mdLord);
      const adMatch = fp.has(ad.lord);
      if (!mdMatch && !adMatch) continue;
      const bothMatch = mdMatch && adMatch && (ad.lord !== ad.mdLord || fp.size === 1);

      const inAd = spans
        .map((sp) => {
          const o = overlap(sp.startJD, sp.endJD, ad.startJD, ad.endJD);
          return o ? { ...sp, startJD: o[0], endJD: o[1] } : null;
        })
        .filter(Boolean);
      const doubles = inAd.filter((sp) => sp.type === 'double');
      const jups = inAd.filter((sp) => sp.type === 'jupiter');
      const pdHits = (ad.pratyantardashas || []).filter((pd) => fp.has(pd.lord));

      // Tier 1: Pratyantar of a forming planet INSIDE a double-transit span
      const tier1 = [];
      for (const pd of pdHits) {
        for (const d of doubles) {
          const o = overlap(pd.startJD, pd.endJD, d.startJD, d.endJD);
          if (o) tier1.push({ startJD: o[0], endJD: o[1], basis: `Pratyantar ${pd.lord} + Jupiter-Saturn double transit` });
        }
      }
      const tier2 = doubles.map((d) => ({ startJD: d.startJD, endJD: d.endJD, basis: 'Jupiter + Saturn double transit' }));
      const tier3 = jups.map((d) => ({ startJD: d.startJD, endJD: d.endJD, basis: 'Jupiter transit/aspect support' }));
      const tier4 = pdHits.map((pd) => ({ startJD: pd.startJD, endJD: pd.endJD, basis: `Pratyantar ${pd.lord} (dasha trigger)` }));

      let tier = 0;
      let manifest = [];
      if (tier1.length) { tier = 1; manifest = tier1; }
      else if (tier2.length) { tier = 2; manifest = tier2; }
      else if (tier3.length && adMatch) { tier = 3; manifest = tier3; }
      else if (tier4.length && adMatch) { tier = 4; manifest = tier4; }

      // MD-only match needs genuine transit support to count
      if (!adMatch && tier > 2) continue;
      if (!adMatch && tier === 0) continue;

      manifest = manifest
        .sort((a, b) => (b.endJD - b.startJD) - (a.endJD - a.startJD))
        .slice(0, 3)
        .sort((a, b) => a.startJD - b.startJD)
        .map((m) => ({
          startJD: m.startJD,
          endJD: m.endJD,
          startDate: safeJdToISO(m.startJD),
          endDate: safeJdToISO(m.endJD),
          rangeLabel: formatRange(m.startJD, m.endJD),
          basis: m.basis,
        }));

      const baseMatchScore = bothMatch ? 0.9 : (adMatch ? 0.78 : 0.62);
      const tierBoost = { 0: 0, 1: 0.08, 2: 0.05, 3: 0.02, 4: 0 }[tier];
      const confidence = round(Math.min(0.97, baseMatchScore * (yoga.strengthScore >= 1 ? 1.0 : 0.88) + tierBoost), 2);

      const transitSupport = tier === 1 || tier === 2
        ? 'Double Transit (Jupiter + Saturn activation)'
        : tier === 3 ? 'Jupiter Gochara support' : 'Dasha-driven activation';
      const precision = tier === 1 ? 'Pratyantar + double transit'
        : tier === 2 ? 'Double transit' : tier === 3 ? 'Jupiter transit' : 'Dasha-driven';

      const isCurrent = referenceJD >= ad.startJD && referenceJD < ad.endJD;
      windows.push({
        mdLord: ad.mdLord,
        adLord: ad.lord,
        dashaLabel: `${ad.mdLord}-${ad.lord}`,
        matchType: bothMatch ? 'Peak (MD + AD Lords)' : adMatch ? 'Direct Bhukti Activation' : 'Mahadasha + Transit Trigger',
        startJD: ad.startJD,
        endJD: ad.endJD,
        startDate: ad.startDate || safeJdToISO(ad.startJD),
        endDate: ad.endDate || safeJdToISO(ad.endJD),
        dashaRangeLabel: formatRange(ad.startJD, ad.endJD),
        rangeLabel: manifest.length ? manifest.map((m) => m.rangeLabel).slice(0, 2).join(' / ') : formatRange(ad.startJD, ad.endJD),
        manifestWindows: manifest,
        precision,
        transitSupport,
        confidence,
        isCurrent,
        manifestActiveNow: manifest.some((m) => referenceJD >= m.startJD && referenceJD < m.endJD),
        isPast: ad.endJD <= referenceJD,
        isUpcoming: ad.startJD > referenceJD,
      });
    }

    const currentWindow = windows.find((w) => w.isCurrent) || null;
    const nextWindow = windows.find((w) => w.isUpcoming) || null;
    // most reliable window in the next ~15 years (falls back to the next window of any kind)
    const horizonJD = referenceJD + 15 * 365.25;
    const bestUpcomingWindow = windows
      .filter((w) => w.endJD > referenceJD && w.startJD < horizonJD)
      .sort((a, b) => b.confidence - a.confidence || a.startJD - b.startJD)[0] || nextWindow || null;

    return {
      ...yoga,
      activationWindows: windows,
      currentWindow,
      nextWindow,
      bestUpcomingWindow,
    };
  });
}

module.exports = {
  detectYogas,
  attachActivationWindows,
};
