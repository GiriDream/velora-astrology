/**
 * astro/horoscopeReading.js: unified Full Horoscope reading (English or Tamil).
 *
 * Deterministic and explainable (no AI, no randomness). It layers the same chart facts three ways and then
 * merges them so nothing is a disconnected paragraph:
 *   1. Houses  : sign, lord, lord's placement, occupants, aspects  -> a strength score + reading per house
 *   2. Planets : house placement, dignity, nakshatra + pada, star-lord (where its results are delivered),
 *                navamsa sign, houses it rules                     -> one combined reading per planet
 *   3. Life areas & overall: each area pulls the relevant houses + its natural significators + the nakshatra
 *                of the key lord + yogas + the running dasha, ranks the positive and challenging factors by
 *                weight, and the overall reading is assembled from the ranked areas, yogas and timing.
 * The engine decides WHAT to say; a language pack (horoscopeText.js) decides HOW to say it (en / ta).
 * It is an interpretive tendency analysis, not a guarantee: astrological schools differ.
 */
const C = require('../constants/astro');
const D = require('./horoscopeData');
const { getPack } = require('./horoscopeText');
const { nowJD } = require('./time');

const METHOD_VERSION = 'horoscope-1.1';
const BENEFICS = ['Jupiter', 'Venus', 'Mercury', 'Moon'];

const round2 = (n) => Math.round(n * 100) / 100;
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const stripDot = (s) => String(s || '').replace(/[.\s]+$/, '');
const firstClause = (s) => stripDot(String(s).split(';')[0]);

// ---------------------------------------------------------------- planet condition

function dignityKind(pl) {
  if (pl.dignity === 'exalted') return 'exalted';
  if (pl.dignity === 'own') return 'own';
  if (pl.dignity === 'moolatrikona') return 'moolatrikona';
  if (pl.dignity === 'debilitated') return 'debilitated';
  if (/friend/i.test(pl.relation || '')) return 'friend';
  if (/enemy/i.test(pl.relation || '')) return 'enemy';
  return 'plain';
}

function dignityPhrase(T, pl) {
  return T.dignity(dignityKind(pl), T.signCond(pl.sign), pl.retrograde, pl.combust);
}

function planetStrength(chart, shadbala, name) {
  const pl = chart.planets[name];
  if (!pl) return 0;
  let s = 0;
  if (pl.dignity === 'exalted') s += 1.5;
  else if (pl.dignity === 'own' || pl.dignity === 'moolatrikona') s += 1.2;
  else if (pl.dignity === 'debilitated') s -= 1.2;
  else if (/friend/i.test(pl.relation || '')) s += 0.5;
  else if (/enemy/i.test(pl.relation || '')) s -= 0.5;
  const ratio = shadbala?.planets?.[name]?.ratio;
  if (Number.isFinite(ratio)) s += clamp((ratio - 1) * 1.5, -0.75, 0.75);
  if (pl.combust && !['Sun', 'Moon', 'Rahu', 'Ketu'].includes(name)) s -= 0.5;
  if (C.KENDRA.includes(pl.house) || C.TRIKONA.includes(pl.house)) s += 0.4;
  else if (C.DUSTHANA.includes(pl.house)) s -= 0.4;
  return round2(s);
}

/** Signed effect of one planet occupying house h. */
function occupantEffect(chart, shadbala, name, h) {
  const pl = chart.planets[name];
  const own = planetStrength(chart, shadbala, name) * 0.15;
  const dusthanaSoft = h === 8 || h === 12;
  if (BENEFICS.includes(name)) return round2((name === 'Jupiter' ? 0.6 : 0.45) + own - (dusthanaSoft ? 0.15 : 0));
  if (dusthanaSoft) return round2(-0.15 + own);
  if (C.UPACHAYA.includes(h)) return round2(0.35 + own);
  return round2((name === 'Sun' ? -0.25 : -0.4) + own + (pl.dignity === 'own' || pl.dignity === 'exalted' ? 0.3 : 0));
}

function aspectEffect(aspecters, h) {
  let v = 0;
  aspecters.forEach((p) => {
    if (BENEFICS.includes(p)) v += p === 'Jupiter' ? 0.4 : 0.3;
    else v += C.UPACHAYA.includes(h) ? 0.1 : -0.2;
  });
  return round2(v);
}

function strengthLabel(score) {
  if (score >= 1.4) return 'Very strong';
  if (score >= 0.6) return 'Strong';
  if (score >= -0.2) return 'Moderate';
  if (score >= -0.9) return 'Challenged';
  return 'Weak';
}

function areaLabel(score) {
  if (score >= 1.6) return 'Very favourable';
  if (score >= 0.7) return 'Favourable';
  if (score >= 0) return 'Mixed';
  if (score >= -0.7) return 'Needs care';
  return 'Challenging';
}

function lordNoteKind(h, lordHouse) {
  const isDusthana = C.DUSTHANA.includes(h);
  if (lordHouse === h) return 'own';
  if (isDusthana && C.DUSTHANA.includes(lordHouse)) return 'viparita';
  if (C.DUSTHANA.includes(lordHouse)) return 'dusthana';
  if (C.KENDRA.includes(lordHouse) || C.TRIKONA.includes(lordHouse)) return 'power';
  if (C.UPACHAYA.includes(lordHouse)) return 'growth';
  return 'plain';
}

const marriageKind = (m) => (m.lovePercent >= 65 ? 'love' : m.lovePercent <= 35 ? 'arranged' : 'mixed');

// ---------------------------------------------------------------- houses

function analyzeHouses(T, chart, shadbala) {
  return Array.from({ length: 12 }, (_, i) => {
    const h = i + 1;
    const hd = chart.houses[i];
    const lord = chart.houseLords[h];
    const lordPl = chart.planets[lord];
    const lordStr = planetStrength(chart, shadbala, lord);
    const occupants = hd.planets || [];
    const aspecters = hd.aspectedBy || [];
    const occEffects = occupants.map((p) => ({ planet: p, effect: occupantEffect(chart, shadbala, p, h) }));
    const asp = aspectEffect(aspecters, h);
    const score = round2(0.6 * lordStr + occEffects.reduce((s, o) => s + o.effect, 0) + asp);
    const cond = dignityPhrase(T, lordPl);

    const sentences = [];
    sentences.push(T.houseIntro(h, hd.sign));
    sentences.push(T.houseLordLine(lord, cond, lordPl.house, T.lordNote(lordNoteKind(h, lordPl.house))));
    if (occupants.length) occupants.forEach((p) => sentences.push(T.occupantLine(p, h)));
    else sentences.push(T.noOccupants(lord, aspecters.length > 0));
    if (aspecters.length) {
      sentences.push(T.aspectsLine(aspecters.filter((p) => BENEFICS.includes(p)), aspecters.filter((p) => !BENEFICS.includes(p))));
    }
    const label = strengthLabel(score);
    return {
      house: h,
      name: T.houseName(h),
      short: T.houseShort(h),
      significance: T.houseSignificance(h),
      sign: T.sign(hd.sign),
      lord,
      lordLabel: T.planet(lord),
      lordHouse: lordPl.house,
      lordCondition: cond,
      occupants,
      occupantLabels: occupants.map(T.planet),
      aspectedBy: aspecters,
      score,
      strength: label,
      strengthText: T.strengthText(label),
      reading: sentences.join(' '),
    };
  });
}

// ---------------------------------------------------------------- planets & nakshatras

function analyzePlanets(T, chart, shadbala) {
  return Object.keys(chart.planets).map((name) => {
    const pl = chart.planets[name];
    const nak = pl.nakshatra;
    const prof = T.nakProfile(nak.index);
    const pada = T.pada(nak.pada);
    const starLord = nak.lord;
    const slPl = chart.planets[starLord];
    const ruled = chart.lordships?.[name] || [];
    const str = planetStrength(chart, shadbala, name);
    const d9Idx = pl.vargas?.D9 ?? pl.sign;
    const vargottama = pl.vargas?.D9 === pl.sign;
    const cond = dignityPhrase(T, pl);

    const s1 = T.planetLine1(name, pl.house, cond, T.planetInHouse(name, pl.house));
    const routeKind = starLord === name ? 'self' : slPl.house === pl.house ? 'same' : 'other';
    const s2 = T.planetLine2(nak.index, prof.deity, prof.gift, T.planetRoute(routeKind, name, starLord, slPl.house));
    const s3 = T.planetLine3({ pada: nak.pada, d9Sign: T.sign(d9Idx), vargottama, ruled, shadow: str < 0.3 ? prof.shadow : null });

    const label = strengthLabel(str);
    return {
      planet: name,
      planetLabel: T.planet(name),
      sign: T.sign(pl.sign),
      house: pl.house,
      degree: pl.degreeArc,
      dignity: pl.dignity,
      retrograde: Boolean(pl.retrograde),
      combust: Boolean(pl.combust),
      nakshatra: {
        name: T.nak(nak.index), pada: nak.pada, lord: starLord, lordLabel: T.planet(starLord),
        deity: prof.deity, gift: prof.gift, shadow: prof.shadow,
      },
      padaAim: pada.aim,
      navamsaSign: T.sign(d9Idx),
      vargottama,
      starLordHouse: slPl.house,
      rulesHouses: ruled,
      strength: str,
      strengthLabel: label,
      strengthText: T.strengthText(label),
      reading: [s1, s2, s3].join(' '),
    };
  });
}

// ---------------------------------------------------------------- dasha helpers

function currentPeriods(dashaTimeline, jd) {
  const mds = dashaTimeline?.mahadashas || [];
  const idx = mds.findIndex((m) => jd >= m.startJD && jd < m.endJD);
  if (idx === -1) return null;
  const md = mds[idx];
  const ad = (md.antardashas || []).find((a) => jd >= a.startJD && jd < a.endJD) || null;
  return { md, ad, next: mds[idx + 1] || null };
}

function activatedHouses(chart, lord) {
  const set = new Set(chart.lordships?.[lord] || []);
  if (chart.planets[lord]) set.add(chart.planets[lord].house);
  return set;
}

// ---------------------------------------------------------------- life areas

/** Primary house of a life area = highest weight (ties: first listed). */
function leadHouse(area) {
  const entries = Object.entries(area.houses).map(([h, w]) => [Number(h), w]);
  return entries.reduce((best, cur) => (cur[1] > best[1] ? cur : best), entries[0])[0];
}

function buildAreaFactors(T, area, areaTitle, ctx) {
  const { chart, shadbala, houses, yogas } = ctx;
  const factors = [];
  const push = (polarity, weight, text, kind, sig) => {
    if (weight > 0.05) factors.push({ polarity, weight: round2(weight), text, kind, sig: sig || text });
  };
  const houseNums = Object.keys(area.houses).map(Number);

  houseNums.forEach((h) => {
    const w = area.houses[h];
    const info = houses[h - 1];
    const lordStr = planetStrength(chart, shadbala, info.lord);
    if (Math.abs(lordStr) >= 0.3) {
      push(lordStr > 0 ? 'positive' : 'challenge', w * Math.abs(lordStr),
        T.fLord(h, info.lord, info.lordCondition, info.lordHouse), 'lord', `P:${info.lord}`);
    }
    info.occupants.forEach((p) => {
      const eff = occupantEffect(chart, shadbala, p, h);
      if (Math.abs(eff) >= 0.25) {
        push(eff > 0 ? 'positive' : 'challenge', w * Math.abs(eff),
          T.fOccupant(p, h, firstClause(T.planetInHouse(p, h))), 'occupant', `P:${p}`);
      }
    });
    const asp = aspectEffect(info.aspectedBy, h);
    if (Math.abs(asp) >= 0.3) {
      push(asp > 0 ? 'positive' : 'challenge', w * Math.abs(asp), T.fAspect(info.aspectedBy, h), 'aspect');
    }
  });

  // Natural significators
  area.karakas.forEach((k) => {
    const s = planetStrength(chart, shadbala, k);
    if (Math.abs(s) >= 0.3) {
      push(s > 0 ? 'positive' : 'challenge', 0.6 * Math.abs(s),
        T.fKaraka(k, areaTitle, dignityPhrase(T, chart.planets[k]), chart.planets[k].house), 'karaka', `P:${k}`);
    }
  });

  // Nakshatra of the key lord: where and how the main house's promise is delivered
  const lead = leadHouse(area);
  const leadInfo = houses[lead - 1];
  const leadPl = chart.planets[leadInfo.lord];
  const leadProf = T.nakProfile(leadPl.nakshatra.index);
  const leadStr = planetStrength(chart, shadbala, leadInfo.lord);
  push(leadStr >= 0 ? 'positive' : 'challenge', 0.5 * area.houses[lead],
    leadStr >= 0
      ? T.fNakStrong(leadInfo.lord, lead, T.nak(leadPl.nakshatra.index), leadPl.nakshatra.lord, leadProf.gift)
      : T.fNakWeak(leadInfo.lord, lead, T.nak(leadPl.nakshatra.index), leadProf.shadow),
    'nakshatra', `N:${leadInfo.lord}`);

  // Yogas touching this area
  yogas.forEach((y) => {
    const involved = (y.housesInvolved || []).filter((h) => houseNums.includes(h));
    if (!involved.length) return;
    const yl = T.yoga(y);
    const eff = T.shorten(firstClause(yl.effect || ''), 170);
    push(y.polarity === 'benefic' ? 'positive' : 'challenge', 0.5 * (y.strengthScore || 1),
      T.fYoga(yl, eff), 'yoga', `Y:${y.id}`);
  });

  return factors.sort((a, b) => b.weight - a.weight);
}

function analyzeAreas(T, ctx) {
  const { chart, shadbala, houses, periods, marriageType, gender } = ctx;
  return D.LIFE_AREAS.map((area) => {
    const data = T.areaData(area.id);
    const area2 = { ...area, karakas: [...area.karakas] };
    if (area.id === 'marriage' && gender === 'female') area2.karakas.push('Jupiter');
    const houseNums = Object.keys(area2.houses).map(Number);
    const factors = buildAreaFactors(T, area2, data.title, ctx);

    const wSum = houseNums.reduce((s, h) => s + area2.houses[h], 0);
    const houseAvg = houseNums.reduce((s, h) => s + area2.houses[h] * houses[h - 1].score, 0) / wSum;
    const karakaAvg = area2.karakas.reduce((s, k) => s + planetStrength(chart, shadbala, k), 0) / area2.karakas.length;
    const yogaAdj = clamp(
      factors.filter((f) => f.kind === 'yoga').reduce((s, f) => s + (f.polarity === 'positive' ? f.weight : -f.weight), 0) * 0.4,
      -0.8, 0.8
    );
    const score = round2(houseAvg + 0.5 * karakaAvg + yogaAdj);
    const label = areaLabel(score);

    const pickTop = (polarity) => {
      const seenSig = new Set();
      return factors.filter((f) => f.polarity === polarity).filter((f) => {
        if (seenSig.has(f.sig)) return false;
        seenSig.add(f.sig);
        return true;
      }).slice(0, 3);
    };
    const pos = pickTop('positive');
    const neg = pickTop('challenge');

    const lead = leadHouse(area2);
    const li = houses[lead - 1];
    const parts = [];
    parts.push(T.areaOpen(data.title, lead, li.sign, li.lord, li.lordCondition, li.lordHouse));
    if (pos.length) parts.push(T.supports(T.endSentence(pos.map((f) => stripDot(f.text)).join('; '))));
    if (neg.length) parts.push(T.attention(T.endSentence(neg.map((f) => stripDot(f.text)).join('; '))));

    if (area.id === 'marriage' && marriageType) {
      parts.push(T.marriageLine(marriageKind(marriageType), marriageType.lovePercent, marriageType.arrangedPercent));
    }

    // Timing: does the running dasha activate this area?
    let timing = null;
    if (periods) {
      const mdSet = activatedHouses(chart, periods.md.lord);
      const adSet = periods.ad ? activatedHouses(chart, periods.ad.lord) : new Set();
      const hitMd = houseNums.filter((h) => mdSet.has(h));
      const hitAd = houseNums.filter((h) => adSet.has(h));
      if (hitMd.length || hitAd.length) {
        timing = T.timingLine(
          hitMd.length ? { lord: periods.md.lord, houses: hitMd } : null,
          hitAd.length ? { lord: periods.ad.lord, houses: hitAd } : null
        );
        parts.push(timing);
      }
    }

    parts.push(T.synth(label));
    const guidance = score >= 0.7 ? data.positive : data.challenge;
    parts.push(T.guidance(guidance));

    return {
      id: area.id,
      title: data.title,
      score,
      label,
      labelText: T.areaLabelText(label),
      houses: houseNums,
      positives: pos.map((f) => f.text),
      challenges: neg.map((f) => f.text),
      timing,
      advice: guidance,
      narrative: parts.join(' '),
      _factors: factors,
    };
  });
}

// ---------------------------------------------------------------- interactions

function buildInteractions(T, ctx, planets) {
  const { chart, houses, yogas } = ctx;
  const out = [];
  const byName = Object.fromEntries(planets.map((p) => [p.planet, p]));

  // Ascendant lord: how the self is channelled
  const lagnaLord = chart.houseLords[1];
  const ll = byName[lagnaLord];
  out.push({
    kind: 'ascendant-lord',
    text: T.ascLord(lagnaLord, ll.house, chart.planets[lagnaLord].nakshatra.index, ll.nakshatra.lord, ll.starLordHouse),
  });

  // Conjunctions
  houses.forEach((hi) => {
    const occ = hi.occupants;
    for (let i = 0; i < occ.length; i += 1) {
      for (let j = i + 1; j < occ.length; j += 1) {
        const a = occ[i];
        const b = occ[j];
        const fa = C.NATURAL_FRIENDS[a];
        let tone = 'plain';
        if (fa) {
          if (fa.friends.includes(b)) tone = 'friend';
          else if (fa.enemies.includes(b)) tone = 'enemy';
        }
        out.push({ kind: 'conjunction', text: T.conjunction(a, b, hi.house, tone) });
      }
    }
  });

  // Star-lords that several planets depend on
  const byStarLord = {};
  planets.forEach((p) => { (byStarLord[p.nakshatra.lord] = byStarLord[p.nakshatra.lord] || []).push(p.planet); });
  Object.entries(byStarLord).filter(([, list]) => list.length >= 2).forEach(([sl, list]) => {
    out.push({ kind: 'shared-star-lord', text: T.sharedStar(list, sl, chart.planets[sl].house) });
  });

  // Focal houses by star-lord placement
  const focal = {};
  planets.forEach((p) => { focal[p.starLordHouse] = (focal[p.starLordHouse] || 0) + 1; });
  const focalTop = Object.entries(focal).sort((a, b) => b[1] - a[1])[0];
  if (focalTop && focalTop[1] >= 3) {
    out.push({ kind: 'focal-house', text: T.focalHouse(focalTop[1], Number(focalTop[0])) });
  }

  // Vargottama planets
  const varg = planets.filter((p) => p.vargottama).map((p) => p.planet);
  if (varg.length) out.push({ kind: 'vargottama', text: T.vargottama(varg) });

  // Yogas as chart-level interactions
  yogas.slice().sort((a, b) => (b.strengthScore || 0) - (a.strengthScore || 0)).slice(0, 5).forEach((y) => {
    out.push({ kind: y.polarity === 'benefic' ? 'yoga-benefic' : 'yoga-challenging', text: T.yogaInteraction(T.yoga(y)) });
  });

  return out;
}

// ---------------------------------------------------------------- overall

function buildOverall(T, ctx, planets, areas, interactions) {
  const { chart, yogas, periods, marriageType } = ctx;
  const lagna = chart.lagna;
  const lagnaLord = chart.houseLords[1];
  const ll = planets.find((p) => p.planet === lagnaLord);
  const moonPl = chart.planets.Moon;
  const sun = planets.find((p) => p.planet === 'Sun');
  const moonProf = T.nakProfile(moonPl.nakshatra.index);

  const headline = T.headline(lagna.sign, moonPl.sign, moonPl.nakshatra.index, moonPl.nakshatra.pada);

  const p1 = T.p1({
    lagnaIdx: lagna.sign, lagnaLord, llHouse: ll.house, moonIdx: moonPl.sign, nakIdx: moonPl.nakshatra.index,
    pada: moonPl.nakshatra.pada, moonGift: moonProf.gift, moonShadow: moonProf.shadow,
    sunIdx: chart.planets.Sun.sign, sunHouse: sun.house,
  });

  const ranked = areas.slice().sort((a, b) => b.score - a.score);
  const top = ranked.slice(0, 2);
  const low = ranked.slice(-2).reverse();
  const p2 = T.p2({
    topTxt: top.map((a) => T.areaWithLabel(a.title, a.label)),
    lowTxt: low.map((a) => T.areaWithLabel(a.title, a.label)),
    topFactor: top.map((a) => a.positives[0]).filter(Boolean).map(stripDot),
    lowFactor: low.map((a) => a.challenges[0]).filter(Boolean).map(stripDot),
  });

  const sortedYogas = yogas.slice().sort((a, b) => (b.strengthScore || 0) - (a.strengthScore || 0));
  const goodY = sortedYogas.filter((y) => y.polarity === 'benefic').slice(0, 3);
  const badY = yogas.filter((y) => y.polarity !== 'benefic').slice(0, 2);
  const p3 = T.p3({
    good: goodY.map((y) => T.yoga(y).shortName),
    bad: badY.map((y) => T.yoga(y).shortName),
    badHouses: badY.map((y) => T.join((y.housesInvolved || []).slice(0, 3).map((h) => T.houseShort(h)))).filter(Boolean),
  });

  let p4 = '';
  const opportunities = [];
  if (periods) {
    const { md, ad, next } = periods;
    const mdSet = [...activatedHouses(chart, md.lord)].sort((a, b) => a - b);
    p4 = T.p4({
      mdLord: md.lord, adLord: ad ? ad.lord : null, endLabel: T.monthYear(md.endDate),
      houses: mdSet, themes: mdSet.slice(0, 3).map((h) => T.houseShort(h)),
    });
    if (next) {
      const nSet = [...activatedHouses(chart, next.lord)].sort((a, b) => a - b);
      opportunities.push(T.oppNext(next.lord, T.monthYear(next.startDate), nSet.slice(0, 3).map((h) => T.houseShort(h))));
    }
  }
  sortedYogas.filter((y) => y.polarity === 'benefic').slice(0, 3).forEach((y) => {
    const w = y.currentWindow || y.bestUpcomingWindow || y.nextWindow;
    if (w) opportunities.push(T.oppYoga(T.yoga(y).shortName, Boolean(y.currentWindow), w.dashaLabel, w.rangeLabel || w.dashaRangeLabel));
  });
  areas.filter((a) => a.label === 'Very favourable' || a.label === 'Favourable').slice(0, 2).forEach((a) => {
    opportunities.push(T.oppArea(a.title, a.advice));
  });

  const focal = interactions.find((i) => i.kind === 'focal-house' || i.kind === 'shared-star-lord');
  const p5 = T.p5({
    focalText: focal ? focal.text : '',
    topTitle: top[0].title,
    lowTitle: low[0].title,
    marriageKind: marriageType ? marriageKind(marriageType) : null,
  });

  const strengths = [];
  const challenges = [];
  const seen = new Set();
  areas.forEach((a) => a._factors.forEach((f) => {
    if (seen.has(f.sig)) return;
    seen.add(f.sig);
    (f.polarity === 'positive' ? strengths : challenges).push({ area: a.title, weight: f.weight, text: f.text });
  }));
  const topN = (arr) => arr.sort((x, y) => y.weight - x.weight).slice(0, 6).map((f) => T.listItem(f.text, f.area));

  return {
    headline,
    paragraphs: [p1, p2, p3, p4, p5].filter(Boolean),
    strengths: topN(strengths),
    challenges: topN(challenges),
    opportunities,
  };
}

// ---------------------------------------------------------------- entry

/**
 * @param {object} input { chart, shadbala, yogas, dashaTimeline, gender, marriageType, asOfJD, lang }
 */
function analyzeHoroscope({ chart, shadbala, yogas = [], dashaTimeline, gender, marriageType = null, asOfJD = null, lang = 'en' }) {
  const T = getPack(lang);
  const jd = asOfJD ?? nowJD();
  const periods = currentPeriods(dashaTimeline, jd);
  const houses = analyzeHouses(T, chart, shadbala);
  const planets = analyzePlanets(T, chart, shadbala);
  const ctx = { chart, shadbala, houses, yogas, periods, marriageType, gender };
  const areas = analyzeAreas(T, ctx);
  const interactions = buildInteractions(T, ctx, planets);
  const overall = buildOverall(T, ctx, planets, areas, interactions);
  const moonPl = chart.planets.Moon;

  return {
    methodVersion: METHOD_VERSION,
    lang: T.lang,
    summary: {
      lagna: T.sign(chart.lagna.sign),
      lagnaLord: chart.houseLords[1],
      lagnaLordLabel: T.planet(chart.houseLords[1]),
      moonSign: T.sign(moonPl.sign),
      moonNakshatra: T.moonNakshatraLabel(T.nak(moonPl.nakshatra.index), moonPl.nakshatra.pada),
      sunSign: T.sign(chart.planets.Sun.sign),
      currentPeriod: periods ? T.periodLabel(periods.md.lord, periods.ad ? periods.ad.lord : null) : null,
    },
    overall,
    areas: areas.map(({ _factors, ...rest }) => rest),
    houses,
    planets,
    interactions,
    disclaimer: T.disclaimer,
  };
}

module.exports = {
  analyzeHoroscope, METHOD_VERSION, planetStrength, strengthLabel, activatedHouses, currentPeriods,
};
