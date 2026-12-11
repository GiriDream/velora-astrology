/**
 * astro/timeline.js — Deep Dasha-Bhukti Analyzer, 10-Yr Zone Predictor & Past Life Audit
 * ----------------------------------------------------------------------------
 * Combines:
 *   - Vimshottari MD/AD/PD lordship, natal dignity, D9/D10 support & Shadbala
 *   - Nakshatra Tara Bala (1..9 cycle from Janma Nakshatra)
 *   - Multi-factor Gochara (Jupiter, Saturn, Rahu, Ketu + Sade Sati + Double Transit)
 *   - Detected Yoga activations
 */
const C = require('../constants/astro');
const { ordinal } = require('./text');
const { getPeriodAt, listAntardashas } = require('./dasha');
const { scoreTransitSnapshot, checkDoubleTransit } = require('./transit');
const { houseOf, signOfHouse, signLord } = require('./chart');
const { formatRange, nowJD, safeJdToISO, addYearsToJD } = require('./time');

const round = (x, d = 3) => Math.round(x * 10 ** d) / 10 ** d;
const clamp = (x, min, max) => Math.max(min, Math.min(max, x));

const TARA_TABLE = [
  null,
  { name: 'Janma', quality: 'neutral', score: 0.0, note: 'Personal vitality & identity focus' },
  { name: 'Sampat', quality: 'favorable', score: 0.14, note: 'Wealth, resources & smooth gains' },
  { name: 'Vipat', quality: 'challenging', score: -0.14, note: 'Obstacles requiring careful navigation' },
  { name: 'Kshema', quality: 'favorable', score: 0.12, note: 'Wellbeing, stability & protection' },
  { name: 'Pratyak', quality: 'challenging', score: -0.1, note: 'Friction, delays or sudden shifts' },
  { name: 'Sadhana', quality: 'favorable', score: 0.13, note: 'Effort converting into achievement' },
  { name: 'Naidhana', quality: 'challenging', score: -0.16, note: 'High transformation & testing phase' },
  { name: 'Mitra', quality: 'favorable', score: 0.12, note: 'Supportive alliances & mentors' },
  { name: 'Parama Mitra', quality: 'favorable', score: 0.15, note: 'Strong grace & auspicious breakthroughs' },
];

function taraBalaOf(planetNakIdx, moonNakIdx) {
  if (planetNakIdx == null || moonNakIdx == null) return null;
  const num = ((planetNakIdx - moonNakIdx + 27) % 27) % 9 + 1;
  return { number: num, ...TARA_TABLE[num] };
}

/**
 * Deterministic [-1, 1] strength/beneficence score for a single Dasha lord.
 */
function scoreLord(lord, chart, shadbala) {
  const p = chart.planets[lord];
  if (!p) return 0;

  let score = 0;
  if (C.SEVEN_PLANETS.includes(lord)) {
    const ls = chart.lordshipScores?.[lord] ?? 0;
    score += clamp(ls / 3, -0.4, 0.4);
  } else {
    const disp = chart.helpers ? chart.helpers.dispositor(lord) : signLord(p.sign);
    const dispLs = chart.lordshipScores?.[disp] ?? 0;
    score += clamp(dispLs / 4, -0.28, 0.28);
    if ([3, 6, 10, 11].includes(p.house)) score += 0.2;
  }

  // Natal house placement
  if (C.TRIKONA.includes(p.house)) score += 0.22;
  else if (C.KENDRA.includes(p.house)) score += 0.16;
  else if (p.house === 11) score += 0.18;
  else if (p.house === 2) score += 0.1;
  else if (C.DUSTHANA.includes(p.house)) score -= 0.2;

  // D1 & D9 Dignity
  if (p.dignity === 'exalted') score += 0.22;
  else if (p.dignity === 'moolatrikona') score += 0.18;
  else if (p.dignity === 'own') score += 0.15;
  else if (p.dignity === 'debilitated') score -= 0.2;
  if (p.combust) score -= 0.14;

  const d9P = chart.divisional?.D9?.planets?.[lord];
  if (d9P) {
    if (d9P.sign === p.sign) score += 0.1; // Vargottama
    if (['exalted', 'own', 'moolatrikona'].includes(d9P.dignity)) score += 0.08;
    else if (d9P.dignity === 'debilitated') score -= 0.08;
  }

  // Tara Bala from Janma Nakshatra
  const tb = taraBalaOf(p.nakshatra?.index, chart.nakshatra?.index);
  if (tb) score += tb.score;

  // Shadbala ratio
  const sb = shadbala?.planets?.[lord];
  if (sb && Number.isFinite(sb.ratio)) {
    score += clamp((sb.ratio - 1) * 0.22, -0.16, 0.18);
  }

  return round(clamp(score, -1, 1), 3);
}

/**
 * Score a Mahadasha + Antardasha pair (55% MD, 45% AD + mutual axis + Yoga triggers).
 */
function scoreDashaPair(mdLord, adLord, chart, shadbala, yogas = []) {
  const sMd = scoreLord(mdLord, chart, shadbala);
  const sAd = scoreLord(adLord, chart, shadbala);
  let base = 0.55 * sMd + 0.45 * sAd;

  const mdSign = chart.planets[mdLord]?.sign;
  const adSign = chart.planets[adLord]?.sign;
  if (mdSign !== undefined && adSign !== undefined) {
    const relHouse = houseOf(adSign, mdSign);
    if ([1, 5, 9, 4, 7, 10, 3, 11].includes(relHouse)) base += 0.08;
    else if ([6, 8, 12].includes(relHouse)) base -= 0.12; // Shadashtaka / Dwirdwadasha friction
  }

  const matchingYogas = yogas.filter(
    (y) => !y.cancelled && y.formingPlanets.includes(adLord) && (y.formingPlanets.includes(mdLord) || y.strength === 'High')
  );
  for (const y of matchingYogas) {
    base += y.polarity === 'benefic' ? 0.1 : (y.polarity === 'challenging' ? -0.09 : 0);
  }

  return round(clamp(base, -1, 1), 3);
}

function describeLord(lord, chart, shadbala) {
  const p = chart.planets[lord];
  if (!p) return null;
  const owns = chart.lordships?.[lord] || [];
  const sb = shadbala?.planets?.[lord];
  const d9P = chart.divisional?.D9?.planets?.[lord];
  const d10P = chart.divisional?.D10?.planets?.[lord];
  const taraBala = taraBalaOf(p.nakshatra?.index, chart.nakshatra?.index);
  return {
    planet: lord,
    sign: p.signName,
    house: p.house,
    ownsHouses: owns,
    functionalNature: chart.functionalNature?.[lord] || 'node',
    dignity: p.dignity,
    retrograde: p.retrograde,
    combust: p.combust,
    nakshatra: p.nakshatra?.name,
    pada: p.nakshatra?.pada,
    taraBala,
    d9Sign: d9P?.signName || null,
    d9Dignity: d9P?.dignity || null,
    d10Sign: d10P?.signName || null,
    aspectsReceived: chart.aspectsOn?.[lord] || [],
    shadbalaRatio: sb ? sb.ratio : null,
    score: scoreLord(lord, chart, shadbala),
  };
}

function buildDashaInsights(mdInfo, adInfo, pdInfo, chart, gochara) {
  const insights = [];
  if (mdInfo && adInfo) {
    const mdSign = chart.planets[mdInfo.planet]?.sign;
    const adSign = chart.planets[adInfo.planet]?.sign;
    const rel = houseOf(adSign, mdSign);
    if ([6, 8, 12].includes(rel)) {
      insights.push(`${adInfo.planet} sits ${ordinal(rel)} from ${mdInfo.planet} (${rel === 6 || rel === 8 ? 'Shadashtaka' : 'Dwirdwadasha'} axis): calls for deliberate pacing, adaptability, and avoiding abrupt decisions.`);
    } else {
      insights.push(`${adInfo.planet} sits ${ordinal(rel)} from ${mdInfo.planet}: harmonious planetary alignment supporting tangible progress.`);
    }
  }
  if (adInfo?.taraBala) {
    insights.push(`Nakshatra Tara Bala for Bhukti lord ${adInfo.planet}: ${adInfo.taraBala.name} Tara (${adInfo.taraBala.quality}) — ${adInfo.taraBala.note}.`);
  }
  if (adInfo && (adInfo.house === 12 || adInfo.ownsHouses.includes(12))) {
    insights.push(`${adInfo.planet} activates the 12th house: strong emphasis on foreign/MNC collaboration, remote tech, research, or structured expense planning.`);
  }
  if (mdInfo && mdInfo.house === 8) {
    insights.push(`Mahadasha lord ${mdInfo.planet} in the 8th house deepens intuition, research, and behind-the-scenes resilience while bringing sudden turning points.`);
  }
  if (gochara?.specialPhases?.length) {
    insights.push(`Live Gochara overlay: ${gochara.specialPhases.map((p) => `${p.name} (${p.phase})`).join('; ')}.`);
  }
  if (pdInfo) {
    insights.push(`Micro-trigger Pratyantardasha (${pdInfo.planet}, ${pdInfo.sign} H${pdInfo.house}) sharpens day-to-day focus through ${pdInfo.nakshatra}.`);
  }
  return insights;
}

/**
 * Analyze the currently running Mahadasha / Antardasha / Pratyantardasha
 * combined with current Gochara.
 */
function analyzeCurrentDasha({ chart, shadbala, dashaTimeline, gochara, yogas = [], targetJD = nowJD() }) {
  const active = getPeriodAt(dashaTimeline, targetJD);
  if (!active) return null;

  const mdInfo = describeLord(active.mahadasha.lord, chart, shadbala);
  const adInfo = active.antardasha ? describeLord(active.antardasha.lord, chart, shadbala) : null;
  const pdInfo = active.pratyantardasha ? describeLord(active.pratyantardasha.lord, chart, shadbala) : null;

  const dashaScore = adInfo
    ? scoreDashaPair(mdInfo.planet, adInfo.planet, chart, shadbala, yogas)
    : mdInfo.score;
  const transitScore = gochara?.compositeScore ?? 0;
  const combinedScore = round(clamp(C.ZONE_WEIGHTS.dasha * dashaScore + C.ZONE_WEIGHTS.transit * transitScore, -1, 1), 3);

  const zone = combinedScore >= C.ZONE_THRESHOLDS.green
    ? 'green'
    : combinedScore <= C.ZONE_THRESHOLDS.red
      ? 'red'
      : 'yellow';

  const activeHouses = [...new Set([
    mdInfo.house, ...(mdInfo.ownsHouses || []),
    ...(adInfo ? [adInfo.house, ...(adInfo.ownsHouses || [])] : []),
  ])].sort((a, b) => a - b);

  const themes = [];
  if (activeHouses.includes(10) || activeHouses.includes(6)) themes.push('Career responsibility, leadership visibility, and skill execution');
  if (activeHouses.includes(2) || activeHouses.includes(11)) themes.push('Financial flow, income growth, and network gains');
  if (activeHouses.includes(7) || activeHouses.includes(5)) themes.push('Partnerships, relationships, or creative/advisory milestones');
  if (activeHouses.includes(4) || activeHouses.includes(9)) themes.push('Home, property, higher learning, or long-distance travel');
  if (activeHouses.includes(8) || activeHouses.includes(12)) themes.push('Inner transformation, deep research, foreign/remote channels, and expense discipline');
  if (!themes.length) themes.push('Personal vitality, self-development, and gradual steady progress');

  const insights = buildDashaInsights(mdInfo, adInfo, pdInfo, chart, gochara);

  return {
    asOfISO: safeJdToISO(targetJD),
    label: active.label,
    mahadasha: { ...active.mahadasha, rangeLabel: formatRange(active.mahadasha.startJD, active.mahadasha.endJD), details: mdInfo },
    antardasha: active.antardasha ? { ...active.antardasha, rangeLabel: formatRange(active.antardasha.startJD, active.antardasha.endJD), details: adInfo } : null,
    pratyantardasha: active.pratyantardasha ? { ...active.pratyantardasha, rangeLabel: formatRange(active.pratyantardasha.startJD, active.pratyantardasha.endJD), details: pdInfo } : null,
    activeHouses,
    themes,
    insights,
    scores: { dashaScore, transitScore, combinedScore, zone },
  };
}

function classifyZone(score) {
  if (score >= C.ZONE_THRESHOLDS.green) return 'green';
  if (score <= C.ZONE_THRESHOLDS.red) return 'red';
  return 'yellow';
}

function summarizeWindowThemes(mdLord, adLord, chart, zone, activeYogas, transitAlerts) {
  const houses = [...new Set([
    chart.planets[mdLord]?.house, ...(chart.lordships?.[mdLord] || []),
    chart.planets[adLord]?.house, ...(chart.lordships?.[adLord] || []),
  ])].filter(Boolean);

  const focus = [];
  if (houses.includes(10) || houses.includes(6)) focus.push('Career & Work');
  if (houses.includes(2) || houses.includes(11)) focus.push('Wealth & Gains');
  if (houses.includes(7)) focus.push('Marriage & Partnerships');
  if (houses.includes(5) || houses.includes(9)) focus.push('Fortune & Education');
  if (houses.includes(4)) focus.push('Home & Assets');
  if (houses.includes(8) || houses.includes(12)) focus.push('Restructuring / Foreign');
  if (!focus.length) focus.push('Personal Growth');

  const advice = zone === 'green'
    ? 'Favorable momentum — ideal for career leaps, launches, commitments, and strategic investments.'
    : zone === 'red'
      ? 'Caution period — pace major financial risks, prioritize health & contingency buffers, and build quietly.'
      : 'Balanced period — steady incremental execution works best; lay groundwork for upcoming peak windows.';

  return {
    focusAreas: focus,
    activeYogaNames: activeYogas.map((y) => y.name),
    transitAlerts,
    guidance: advice,
  };
}

// ===========================================================================
// 10-year Best-Time scan (Green / Yellow / Red zones)
// ===========================================================================
const { computeAshtakavarga } = require('./ashtakavarga');
const { getTransitTimeline, intervalAt } = require('./transitIntervals');

const DAY = 1;
const SCAN_STEP_DAYS = 7;
const MIN_ZONE_DAYS = 42;

const HOUSE_AREA = {
  1: 'Self & Health', 2: 'Wealth & Gains', 3: 'Effort & Skills', 4: 'Home & Assets', 5: 'Education & Creativity',
  6: 'Career & Work', 7: 'Marriage & Partnerships', 8: 'Restructuring', 9: 'Fortune & Education', 10: 'Career & Work',
  11: 'Wealth & Gains', 12: 'Foreign & Expenses',
};

function activeHousesOf(chart, ...lords) {
  const set = new Set();
  for (const l of lords) {
    if (!l) continue;
    (chart.lordships?.[l] || []).forEach((x) => set.add(x));
    if (chart.planets[l]) set.add(chart.planets[l].house);
  }
  return set;
}

function guidanceFor(zone, areas) {
  const has = (n) => areas.includes(n);
  if (zone === 'green') {
    const doNow = [];
    if (has('Career & Work')) doNow.push('job changes, promotions, new responsibilities');
    if (has('Wealth & Gains')) doNow.push('income decisions, investments, negotiations');
    if (has('Marriage & Partnerships')) doNow.push('commitments and partnership decisions');
    if (has('Fortune & Education')) doNow.push('studies, exams, long-distance plans');
    if (has('Home & Assets')) doNow.push('property and home decisions');
    const list = doNow.length ? doNow.join('; ') : 'launches and major decisions you have prepared for';
    return `Favourable momentum. Best used for: ${list}.`;
  }
  if (zone === 'red') {
    const hold = [];
    if (has('Wealth & Gains') || has('Career & Work')) hold.push('risky money moves and abrupt job quits');
    if (has('Marriage & Partnerships')) hold.push('rushed relationship decisions');
    if (has('Foreign & Expenses') || has('Restructuring')) hold.push('large unplanned expenses');
    const list = hold.length ? hold.join('; ') : 'big irreversible decisions';
    return `Caution period (relative to your own next 10 years). Slow down on: ${list}. Keep buffers, protect health, and build quietly.`;
  }
  return 'Balanced period. Steady execution works best; prepare groundwork for the green windows ahead.';
}

/**
 * Scan the next `horizonYears` week by week using the true Dasha tree (MD > AD > PD),
 * exact Jupiter/Saturn/Node ingress dates, Ashtakavarga strength and yoga triggers;
 * then merge into Green / Yellow / Red windows with exact dates.
 *
 * Zones are RELATIVE to the person's own baseline (mean ± 0.6 sigma over the horizon) so that
 * green and red windows are meaningful instead of every period collapsing into "moderate".
 */
function computeFutureTimeline({
  chart, shadbala, dashaTimeline, yogas, ephemeris,
  transitTimeline = null, startJD = nowJD(), horizonYears = 10,
}) {
  const endJD = addYearsToJD(startJD, horizonYears);
  const tl = transitTimeline || getTransitTimeline({ ephemeris, startJD: startJD - 30, endJD: endJD + 30 });
  const av = computeAshtakavarga(chart);
  const moonSign = chart.rasi.sign;
  const lagnaSign = chart.lagna.sign;

  const pairCache = new Map();
  const lordCache = new Map();
  const houseCache = new Map();
  const ivScore = new WeakMap();
  const ivDouble = new WeakMap();

  const pair = (md, ad) => {
    const k = `${md}|${ad}`;
    if (!pairCache.has(k)) pairCache.set(k, scoreDashaPair(md, ad, chart, shadbala, yogas));
    return pairCache.get(k);
  };
  const lordS = (l) => {
    if (!lordCache.has(l)) lordCache.set(l, scoreLord(l, chart, shadbala));
    return lordCache.get(l);
  };
  const housesFor = (md, ad) => {
    const k = `${md}|${ad}`;
    if (!houseCache.has(k)) houseCache.set(k, activeHousesOf(chart, md, ad));
    return houseCache.get(k);
  };
  const transitOf = (iv) => {
    if (!ivScore.has(iv)) ivScore.set(iv, scoreTransitSnapshot(iv.signs, moonSign, av));
    return ivScore.get(iv);
  };
  const doubleOf = (iv) => {
    if (!ivDouble.has(iv)) {
      const set = new Set();
      for (let hh = 1; hh <= 12; hh++) {
        if (checkDoubleTransit(iv.signs.Jupiter, iv.signs.Saturn, signOfHouse(hh, lagnaSign)).active) set.add(hh);
      }
      ivDouble.set(iv, set);
    }
    return ivDouble.get(iv);
  };

  // Yoga manifest spans inside the horizon
  const yogaSpans = [];
  for (const y of yogas || []) {
    if (y.cancelled || y.polarity === 'neutral') continue;
    for (const w of y.activationWindows || []) {
      for (const m of w.manifestWindows || []) {
        if (m.endJD > startJD && m.startJD < endJD) {
          yogaSpans.push({ startJD: m.startJD, endJD: m.endJD, polarity: y.polarity, conf: w.confidence, name: y.name, id: y.id });
        }
      }
    }
  }

  // ---- 1. weekly scan ----
  const raw = [];
  for (let jd = startJD; jd < endJD; jd += SCAN_STEP_DAYS * DAY) {
    const per = getPeriodAt(dashaTimeline, jd);
    if (!per?.mahadasha || !per.antardasha) continue;
    const md = per.mahadasha.lord;
    const ad = per.antardasha.lord;
    const pd = per.pratyantardasha?.lord;
    const iv = intervalAt(tl, jd);
    const t = transitOf(iv);

    const dasha = pd ? 0.8 * pair(md, ad) + 0.2 * lordS(pd) : pair(md, ad);

    // double-transit bonus on houses activated by the running MD/AD lords
    const act = housesFor(md, ad);
    const dbl = doubleOf(iv);
    let dBonus = 0;
    for (const hh of act) {
      if (!dbl.has(hh)) continue;
      if ([1, 2, 5, 9, 10, 11].includes(hh)) dBonus += 0.05;
      else if ([6, 8, 12].includes(hh)) dBonus -= 0.04;
    }
    dBonus = clamp(dBonus, -0.08, 0.15);

    let yBonus = 0;
    const activeYogas = [];
    for (const ys of yogaSpans) {
      if (jd >= ys.startJD && jd < ys.endJD) {
        yBonus += (ys.polarity === 'benefic' ? 0.06 : -0.05) * ys.conf;
        activeYogas.push(ys);
      }
    }
    yBonus = clamp(yBonus, -0.1, 0.12);

    const composite = clamp(C.ZONE_WEIGHTS.dasha * dasha + C.ZONE_WEIGHTS.transit * t.score + dBonus + yBonus, -1, 1);
    raw.push({ jd, md, ad, pd, iv, dasha, transit: t.score, composite, activeYogas, dbl, housesFromMoon: t.housesFromMoon });
  }
  if (!raw.length) {
    return { horizonYears, generatedAtISO: safeJdToISO(startJD), windows: [], monthly: [], summary: { greenCount: 0, yellowCount: 0, redCount: 0, peakWindow: null, cautionWindow: null } };
  }

  // ---- 2. smooth (3-point) + relative thresholds ----
  const smooth = raw.map((r, i) => {
    const a = raw[Math.max(0, i - 1)].composite;
    const b = r.composite;
    const c = raw[Math.min(raw.length - 1, i + 1)].composite;
    return (a + 2 * b + c) / 4;
  });
  const mean = smooth.reduce((x, y) => x + y, 0) / smooth.length;
  const sigma = Math.sqrt(smooth.reduce((x, y) => x + (y - mean) ** 2, 0) / smooth.length) || 0.05;
  const hi = mean + 0.6 * sigma;
  const lo = mean - 0.6 * sigma;
  const zoneOf = (v) => (v >= hi && v > 0 ? 'green' : (v <= lo && v < 0.2 ? 'red' : 'yellow'));
  raw.forEach((r, i) => { r.smooth = smooth[i]; r.zone = zoneOf(smooth[i]); });

  // ---- 3. merge into runs, absorb runs shorter than MIN_ZONE_DAYS ----
  let runs = [];
  for (const r of raw) {
    const last = runs[runs.length - 1];
    if (last && last.zone === r.zone) last.items.push(r);
    else runs.push({ zone: r.zone, items: [r] });
  }
  const runDays = (run) => run.items.length * SCAN_STEP_DAYS;
  let changed = true;
  while (changed && runs.length > 1) {
    changed = false;
    for (let i = 0; i < runs.length; i++) {
      if (runDays(runs[i]) >= MIN_ZONE_DAYS) continue;
      const prev = runs[i - 1];
      const next = runs[i + 1];
      const target = prev && next ? (runDays(prev) >= runDays(next) ? prev : next) : (prev || next);
      if (!target) continue;
      target.items = [...target.items, ...runs[i].items].sort((a, b) => a.jd - b.jd);
      runs.splice(i, 1);
      // merge neighbours that now share a zone
      for (let j = runs.length - 1; j > 0; j--) {
        if (runs[j].zone === runs[j - 1].zone) {
          runs[j - 1].items = [...runs[j - 1].items, ...runs[j].items].sort((a, b) => a.jd - b.jd);
          runs.splice(j, 1);
        }
      }
      changed = true;
      break;
    }
  }

  // ---- 4. build window objects ----
  const SIGN_NAMES = C.SIGNS;
  const windows = runs.map((run) => {
    const items = run.items;
    const wStart = items[0].jd;
    const wEnd = Math.min(endJD, items[items.length - 1].jd + SCAN_STEP_DAYS);
    const avg = (k) => items.reduce((a, r) => a + r[k], 0) / items.length;
    const compositeScore = round(avg('smooth'), 3);

    // dasha segments
    const segs = [];
    for (const r of items) {
      const label = `${r.md}-${r.ad}`;
      const last = segs[segs.length - 1];
      if (last && last.label === label) last.endJD = r.jd + SCAN_STEP_DAYS;
      else segs.push({ label, mdLord: r.md, adLord: r.ad, startJD: r.jd, endJD: r.jd + SCAN_STEP_DAYS });
    }
    segs.forEach((s) => { s.endJD = Math.min(s.endJD, wEnd); s.rangeLabel = formatRange(s.startJD, s.endJD); });
    const dominant = [...segs].sort((a, b) => (b.endJD - b.startJD) - (a.endJD - a.startJD))[0];

    // transit events (ingresses) inside the window
    const triggers = [];
    let prevIv = null;
    for (const r of items) {
      if (prevIv && r.iv !== prevIv) {
        const a = prevIv.signs;
        const b = r.iv.signs;
        const when = safeJdToISO(r.iv.startJD).slice(0, 10);
        if (a.Jupiter !== b.Jupiter) {
          triggers.push({ date: when, text: `Jupiter enters ${SIGN_NAMES[b.Jupiter]} (house ${houseOf(b.Jupiter, moonSign)} from Moon)` });
        }
        if (a.Saturn !== b.Saturn) {
          triggers.push({ date: when, text: `Saturn enters ${SIGN_NAMES[b.Saturn]} (house ${houseOf(b.Saturn, moonSign)} from Moon)` });
        }
        if (a.Rahu !== b.Rahu) triggers.push({ date: when, text: `Rahu enters ${SIGN_NAMES[b.Rahu]}` });
      }
      prevIv = r.iv;
    }
    for (let i = 1; i < segs.length; i++) {
      triggers.push({ date: safeJdToISO(segs[i].startJD).slice(0, 10), text: `Bhukti changes to ${segs[i].label}` });
    }
    triggers.sort((x, y) => x.date.localeCompare(y.date));

    // alerts
    const half = items.length / 2;
    const transitAlerts = [];
    if (items.filter((r) => [12, 1, 2].includes(r.housesFromMoon.Saturn)).length > half) transitAlerts.push('Sade Sati');
    if (items.some((r) => r.housesFromMoon.Saturn === 8)) transitAlerts.push('Ashtama Sani');
    if (items.some((r) => r.housesFromMoon.Saturn === 4)) transitAlerts.push('Ardhashtama Sani');
    if (items.filter((r) => [2, 5, 7, 9, 11].includes(r.housesFromMoon.Jupiter)).length > half) transitAlerts.push('Guru Bala');

    // double-transit houses present for a meaningful share of the window
    const dtCount = {};
    items.forEach((r) => r.dbl.forEach((hh) => { dtCount[hh] = (dtCount[hh] || 0) + 1; }));
    const doubleTransitHouses = Object.entries(dtCount)
      .filter(([, n]) => n / items.length >= 0.35)
      .map(([hh]) => Number(hh))
      .sort((a, b) => a - b);

    // yogas whose manifest spans touch this window
    const yogaNames = [...new Set(items.flatMap((r) => r.activeYogas.map((y) => y.name)))];

    const lordHouses = new Set();
    segs.forEach((s) => activeHousesOf(chart, s.mdLord, s.adLord).forEach((x) => lordHouses.add(x)));
    const focusAreas = [...new Set(
      [...doubleTransitHouses, ...[...lordHouses].sort((a, b) => a - b)].map((x) => HOUSE_AREA[x]).filter(Boolean)
    )].slice(0, 4);

    return {
      dashaLabel: dominant.label,
      mdLord: dominant.mdLord,
      adLord: dominant.adLord,
      segments: segs.map((s) => ({ dashaLabel: s.label, rangeLabel: s.rangeLabel, startDate: safeJdToISO(s.startJD), endDate: safeJdToISO(s.endJD) })),
      startJD: round(wStart),
      endJD: round(wEnd),
      startDate: safeJdToISO(wStart),
      endDate: safeJdToISO(wEnd),
      rangeLabel: formatRange(wStart, wEnd),
      durationMonths: Math.max(1, Math.round((wEnd - wStart) / 30.44)),
      dashaScore: round(avg('dasha'), 3),
      transitScore: round(avg('transit'), 3),
      compositeScore,
      zone: run.zone,
      intensity: Math.abs(compositeScore - mean) > 1.2 * sigma ? 'strong' : 'moderate',
      focusAreas: focusAreas.length ? focusAreas : ['Personal Growth'],
      doubleTransitHouses,
      activeYogaNames: yogaNames.slice(0, 5),
      transitAlerts,
      triggers: triggers.slice(0, 6),
      guidance: guidanceFor(run.zone, focusAreas),
    };
  });

  // ---- 5. month-by-month strip for visual timeline ----
  const monthly = [];
  const byMonth = new Map();
  for (const r of raw) {
    const d = new Date((r.jd - 2440587.5) * 86400000);
    const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
    if (!byMonth.has(key)) byMonth.set(key, []);
    byMonth.get(key).push(r);
  }
  for (const [key, arr] of byMonth) {
    const counts = { green: 0, yellow: 0, red: 0 };
    arr.forEach((r) => { counts[r.zone] += 1; });
    const zone = Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0];
    monthly.push({ key, zone, score: round(arr.reduce((a, r) => a + r.smooth, 0) / arr.length, 3) });
  }

  const sizeable = windows.filter((w) => w.durationMonths >= 2);
  const pool = sizeable.length ? sizeable : windows;
  const peakWindow = [...pool].sort((a, b) => b.compositeScore - a.compositeScore)[0] || null;
  const cautionWindow = [...pool].sort((a, b) => a.compositeScore - b.compositeScore)[0] || null;

  return {
    horizonYears,
    generatedAtISO: safeJdToISO(startJD),
    method: 'Weekly scan of MD>AD>PD + exact Jupiter/Saturn/Node ingress + Ashtakavarga + yoga triggers; zones are relative to your own 10-year baseline.',
    baseline: { mean: round(mean, 3), sigma: round(sigma, 3), greenAbove: round(hi, 3), redBelow: round(lo, 3) },
    windows,
    monthly,
    summary: {
      greenCount: windows.filter((w) => w.zone === 'green').length,
      yellowCount: windows.filter((w) => w.zone === 'yellow').length,
      redCount: windows.filter((w) => w.zone === 'red').length,
      peakWindow,
      cautionWindow,
    },
  };
}

// ===========================================================================
// Past Event Validation ("Life Audit")
// ===========================================================================
const AREAS = {
  career: { label: 'Career & Status', houses: [10, 6, 11], karakas: ['Saturn', 'Sun'], minAge: 18 },
  marriage: { label: 'Marriage & Relationships', houses: [7], karakas: ['Venus', 'Jupiter'], minAge: 18 },
  education: { label: 'Education & Fortune', houses: [4, 5, 9], karakas: ['Jupiter', 'Mercury'] },
  home: { label: 'Home, Property & Relocation', houses: [4, 12], karakas: ['Moon', 'Mars'] },
  wealth: { label: 'Income & Wealth', houses: [2, 11], karakas: ['Jupiter', 'Venus'], minAge: 18 },
  crisis: { label: 'Health, Loss & Transformation', houses: [6, 8, 12], karakas: ['Saturn', 'Rahu'] },
};

const THEMES = {
  career: {
    favorable: 'A step up at work: a new role, promotion, change of employer, or a clear jump in responsibility or recognition.',
    challenging: 'Pressure at work: a forced job change, delay or setback in position, or heavy workload and restructuring.',
  },
  marriage: {
    favorable: 'A relationship milestone: meeting someone important, engagement or marriage, or a clear deepening of commitment.',
    challenging: 'Strain in a close partnership: distance, separation, or a delay or renegotiation of commitment.',
  },
  education: {
    favorable: 'Progress in studies or exams, a helpful mentor, or good fortune opening a path (including studying or travelling far from home).',
    challenging: 'An interruption or change of study direction, exam pressure, or a gap in luck that needed patience.',
  },
  home: {
    favorable: 'A change of residence, a property or vehicle matter, or a positive shift in the family home situation.',
    challenging: 'Disruption at home: relocation under pressure, family tension, or a property or domestic problem.',
  },
  wealth: {
    favorable: 'A noticeable rise in income or savings, a windfall, or a new income source.',
    challenging: 'Financial strain: a large expense, blocked income, or a loss that forced budgeting.',
  },
  crisis: {
    favorable: 'A hard patch that turned into a gain: recovery, an unexpected benefit after difficulty, or a fresh start.',
    challenging: 'A health issue, family crisis, loss, or sudden reset that changed your priorities.',
  },
};

const listLordsOfHouses = (chart, houses) => new Set(houses.map((hh) => chart.houseLords?.[hh]).filter(Boolean));
const listOccupants = (chart, houses) => new Set(houses.flatMap((hh) => chart.houses[hh - 1]?.planets || []));

function areaRelevance(lord, areaKey, chart, gender) {
  const A = AREAS[areaKey];
  if (listLordsOfHouses(chart, A.houses).has(lord)) return 1;
  if (listOccupants(chart, A.houses).has(lord)) return 0.7;
  let karakas = A.karakas;
  if (areaKey === 'marriage') karakas = gender === 'female' ? ['Jupiter'] : gender === 'male' ? ['Venus'] : ['Venus', 'Jupiter'];
  if (karakas.includes(lord)) return 0.5;
  return 0;
}

function longitudeWindows({ ephemeris, body, natalLon, orb, startJD, endJD, stepDays = 10, mergeGapDays = 120 }) {
  const out = [];
  let open = null;
  const angDiff = (a, b) => Math.abs(((a - b + 540) % 360) - 180);
  for (let jd = startJD; jd <= endJD; jd += stepDays) {
    const lon = ephemeris.longitudes ? ephemeris.longitudes(jd, [body])[body] : ephemeris.positions(jd)[body].longitude;
    const near = angDiff(lon, natalLon) <= orb;
    if (near && !open) open = { startJD: jd, endJD: jd };
    if (near && open) open.endJD = jd;
    if (!near && open) { out.push(open); open = null; }
  }
  if (open) out.push(open);
  // merge windows closer than 120 days (retrograde passes belong to one event)
  const merged = [];
  for (const w of out) {
    const last = merged[merged.length - 1];
    if (last && w.startJD - last.endJD < mergeGapDays) last.endJD = w.endJD;
    else merged.push({ ...w });
  }
  return merged;
}

/** Group passes closer than `gapDays` (direct/retro/direct) and keep the longest pass of each cluster. */
function clusterPasses(windows, gapDays = 300) {
  const clusters = [];
  for (const w of windows) {
    const last = clusters[clusters.length - 1];
    if (last && w.startJD - last.endJD < gapDays) { last.passes.push(w); last.endJD = w.endJD; }
    else clusters.push({ startJD: w.startJD, endJD: w.endJD, passes: [w] });
  }
  return clusters.map((c) => {
    const main = [...c.passes].sort((a, b) => (b.endJD - b.startJD) - (a.endJD - a.startJD))[0];
    return { startJD: main.startJD, endJD: main.endJD, clusterStartJD: c.startJD, clusterEndJD: c.endJD, passes: c.passes.length };
  });
}

/**
 * Past Event Validation ("Life Audit").
 * Builds candidate events from three classical sources, scores each by how many
 * independent factors agree, and returns the 3-5 strongest, each with a NARROW date window:
 *   A. Area events: dasha lord connected to a life area  AND  Jupiter+Saturn double transit on that
 *      area's houses (inside the matching Pratyantar when possible).
 *   B. Mahadasha changes (new chapter), scored by the change in lord strength.
 *   C. Saturn/Jupiter milestones: Saturn return, Sade Sati peak, Jupiter return.
 */
function computePastAudit({
  birthJD, chart, shadbala, dashaTimeline, yogas, ephemeris,
  transitTimeline = null, referenceJD = nowJD(), gender = 'other',
}) {
  const auditStart = addYearsToJD(birthJD, 15);
  if (referenceJD <= auditStart) {
    return {
      eligible: false,
      reason: 'Profile age is under 15 years; the past turning-point audit activates from age 15+.',
      events: [],
    };
  }
  const tl = transitTimeline || getTransitTimeline({ ephemeris, startJD: auditStart - 30, endJD: referenceJD + 30 });
  const av = computeAshtakavarga(chart);
  const lagnaSign = chart.lagna.sign;
  const moonSign = chart.rasi.sign;
  const ads = listAntardashas(dashaTimeline).filter((ad) => ad.endJD > auditStart && ad.startJD < referenceJD);
  if (!ads.length) return { eligible: false, reason: 'No completed Antardasha periods in audit range.', events: [] };

  const ageAt = (jd) => Math.round(((jd - birthJD) / 365.25) * 10) / 10;
  const clampEnd = (jd) => Math.min(jd, referenceJD);

  // double-transit spans per house across the audit range
  const dtSpans = {};
  for (let hh = 1; hh <= 12; hh++) {
    const sign = signOfHouse(hh, lagnaSign);
    const spans = [];
    for (const iv of tl) {
      if (iv.endJD <= auditStart || iv.startJD >= referenceJD) continue;
      if (checkDoubleTransit(iv.signs.Jupiter, iv.signs.Saturn, sign).active) {
        const s = Math.max(iv.startJD, auditStart);
        const e = clampEnd(iv.endJD);
        const last = spans[spans.length - 1];
        if (last && s - last.endJD < 21) last.endJD = e;
        else spans.push({ startJD: s, endJD: e });
      }
    }
    dtSpans[hh] = spans;
  }
  const inter = (a0, a1, b0, b1) => { const s = Math.max(a0, b0); const e = Math.min(a1, b1); return e - s >= 20 ? [s, e] : null; };

  const polarityOf = (md, ad, midJD) => {
    const per = intervalAt(tl, midJD);
    const t = scoreTransitSnapshot(per.signs, moonSign, av).score;
    const d = scoreDashaPair(md, ad, chart, shadbala, yogas);
    return 0.6 * d + 0.4 * t >= 0 ? 'favorable' : 'challenging';
  };

  const candidates = [];

  // ---- A. area events ----
  for (const ad of ads) {
    for (const [areaKey, A] of Object.entries(AREAS)) {
      const relAd = areaRelevance(ad.lord, areaKey, chart, gender);
      const relMd = areaRelevance(ad.mdLord, areaKey, chart, gender);
      if (relAd < 0.5 && relMd < 0.7) continue;

      // double-transit overlap with this Antardasha on any of the area's houses
      let best = null;
      const pds = (ad.pratyantardashas || []).filter((pd) => areaRelevance(pd.lord, areaKey, chart, gender) >= 0.7);
      for (const hh of A.houses) {
        for (const sp of dtSpans[hh] || []) {
          const o = inter(sp.startJD, sp.endJD, Math.max(ad.startJD, auditStart), clampEnd(ad.endJD));
          if (!o) continue;
          // tighten with a relevant Pratyantar when one overlaps
          let win = o;
          let pdLord = null;
          for (const pd of pds) {
            const o2 = inter(o[0], o[1], pd.startJD, pd.endJD);
            if (o2) { win = o2; pdLord = pd.lord; break; }
          }
          const cand = { house: hh, win, pdLord };
          if (!best || (win[1] - win[0]) > (best.win[1] - best.win[0]) || (pdLord && !best.pdLord)) best = cand;
        }
      }
      if (!best) continue;

      // age-appropriate events only (no career or marriage events in childhood)
      if (A.minAge) {
        const minJD = addYearsToJD(birthJD, A.minAge);
        if (best.win[1] - 20 <= minJD) continue;
        best.win = [Math.max(best.win[0], minJD), best.win[1]];
      }

      const mid = (best.win[0] + best.win[1]) / 2;
      const rel = Math.max(relAd, relMd * 0.75);
      let score = 1.0 * rel + 1.0 + (best.pdLord ? 0.5 : 0) + (relAd >= 1 && relMd >= 0.7 ? 0.3 : 0);
      const activeBenefic = (yogas || []).filter((y) => y.polarity === 'benefic' && !y.cancelled
        && y.activationWindows?.some((w) => w.mdLord === ad.mdLord && w.adLord === ad.lord));
      if (activeBenefic.length) score += 0.2;
      const factors = [
        `${ad.mdLord}-${ad.lord} Dasha-Bhukti${best.pdLord ? ` (Pratyantar ${best.pdLord})` : ''}`,
        `${ad.lord} is connected to ${A.label} (${relAd >= 1 ? 'rules' : relAd >= 0.7 ? 'occupies' : 'is karaka of'} house${A.houses.length > 1 ? 's' : ''} ${A.houses.join('/')})`,
        `Jupiter + Saturn double transit on the ${ordinal(best.house)} house`,
      ];
      if (activeBenefic.length) factors.push(`Activated ${activeBenefic[0].name}`);
      const polarity = polarityOf(ad.mdLord, ad.lord, mid);
      candidates.push({
        type: 'area', areaKey, category: A.label, score, win: best.win, mdLord: ad.mdLord, adLord: ad.lord,
        pdLord: best.pdLord, factors, polarity,
        theme: THEMES[areaKey][polarity],
      });
    }
  }

  // ---- B. Mahadasha changes ----
  const mds = dashaTimeline.mahadashas;
  for (let i = 1; i < mds.length; i++) {
    const md = mds[i];
    if (md.startJD <= auditStart || md.startJD >= referenceJD) continue;
    const prev = mds[i - 1];
    const delta = Math.abs(scoreLord(md.lord, chart, shadbala) - scoreLord(prev.lord, chart, shadbala));
    let bestArea = 'career';
    let bestRel = -1;
    for (const k of Object.keys(AREAS)) {
      const r = areaRelevance(md.lord, k, chart, gender);
      if (r > bestRel) { bestRel = r; bestArea = k; }
    }
    const win = [Math.max(md.startJD - 60, auditStart), clampEnd(md.startJD + 300)];
    const mid = (win[0] + win[1]) / 2;
    const polarity = polarityOf(md.lord, md.antardashas[0]?.lord || md.lord, mid);
    candidates.push({
      type: 'mahadasha', areaKey: bestArea, category: 'New Life Chapter (Mahadasha change)',
      score: 1.8 + 1.6 * delta + (bestRel >= 1 ? 0.3 : 0), win, mdLord: md.lord, adLord: md.antardashas[0]?.lord,
      factors: [
        `Mahadasha changes from ${prev.lord} to ${md.lord} (${safeJdToISO(md.startJD).slice(0, 10)})`,
        `${md.lord} rules house${(chart.lordships[md.lord] || []).length > 1 ? 's' : ''} ${(chart.lordships[md.lord] || []).join('/') || '-'} and sits in house ${chart.planets[md.lord]?.house}`,
      ],
      polarity,
      theme: `A new chapter begins as the ${md.lord} Mahadasha starts: focus, environment or company changes noticeably. ${THEMES[bestArea][polarity]}`,
    });
  }

  // ---- C. Saturn / Jupiter milestones ----
  const satNatal = chart.planets.Saturn.longitude;
  const jupNatal = chart.planets.Jupiter.longitude;
  const moonNatal = chart.planets.Moon.longitude;
  for (const w of clusterPasses(longitudeWindows({ ephemeris, body: 'Saturn', natalLon: satNatal, orb: 3, startJD: auditStart, endJD: referenceJD }))) {
    const age = ageAt((w.startJD + w.endJD) / 2);
    candidates.push({
      type: 'saturn_return', areaKey: 'career', category: 'Saturn Return (maturity test)', score: 3.2,
      win: [w.startJD, clampEnd(w.endJD + 30)], mdLord: null,
      factors: [`Transit Saturn returns to its natal position (age about ${Math.round(age)}; ${w.passes} pass${w.passes > 1 ? 'es' : ''} during ${formatRange(w.clusterStartJD, w.clusterEndJD)})`, 'Classical life-restructuring marker for career, relationships and responsibility'],
      polarity: 'challenging',
      theme: 'A maturity test: taking on serious responsibility, restructuring career or relationships, or leaving old patterns behind.',
    });
  }
  for (const w of clusterPasses(longitudeWindows({ ephemeris, body: 'Saturn', natalLon: moonNatal, orb: 3, startJD: auditStart, endJD: referenceJD }))) {
    candidates.push({
      type: 'sade_sati_peak', areaKey: 'crisis', category: 'Sade Sati Peak (Saturn over natal Moon)', score: 3.0,
      win: [w.startJD, clampEnd(w.endJD + 30)], mdLord: null,
      factors: ['Transit Saturn crosses the natal Moon (peak of Sade Sati)', 'Emotional pressure, slow results and forced restructuring are classical here'],
      polarity: 'challenging',
      theme: 'The heaviest Saturn phase: emotional or physical pressure, slower results, and a reset of priorities or relationships.',
    });
  }
  for (const w of clusterPasses(longitudeWindows({ ephemeris, body: 'Jupiter', natalLon: jupNatal, orb: 5, startJD: auditStart, endJD: referenceJD, stepDays: 10 }), 200)) {
    candidates.push({
      type: 'jupiter_return', areaKey: 'education', category: 'Jupiter Return (expansion)', score: 2.1,
      win: [w.startJD, clampEnd(w.endJD)], mdLord: null,
      factors: ['Transit Jupiter returns to its natal position (every ~12 years)', 'Classical marker of growth, opportunity and good fortune'],
      polarity: 'favorable',
      theme: 'An expansion phase: new opportunities, growth in knowledge, status or family, or a milestone you had been working toward.',
    });
  }

  // ---- select 3-5 spaced, varied events ----
  candidates.sort((a, b) => b.score - a.score);
  const picked = [];
  const perCat = {};
  const tryPick = (c) => {
    const mid = (c.win[0] + c.win[1]) / 2;
    if (picked.some((p) => Math.abs((p.win[0] + p.win[1]) / 2 - mid) < 330)) return false;
    if ((perCat[c.category] || 0) >= 2) return false;
    picked.push(c);
    perCat[c.category] = (perCat[c.category] || 0) + 1;
    return true;
  };
  // pass 1: the strongest universal milestones (Saturn return, Sade Sati peak, Mahadasha change...) - max 2
  let milestoneCount = 0;
  for (const c of candidates.filter((x) => x.type !== 'area')) {
    if (milestoneCount >= 2) break;
    if (tryPick(c)) milestoneCount += 1;
  }
  // pass 2: highest-scoring dasha+double-transit area events
  for (const c of candidates) {
    if (picked.length >= 5) break;
    tryPick(c);
  }
  picked.sort((a, b) => a.win[0] - b.win[0]);
  // very short windows are padded to ~2.5 months so a real-life event can reasonably be matched
  picked.forEach((c) => {
    const span = c.win[1] - c.win[0];
    if (span < 75) {
      const pad = (75 - span) / 2;
      c.win = [Math.max(auditStart, c.win[0] - pad), clampEnd(c.win[1] + pad)];
    }
  });

  const maxScore = Math.max(...picked.map((p) => p.score), 1);
  const events = picked.map((c, idx) => {
    const [s, e] = c.win;
    const per = getPeriodAt(dashaTimeline, (s + e) / 2);
    const dashaLabel = per ? per.label : `${c.mdLord || ''}-${c.adLord || ''}`;
    const rangeLabel = formatRange(s, e);
    return {
      eventId: `AUDIT_${c.type}_${c.areaKey}_${Math.round(s)}`,
      type: c.type,
      mdLord: per?.mahadasha?.lord || c.mdLord || null,
      adLord: per?.antardasha?.lord || c.adLord || null,
      dashaLabel,
      startJD: round(s),
      endJD: round(e),
      startDate: safeJdToISO(s),
      endDate: safeJdToISO(e),
      rangeLabel,
      ageRange: Math.round(ageAt(s)) === Math.round(ageAt(e)) ? `${Math.round(ageAt(s))}` : `${Math.round(ageAt(s))} to ${Math.round(ageAt(e))}`,
      category: c.category,
      areaKey: c.areaKey,
      predictedTheme: c.theme,
      astroBasis: c.factors.join(' • '),
      factors: c.factors,
      polarity: c.polarity,
      confidence: round(clamp(0.5 + 0.45 * (c.score / maxScore), 0.5, 0.95), 2),
      salience: round(c.score, 3),
      question: `Between ${rangeLabel}, did something like this happen: ${c.theme}`,
      order: idx + 1,
    };
  });

  return { eligible: true, method: 'Dasha lord relevance + Jupiter/Saturn double transit + Saturn/Jupiter milestones; windows are narrowed to the Pratyantar and transit overlap.', events };
}

module.exports = {
  taraBalaOf,
  scoreLord,
  scoreDashaPair,
  analyzeCurrentDasha,
  computeFutureTimeline,
  computePastAudit,
};
