/**
 * astro/liveTransits.js — Live & Upcoming Personalized Planetary Transit Predictions
 * ----------------------------------------------------------------------------
 * Computes live sidereal positions, exact current & upcoming sign-ingress dates
 * (from the cached bisection timeline in transitIntervals.js), and deep
 * personalized birth-chart predictions for Jupiter (Guru), Saturn (Shani),
 * Rahu, and Ketu in English and Tamil.
 *
 * Strictly additive: does not alter natal chart, Dasha, or prediction math.
 */
const { DateTime } = require('luxon');
const C = require('../constants/astro');
const { ordinal } = require('./text');
const {
  signOf, degInSign, houseOf, aspectsSign, norm360,
} = require('./chart');
const { nakshatraOf, getPeriodAt } = require('./dasha');
const { nowJD, addYearsToJD, jdToEpochMs, safeJdToISO } = require('./time');
const { computeAshtakavarga, transitBinduFactor } = require('./ashtakavarga');
const { analyzeGochara } = require('./transit');
const { getTransitTimeline } = require('./transitIntervals');
const {
  DOMAIN_ORDER,
  PLANET_TITLES,
  DOMAIN_META,
  TARA_NAMES,
  TARA_EFFECT,
  HOUSE_FOCUS,
  NATAL_CONJUNCTION_EFFECT,
  PLANET_TONE,
  labelSign,
  labelSignLoc,
  labelPlanet,
  labelNak,
  houseOrdinalsText,
} = require('./liveTransitsData');

const SLOW_TRANSIT_PLANETS = ['Jupiter', 'Saturn', 'Rahu', 'Ketu'];
const BENEFIC_SET = new Set(['Jupiter', 'Venus', 'Mercury', 'Moon']);

const round = (x, d = 2) => Math.round(x * 10 ** d) / 10 ** d;
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

function toArc(deg) {
  const d = Math.floor(deg);
  const m = Math.floor((deg - d) * 60);
  return `${d}°${String(m).padStart(2, '0')}'`;
}

function jdToLocalDateISO(jd, tz = 'UTC') {
  const ms = jdToEpochMs(jd);
  if (!Number.isFinite(ms)) return safeJdToISO(jd)?.slice(0, 10) || null;
  try {
    const dt = DateTime.fromMillis(ms, { zone: tz || 'UTC' });
    if (dt.isValid) return dt.toISODate();
  } catch { /* fallback to UTC */ }
  return safeJdToISO(jd)?.slice(0, 10) || null;
}

function formatReadableDate(isoDate, lang) {
  if (!isoDate) return '';
  const dt = DateTime.fromISO(isoDate, { zone: 'utc' });
  if (!dt.isValid) return isoDate;
  if (lang === 'ta') {
    const MONTHS_TA = ['ஜனவரி', 'பிப்ரவரி', 'மார்ச்', 'ஏப்ரல்', 'மே', 'ஜூன்', 'ஜூலை', 'ஆகஸ்ட்', 'செப்டம்பர்', 'அக்டோபர்', 'நவம்பர்', 'டிசம்பர்'];
    return `${dt.day} ${MONTHS_TA[dt.month - 1]} ${dt.year}`;
  }
  return dt.toFormat('dd LLL yyyy');
}

function nakshatrasInSign(sign) {
  const out = [];
  const signStart = sign * 30;
  const signEnd = signStart + 30;
  const startIdx = Math.floor(signStart / C.NAKSHATRA_SPAN);
  const endIdx = Math.min(26, Math.floor((signEnd - 0.0001) / C.NAKSHATRA_SPAN));
  for (let i = startIdx; i <= endIdx; i += 1) {
    out.push({
      index: i,
      name: C.NAKSHATRAS[i].name,
      lord: C.NAKSHATRAS[i].lord,
    });
  }
  return out;
}

function computeTaraBala(transitNakIdx, birthNakIdx) {
  if (transitNakIdx == null || birthNakIdx == null) return null;
  const tara = ((transitNakIdx - birthNakIdx) % 9 + 9) % 9 + 1;
  const favorable = [2, 4, 6, 8, 9].includes(tara);
  const sensitive = tara === 1;
  return {
    tara,
    favorable,
    tone: favorable ? 'favorable' : (sensitive ? 'mixed' : 'challenging'),
  };
}

/**
 * Extract contiguous sign-stay intervals for `planet` across `timeline`,
 * keeping the current stay + upcoming stays in chronological order.
 */
function extractPlanetSignIntervals(timeline, planet, refJD, tz) {
  const coalesced = [];
  for (const iv of timeline) {
    const sign = iv.signs[planet];
    const last = coalesced[coalesced.length - 1];
    if (last && last.sign === sign) {
      last.endJD = iv.endJD;
    } else {
      coalesced.push({
        sign,
        startJD: iv.startJD,
        endJD: iv.endJD,
      });
    }
  }

  return coalesced
    .filter((iv) => iv.endJD >= refJD)
    .map((iv, idx) => {
      const isCurrent = iv.startJD <= refJD && refJD < iv.endJD;
      const durationDays = Math.max(1, Math.round(iv.endJD - iv.startJD));
      const elapsedDays = isCurrent ? Math.max(0, refJD - iv.startJD) : 0;
      const progressPercent = isCurrent
        ? clamp(Math.round((elapsedDays / Math.max(1, iv.endJD - iv.startJD)) * 100), 1, 99)
        : 0;
      const daysRemaining = isCurrent ? Math.max(0, Math.ceil(iv.endJD - refJD)) : null;
      const daysUntilStart = !isCurrent && iv.startJD > refJD ? Math.max(1, Math.ceil(iv.startJD - refJD)) : 0;
      const startDate = jdToLocalDateISO(iv.startJD, tz);
      const endDate = jdToLocalDateISO(iv.endJD, tz);
      const isRetroReturn = idx > 0 && coalesced.slice(0, coalesced.indexOf(iv)).some((prev) => prev.sign === iv.sign);

      return {
        id: `${planet}-${iv.sign}-${startDate}`,
        planet,
        sign: iv.sign,
        signName: C.SIGNS[iv.sign],
        startJD: round(iv.startJD, 4),
        endJD: round(iv.endJD, 4),
        startDate,
        endDate,
        durationDays,
        isCurrent,
        isUpcoming: !isCurrent,
        isRetroReturn,
        progressPercent,
        daysRemaining,
        daysUntilStart,
      };
    });
}

function gocharaWeightFor(planet, houseFromMoon) {
  if (planet === 'Jupiter') return C.JUPITER_TRANSIT_WEIGHTS[houseFromMoon] ?? 0;
  if (planet === 'Saturn') return C.SATURN_TRANSIT_WEIGHTS[houseFromMoon] ?? 0;
  return (C.NODE_TRANSIT_WEIGHTS[houseFromMoon] ?? 0) * 3.5; // scale node weights cleanly into ~[-1, 1]
}

function buildDomainEffects({
  lang,
  planet,
  sign,
  houseFromLagna,
  houseFromMoon,
  aspectHouseNumbers,
  natalOccupants,
  aspectedNatalPlanets,
  avInfo,
  polarity,
  specialIds,
}) {
  const isTa = lang === 'ta';
  const domainMeta = DOMAIN_META[lang];
  const signLabel = labelSign(sign, lang);
  const planetLabel = labelPlanet(planet, lang);
  const activeHousesSet = new Set([houseFromLagna, ...aspectHouseNumbers]);
  const domains = {};

  for (const domainKey of DOMAIN_ORDER) {
    const meta = domainMeta[domainKey];
    const matchedHouses = meta.houses.filter((h) => activeHousesSet.has(h));
    const hitsDirect = matchedHouses.includes(houseFromLagna);
    const hitsAspect = matchedHouses.some((h) => h !== houseFromLagna);

    // Domain score tweaks based on whether transiting planet directly enters or aspects the domain's houses
    let domainScore = polarity === 'favorable' ? 1 : (polarity === 'challenging' ? -1 : 0);
    if (planet === 'Jupiter' && matchedHouses.length > 0) domainScore += 1;
    if (planet === 'Saturn' && (domainKey === 'career' || domainKey === 'finance') && [3, 6, 10, 11].includes(houseFromMoon)) {
      domainScore += 1;
    }
    if ((domainKey === 'marriage' || domainKey === 'relationships') && specialIds.includes('SADE_SATI') && houseFromMoon === 1) {
      domainScore -= 1;
    }
    if (domainKey === 'health' && (specialIds.includes('ASHTAMA_SANI') || specialIds.includes('ASHTAMA_GURU') || houseFromLagna === 6 || houseFromLagna === 8)) {
      domainScore -= 1;
    }
    if ((domainKey === 'marriage' || domainKey === 'relationships') && natalOccupants.some((o) => o.name === 'Venus')) {
      domainScore += planet === 'Jupiter' ? 1 : -1;
    }
    if (domainKey === 'career' && natalOccupants.some((o) => o.name === 'Sun' || o.name === 'Saturn')) {
      domainScore += planet === 'Jupiter' ? 1 : 0;
    }
    if (avInfo && avInfo.bav >= 5) domainScore += 0.5;
    else if (avInfo && avInfo.bav <= 2) domainScore -= 0.5;

    const rating = domainScore >= 1 ? 'favorable' : (domainScore <= -1 ? 'challenging' : 'mixed');
    const touchedHouseText = matchedHouses.length
      ? matchedHouses.map((h) => houseOrdinalsText(h, lang)).join(', ')
      : houseOrdinalsText(houseFromLagna, lang);

    const occNames = natalOccupants.map((o) => o.localName).join(', ');
    const aspNames = aspectedNatalPlanets.map((p) => p.localName).join(', ');

    if (isTa) {
      let summary;
      if (hitsDirect) {
        summary = `${planetLabel} உங்கள் லக்னத்திற்கு ${houseOrdinalsText(houseFromLagna, lang)} (${signLabel}) வழியாக நேரடியாகச் செல்வதால் ${meta.label} துறையில் நேரடி மாற்றங்கள் ஏற்படும்.`;
      } else if (hitsAspect) {
        summary = `${planetLabel} ${signLabel} ராசியில் இருந்து உங்கள் ${touchedHouseText} மீது பார்வை செலுத்துவதால் ${meta.label} விஷயங்கள் கவனத்திற்கு வரும்.`;
      } else {
        summary = `${planetLabel} ராசியிலிருந்து ${houseOrdinalsText(houseFromMoon, lang)} அமைப்பில் செல்வதன் மறைமுக தாக்கம் ${meta.label} துறையில் எதிரொலிக்கும்.`;
      }
      if (occNames) summary += ` ஜாதகத்தில் இங்குள்ள ${occNames} கிரகச் சேர்க்கை பலன்களைத் தனிப்பயனாக்குகிறது.`;
      else if (aspNames && hitsAspect) summary += ` ${aspNames} மீது விழும் பார்வை பலனைத் தூண்டுகிறது.`;

      const positive = rating === 'favorable'
        ? `${planetLabel} ஆதரவால் ${meta.label} துறையில் வளர்ச்சி, தெளிவு மற்றும் நிலையான முன்னேற்றம் காணலாம்.`
        : `${matchedHouses.length ? `${touchedHouseText} செயல்பாட்டால் ` : ''}பொறுமை மற்றும் திட்டமிட்ட முயற்சி மூலம் நீண்டகாலப் பலன் பெறலாம்.`;

      const caution = rating === 'challenging'
        ? `${meta.label} விஷயங்களில் அவசர முடிவுகள், அதிக அழுத்தம் அல்லது எதிர்பாராத செலவுகளைத் தவிர்க்கவும்.`
        : `மிகை நம்பிக்கை அல்லது அலட்சியமின்றி நடைமுறைச் சரிபார்ப்புடன் செயல்படுவது நன்று.`;

      domains[domainKey] = {
        label: meta.label,
        rating,
        matchedHouses,
        summary,
        positive,
        caution,
      };
    } else {
      let summary;
      if (hitsDirect) {
        summary = `${planetLabel} directly transits your ${houseOrdinalsText(houseFromLagna, lang)} (${signLabel}) from Lagna, activating core developments in ${meta.label.toLowerCase()}.`;
      } else if (hitsAspect) {
        summary = `${planetLabel} in ${signLabel} casts Graha Drishti onto your ${touchedHouseText}, stimulating movement in ${meta.label.toLowerCase()}.`;
      } else {
        summary = `Operating from the ${houseOrdinalsText(houseFromMoon, lang)} from your Moon sign, ${planetLabel} sets the background tone for ${meta.label.toLowerCase()}.`;
      }
      if (occNames) summary += ` Conjunction with your natal ${occNames} intensifies personal results.`;
      else if (aspNames && hitsAspect) summary += ` Its aspect over your natal ${aspNames} activates specific timing.`;

      const positive = rating === 'favorable'
        ? `Strong alignment supports tangible progress, clarity, and rewarding milestones in ${meta.label.toLowerCase()}.`
        : `${matchedHouses.length ? `Activation of ${touchedHouseText} rewards ` : 'Steady '}patience, strategy, and realistic prioritization.`;

      const caution = rating === 'challenging'
        ? `Avoid rushed commitments, friction, or overextension in ${meta.label.toLowerCase()}; verify details carefully.`
        : `Balance optimism with steady follow-through so gains stay sustainable.`;

      domains[domainKey] = {
        label: meta.label,
        rating,
        matchedHouses,
        summary,
        positive,
        caution,
      };
    }
  }

  return domains;
}

function analyzeIntervalForChart({
  interval,
  natalChart,
  av,
  dashaState,
  liveNakInfo,
  lang,
}) {
  const { planet, sign } = interval;
  const lagnaSign = natalChart.lagna.sign;
  const moonSign = natalChart.rasi.sign;
  const birthNakIdx = natalChart.nakshatra?.index;
  const birthNakLord = natalChart.nakshatra?.lord;

  const houseFromLagna = houseOf(sign, lagnaSign);
  const houseFromMoon = houseOf(sign, moonSign);
  const signLord = C.SIGN_LORDS[sign];
  const houseMeta = natalChart.houses?.[houseFromLagna - 1];
  const houseType = houseMeta?.type || 'other';

  const baseGocharaW = gocharaWeightFor(planet, houseFromMoon);
  let avInfo = null;
  let effectiveWeight = baseGocharaW;

  if (av && (planet === 'Jupiter' || planet === 'Saturn')) {
    const bav = av.bav[planet][sign];
    const sav = av.sav[sign];
    const binduFactor = transitBinduFactor(av, planet, sign);
    effectiveWeight = round(0.6 * baseGocharaW + 0.4 * binduFactor, 3);
    avInfo = {
      bav,
      sav,
      strength: bav >= 5 && sav >= 28 ? 'strong' : (bav >= 4 || sav >= 27 ? 'moderate' : 'low'),
    };
  }

  // Classical special phases
  const specialIds = [];
  const specialLabels = [];
  if (planet === 'Saturn') {
    if (houseFromMoon === 12) {
      specialIds.push('SADE_SATI');
      specialLabels.push(lang === 'ta' ? 'ஏழரைச் சனி (விரய சனி — 1-ஆம் கட்டம்)' : 'Sade Sati Rising (1st Phase — 12th from Moon)');
    } else if (houseFromMoon === 1) {
      specialIds.push('SADE_SATI');
      specialLabels.push(lang === 'ta' ? 'ஏழரைச் சனி (ஜன்ம சனி — உச்ச கட்டம்)' : 'Sade Sati Peak (2nd Phase — Janma Sani)');
    } else if (houseFromMoon === 2) {
      specialIds.push('SADE_SATI');
      specialLabels.push(lang === 'ta' ? 'ஏழரைச் சனி (பாத சனி — இறுதி கட்டம்)' : 'Sade Sati Setting (3rd Phase — 2nd from Moon)');
    } else if (houseFromMoon === 8) {
      specialIds.push('ASHTAMA_SANI');
      specialLabels.push(lang === 'ta' ? 'அஷ்டம சனி (ராசிக்கு 8-ஆம் வீடு)' : 'Ashtama Sani (8th from Moon)');
    } else if (houseFromMoon === 4) {
      specialIds.push('ARDHASHTAMA_SANI');
      specialLabels.push(lang === 'ta' ? 'அர்த்தாஷ்டம சனி (ராசிக்கு 4-ஆம் வீடு)' : 'Ardhashtama Sani (4th from Moon)');
    } else if ([3, 6, 11].includes(houseFromMoon)) {
      specialIds.push('SHANI_UPACHAYA');
      specialLabels.push(lang === 'ta' ? `சனி உபஜெய பலம் (${houseFromMoon}-ஆம் இடம்)` : `Favorable Upachaya Saturn (${ordinal(houseFromMoon)} from Moon)`);
    }
  } else if (planet === 'Jupiter') {
    if ([2, 5, 7, 9, 11].includes(houseFromMoon)) {
      specialIds.push('GURU_BALA');
      specialLabels.push(lang === 'ta' ? `குரு பலம் (ராசிக்கு ${houseFromMoon}-ஆம் வீடு)` : `Guru Bala (${ordinal(houseFromMoon)} from Moon)`);
    } else if (houseFromMoon === 1) {
      specialIds.push('JANMA_GURU');
      specialLabels.push(lang === 'ta' ? 'ஜன்ம குரு (சந்திர ராசியில் குரு)' : 'Janma Guru (Over Natal Moon)');
    } else if (houseFromMoon === 8) {
      specialIds.push('ASHTAMA_GURU');
      specialLabels.push(lang === 'ta' ? 'அஷ்டம குரு (ராசிக்கு 8-ஆம் வீடு)' : 'Ashtama Guru (8th from Moon)');
    }
  } else if (planet === 'Rahu' || planet === 'Ketu') {
    if ([3, 6, 11].includes(houseFromMoon)) {
      specialIds.push('NODAL_GAIN');
      specialLabels.push(lang === 'ta' ? `சாதக ${labelPlanet(planet, lang)} (${houseFromMoon}-ஆம் இடம்)` : `Gainful ${planet} Transit (${ordinal(houseFromMoon)} from Moon)`);
    } else if ([1, 7].includes(houseFromMoon) || [1, 7].includes(houseFromLagna)) {
      specialIds.push('NODAL_AXIS');
      specialLabels.push(lang === 'ta' ? 'ஜன்ம / சப்தம ராகு-கேது அச்சு' : '1/7 Nodal Axis Activation');
    }
  }

  // Natal planets occupying the transited sign
  const natalOccupants = C.ALL_BODIES
    .filter((name) => natalChart.planets[name]?.sign === sign)
    .map((name) => ({
      name,
      localName: labelPlanet(name, lang),
      dignity: natalChart.planets[name].dignity,
      natalHouse: natalChart.planets[name].house,
    }));

  // Outgoing aspects from the transiting planet (using South-Indian 5/7/9 for Rahu/Ketu so nodal axis impacts are captured clearly)
  const aspectOffsets = (planet === 'Rahu' || planet === 'Ketu')
    ? C.ASPECTS.Rahu
    : (C.ASPECTS[planet] || C.ASPECTS.default);
  const aspectsCast = [];
  const aspectedNatalPlanets = [];
  const aspectHouseNumbers = [];

  for (const off of aspectOffsets) {
    const targetSign = (sign + off - 1) % 12;
    const hLagna = houseOf(targetSign, lagnaSign);
    aspectHouseNumbers.push(hLagna);
    const planetsHere = C.ALL_BODIES
      .filter((name) => natalChart.planets[name]?.sign === targetSign)
      .map((name) => {
        const item = { name, localName: labelPlanet(name, lang), natalHouse: hLagna };
        aspectedNatalPlanets.push(item);
        return item;
      });
    aspectsCast.push({
      offset: off,
      houseFromLagna: hLagna,
      houseFromMoon: houseOf(targetSign, moonSign),
      sign: targetSign,
      signName: labelSign(targetSign, lang),
      natalPlanets: planetsHere,
    });
  }

  // Incoming natal aspects onto this sign (protective natal Jupiter/Venus vs pressure from natal Saturn/Mars)
  const incomingNatalAspects = C.ALL_BODIES
    .filter((name) => {
      const p = natalChart.planets[name];
      return p && p.sign !== sign && aspectsSign(name, p.sign, sign, { nodeAspects: false });
    })
    .map((name) => ({ name, localName: labelPlanet(name, lang), isBenefic: BENEFIC_SET.has(name) }));

  // Nakshatra analysis
  const signNaks = nakshatrasInSign(sign).map((nk) => ({
    ...nk,
    localName: labelNak(nk.index, lang),
    isBirthNak: nk.index === birthNakIdx,
  }));
  const crossesJanmaNak = signNaks.some((nk) => nk.isBirthNak);
  const crossesBirthStarLord = signNaks.some((nk) => nk.lord === birthNakLord);
  const liveTara = liveNakInfo ? computeTaraBala(liveNakInfo.index, birthNakIdx) : null;

  // Dasha interaction
  const mdLord = dashaState?.mahadasha?.lord || null;
  const adLord = dashaState?.antardasha?.lord || null;
  const dashaMatchesPlanet = mdLord === planet || adLord === planet;
  const dashaMatchesSignLord = mdLord === signLord || adLord === signLord;
  const dashaBoost = (dashaMatchesPlanet || dashaMatchesSignLord) ? 0.1 : 0;

  // Benefic natal protection & Lagna synergy adjustments
  const natalJupiterAspectsSign = incomingNatalAspects.some((a) => a.name === 'Jupiter');
  const beneficModifier = (C.TRIKONA.includes(houseFromLagna) ? 0.15 : 0)
    + (natalJupiterAspectsSign ? 0.15 : 0)
    + (avInfo?.strength === 'strong' ? 0.1 : (avInfo?.strength === 'low' ? -0.1 : 0))
    + dashaBoost;

  const finalScore = clamp(Math.round((effectiveWeight + beneficModifier) * 100), -100, 100);
  const polarity = finalScore >= 20 ? 'favorable' : (finalScore <= -20 ? 'challenging' : 'mixed');

  const isTa = lang === 'ta';
  const signLoc = labelSignLoc(sign, lang);
  const signLabel = labelSign(sign, lang);
  const planetTitle = PLANET_TITLES[lang][planet];
  const tonePack = PLANET_TONE[lang][planet];
  const houseTheme = HOUSE_FOCUS[lang][houseFromLagna];
  const lagnaSignLabel = labelSign(lagnaSign, lang);
  const moonSignLabel = labelSign(moonSign, lang);

  // Build Overview Paragraph
  let overview;
  if (isTa) {
    overview = `${planetTitle} ${signLoc} (${formatReadableDate(interval.startDate, lang)} முதல் ${formatReadableDate(interval.endDate, lang)} வரை) சஞ்சரிக்கிறார். இது உங்கள் ${lagnaSignLabel} லக்னத்திற்கு ${houseOrdinalsText(houseFromLagna, lang)} (முக்கிய அம்சம்: ${houseTheme}) மற்றும் ${moonSignLabel} ராசிக்கு ${houseOrdinalsText(houseFromMoon, lang)} ஆகும். ${tonePack[polarity === 'favorable' ? 'good' : (polarity === 'challenging' ? 'bad' : 'mixed')]}`;
  } else {
    overview = `${planetTitle} transits ${signLabel} (${formatReadableDate(interval.startDate, lang)} to ${formatReadableDate(interval.endDate, lang)}), activating the ${houseOrdinalsText(houseFromLagna, lang)} from your ${lagnaSignLabel} Lagna (${houseTheme}) and the ${houseOrdinalsText(houseFromMoon, lang)} from your ${moonSignLabel} Moon sign (Rasi). ${tonePack[polarity === 'favorable' ? 'good' : (polarity === 'challenging' ? 'bad' : 'mixed')]}`;
  }

  // Positive & Negative Effect Bullets tailored strictly to the chart
  const positiveEffects = [];
  const negativeEffects = [];

  if (isTa) {
    if (polarity !== 'challenging') {
      positiveEffects.push(`${houseOrdinalsText(houseFromLagna, lang)} வழியாக ${houseTheme} தொடர்பான முன்னேற்றமும் புதிய வாய்ப்புகளும் உருவாகும்.`);
    } else {
      positiveEffects.push(`சவால்கள் இருந்தாலும் ${houseTheme} விஷயங்களில் ஒழுங்கும் நீண்டகாலப் பாடமும் பலமாகும்.`);
    }

    if (specialIds.includes('GURU_BALA') || specialIds.includes('SHANI_UPACHAYA') || specialIds.includes('NODAL_GAIN')) {
      positiveEffects.push(`பாரம்பரிய கோச்சாரத்தில் சாதகமான நிலை (${specialLabels.join(', ')}) இருப்பதால் முயற்சிகளுக்குத் தக்க வெற்றி கிடைக்கும்.`);
    }
    if (C.TRIKONA.includes(houseFromLagna) || C.KENDRA.includes(houseFromLagna)) {
      positiveEffects.push(`லக்ன கேந்திர/திரிகோண பாவம் (${houseFromLagna}-ஆம் இடம்) செயல்படுவதால் வாழ்க்கை அடித்தளம் வலுப்பெறும்.`);
    }
    if (avInfo && avInfo.bav >= 4) {
      positiveEffects.push(`உங்கள் ஜாதக அஷ்டகவர்க்கத்தில் ${avInfo.bav}/8 பரல்கள் (SAV: ${avInfo.sav}) உள்ளதால் நற்பலன்கள் கூடுதல் உறுதியுடன் கிடைக்கும்.`);
    }
    if (natalJupiterAspectsSign) {
      positiveEffects.push(`உங்கள் பிறப்பு குருவின் பார்வை இந்த ராசியில் விழுவதால் கடினமான சூழலிலும் பாதுகாப்பு இருக்கும்.`);
    }
    if (liveTara?.favorable) {
      positiveEffects.push(`நடப்பு நட்சத்திர தாரா பலம்: ${TARA_NAMES.ta[liveTara.tara]} — ${TARA_EFFECT.ta[liveTara.tara]}.`);
    }
    if (dashaMatchesPlanet || dashaMatchesSignLord) {
      positiveEffects.push(`நடப்பு தசை/புக்தி (${mdLord}-${adLord}) இந்தப் பெயர்ச்சியுடன் இணைவதால் எதிர்பார்த்த பலன்கள் வேகமாக வெளிப்படும்.`);
    }

    for (const occ of natalOccupants) {
      const nc = NATAL_CONJUNCTION_EFFECT.ta[occ.name];
      if (nc) {
        positiveEffects.push(`ஜாதக ${occ.localName} மீது பெயர்ச்சி செல்வதால் ${nc.pos}.`);
        negativeEffects.push(`ஜாதக ${occ.localName} சேர்க்கையால் ${nc.neg}.`);
      }
    }

    if (specialIds.includes('SADE_SATI') || specialIds.includes('ASHTAMA_SANI') || specialIds.includes('ARDHASHTAMA_SANI') || specialIds.includes('ASHTAMA_GURU')) {
      negativeEffects.push(`${specialLabels.join(', ')} காலகட்டம் என்பதால் உடல்நலம், செலவுகள் மற்றும் பெரிய முடிவுகளில் நிதானம் அவசியம்.`);
    } else if (baseGocharaW < 0) {
      negativeEffects.push(`ராசிக்கு ${houseFromMoon}-ஆம் இட கோச்சாரம் என்பதால் பணிகள் சற்றே தாமதமாகலாம்; பொறுமை தேவை.`);
    }
    if (avInfo && avInfo.bav <= 3) {
      negativeEffects.push(`அஷ்டகவர்க்கத்தில் பரல்கள் குறைவாக (${avInfo.bav}/8) உள்ளதால் மிகை எதிர்பார்ப்புகள் மற்றும் அதிக ரிஸ்க் தவிர்க்கவும்.`);
    }
    if (liveTara && !liveTara.favorable) {
      negativeEffects.push(`நடப்பு நட்சத்திர தாரா பலம்: ${TARA_NAMES.ta[liveTara.tara]} — ${TARA_EFFECT.ta[liveTara.tara]}.`);
    }
    if (crossesJanmaNak) {
      negativeEffects.push(`உங்கள் ஜன்ம நட்சத்திரமான ${labelNak(birthNakIdx, 'ta')} இந்த ராசியில் வருவதால் மன அழுத்தத்தைத் தவிர்த்து ஓய்வு எடுக்கவும்.`);
    }
    if (negativeEffects.length === 0) {
      negativeEffects.push(`${houseTheme} விஷயங்களில் அவசர முடிவுகளையோ மிகையான வாக்குறுதிகளையோ தவிர்ப்பது நல்லது.`);
    }
  } else {
    if (polarity !== 'challenging') {
      positiveEffects.push(`Direct activation of your ${houseOrdinalsText(houseFromLagna, lang)} energizes ${houseTheme}.`);
    } else {
      positiveEffects.push(`Disciplined handling of ${houseTheme} builds lasting resilience and long-term clarity.`);
    }

    if (specialIds.includes('GURU_BALA') || specialIds.includes('SHANI_UPACHAYA') || specialIds.includes('NODAL_GAIN')) {
      positiveEffects.push(`Classical Gochara strength (${specialLabels.join(', ')}) supports timely progress and tangible gains.`);
    }
    if (C.TRIKONA.includes(houseFromLagna) || C.KENDRA.includes(houseFromLagna)) {
      positiveEffects.push(`Transiting a ${houseType} house (${ordinal(houseFromLagna)} from Lagna) creates structural milestones.`);
    }
    if (avInfo && avInfo.bav >= 4) {
      positiveEffects.push(`Strong Ashtakavarga support (${avInfo.bav}/8 bindus, SAV ${avInfo.sav}) helps deliver reliable results.`);
    }
    if (natalJupiterAspectsSign) {
      positiveEffects.push('Protective aspect from your natal Jupiter buffers friction and attracts wise guidance.');
    }
    if (liveTara?.favorable) {
      positiveEffects.push(`Live Nakshatra alignment is ${TARA_NAMES.en[liveTara.tara]} Tara — ${TARA_EFFECT.en[liveTara.tara]}.`);
    }
    if (dashaMatchesPlanet || dashaMatchesSignLord) {
      positiveEffects.push(`Synchronized with your active ${mdLord}-${adLord} Dasha period, triggering real-world milestones.`);
    }

    for (const occ of natalOccupants) {
      const nc = NATAL_CONJUNCTION_EFFECT.en[occ.name];
      if (nc) {
        positiveEffects.push(`Crossing your natal ${occ.localName} ${nc.pos}.`);
        negativeEffects.push(`Over natal ${occ.localName}: ${nc.neg}.`);
      }
    }

    if (specialIds.includes('SADE_SATI') || specialIds.includes('ASHTAMA_SANI') || specialIds.includes('ARDHASHTAMA_SANI') || specialIds.includes('ASHTAMA_GURU')) {
      negativeEffects.push(`${specialLabels.join(', ')} calls for steady budgeting, health care, and patient pacing.`);
    } else if (baseGocharaW < 0) {
      negativeEffects.push(`Gochara in the ${ordinal(houseFromMoon)} from your Moon sign may bring delays or tests of patience.`);
    }
    if (avInfo && avInfo.bav <= 3) {
      negativeEffects.push(`Lower Ashtakavarga bindus (${avInfo.bav}/8) advise avoiding speculative risks and relying on steady effort.`);
    }
    if (liveTara && !liveTara.favorable) {
      negativeEffects.push(`Live Nakshatra alignment is ${TARA_NAMES.en[liveTara.tara]} Tara — ${TARA_EFFECT.en[liveTara.tara]}.`);
    }
    if (crossesJanmaNak) {
      negativeEffects.push(`Passes over your Janma Nakshatra (${labelNak(birthNakIdx, 'en')}), heightening sensitivity — prioritize rest.`);
    }
    if (negativeEffects.length === 0) {
      negativeEffects.push(`Guard against overcommitting or rushing decisions around ${houseTheme}.`);
    }
  }

  const domains = buildDomainEffects({
    lang,
    planet,
    sign,
    houseFromLagna,
    houseFromMoon,
    aspectHouseNumbers,
    natalOccupants,
    aspectedNatalPlanets,
    avInfo,
    polarity,
    specialIds,
  });

  return {
    ...interval,
    signNameLocal: signLabel,
    signLord,
    signLordLocal: labelPlanet(signLord, lang),
    houseFromLagna,
    houseFromLagnaType: houseType,
    houseFromMoon,
    score: finalScore,
    polarity,
    specialPhases: specialLabels,
    specialIds,
    ashtakavarga: avInfo,
    natalOccupants,
    aspectsCast,
    aspectedNatalPlanets,
    incomingNatalAspects,
    signNakshatras: signNaks,
    crossesJanmaNak,
    crossesBirthStarLord,
    taraBala: liveTara ? { ...liveTara, name: TARA_NAMES[lang][liveTara.tara], effect: TARA_EFFECT[lang][liveTara.tara] } : null,
    dashaLink: {
      active: Boolean(dashaMatchesPlanet || dashaMatchesSignLord),
      mdLord,
      adLord,
      matchesPlanet: dashaMatchesPlanet,
      matchesSignLord: dashaMatchesSignLord,
    },
    overview,
    positiveEffects,
    negativeEffects,
    domains,
    remedyHint: tonePack.remedy,
  };
}

function buildNotifications({ planetReports, gochara, natalChart, lang }) {
  const isTa = lang === 'ta';
  const notes = [];

  // 1. Upcoming sign changes sorted by nearest date
  const upcomingTransitions = [];
  for (const p of SLOW_TRANSIT_PLANETS) {
    const rep = planetReports[p];
    const nextIv = rep.upcoming[0];
    if (!nextIv) continue;
    upcomingTransitions.push({ planet: p, current: rep.current, next: nextIv });
  }
  upcomingTransitions.sort((a, b) => a.next.daysUntilStart - b.next.daysUntilStart);

  for (const { planet, current, next } of upcomingTransitions) {
    const pTitle = PLANET_TITLES[lang][planet];
    const fromSign = labelSign(current.sign, lang);
    const toSign = labelSign(next.sign, lang);
    const days = next.daysUntilStart;
    const isSoon = days <= 120;
    if (!isSoon && notes.length >= 5) continue;

    notes.push({
      id: `INGRESS_${planet}_${next.startDate}`,
      planet,
      kind: isSoon ? 'imminent_ingress' : 'upcoming_ingress',
      severity: isSoon ? 'warning' : 'info',
      date: next.startDate,
      daysUntil: days,
      title: isTa
        ? `${pTitle} பெயர்ச்சி அறிவிப்பு (${days} நாட்களில்)`
        : `${pTitle} Sign Change in ${days} days`,
      message: isTa
        ? `${formatReadableDate(next.startDate, 'ta')} அன்று ${fromSign} (${current.houseFromLagna}-ஆம் வீடு) ராசியிலிருந்து ${toSign} (${next.houseFromLagna}-ஆம் வீடு / ராசிக்கு ${next.houseFromMoon}-ஆம் இடம்) ராசிக்குப் பெயர்ச்சி ஆகிறார்.`
        : `On ${formatReadableDate(next.startDate, 'en')}, ${planet} moves from ${fromSign} (${ordinal(current.houseFromLagna)} house) into ${toSign} (${ordinal(next.houseFromLagna)} from Lagna, ${ordinal(next.houseFromMoon)} from Moon).`,
    });
  }

  // 2. Active classical phases (Sade Sati, Ashtama Sani, Guru Bala, Double Transit)
  for (const p of ['Saturn', 'Jupiter']) {
    const cur = planetReports[p].current;
    if (cur.specialPhases.length) {
      notes.push({
        id: `PHASE_${p}_${cur.specialIds[0]}`,
        planet: p,
        kind: 'active_phase',
        severity: cur.polarity === 'favorable' ? 'positive' : 'warning',
        date: cur.endDate,
        daysUntil: cur.daysRemaining,
        title: cur.specialPhases[0],
        message: isTa
          ? `${formatReadableDate(cur.endDate, 'ta')} வரை (${cur.daysRemaining} நாட்கள்) ${cur.signNameLocal} ராசியில் தொடர்கிறது.`
          : `Active in ${cur.signName} through ${formatReadableDate(cur.endDate, 'en')} (${cur.daysRemaining} days remaining).`,
      });
    }
  }

  // 3. K.N. Rao Double Transit houses active right now
  if (gochara.doubleTransitHouses?.length) {
    const houseList = gochara.doubleTransitHouses.map((d) => (isTa ? `${d.house}-ஆம் வீடு` : ordinal(d.house))).join(', ');
    notes.push({
      id: 'DOUBLE_TRANSIT_NOW',
      planet: 'Jupiter',
      kind: 'double_transit',
      severity: 'positive',
      date: gochara.targetDateISO?.slice(0, 10) || null,
      daysUntil: 0,
      title: isTa ? 'குரு + சனி இரட்டைப் பெயர்ச்சி பலம் (Double Transit)' : 'Active Jupiter + Saturn Double Transit',
      message: isTa
        ? `உங்கள் ${labelSign(natalChart.lagna.sign, 'ta')} லக்னத்திற்கு ${houseList} மீது குரு மற்றும் சனி இருவரின் கூட்டுப் பார்வை/சஞ்சாரம் உள்ளது — முக்கிய நிகழ்வுகள் வெளிப்படும்.`
        : `Jupiter and Saturn simultaneously activate your ${houseList} from Lagna — a classic trigger for major life milestones.`,
    });
  }

  // 4. Live retrograde indicator
  const retroPlanets = SLOW_TRANSIT_PLANETS.filter((p) => (p === 'Jupiter' || p === 'Saturn') && planetReports[p].live.retrograde);
  if (retroPlanets.length) {
    const names = retroPlanets.map((p) => labelPlanet(p, lang)).join(' & ');
    notes.push({
      id: `RETRO_${retroPlanets.join('_')}`,
      planet: retroPlanets[0],
      kind: 'retrograde',
      severity: 'info',
      date: null,
      daysUntil: 0,
      title: isTa ? `வக்ர நிலை: ${names}` : `Retrograde Motion Active: ${names}`,
      message: isTa
        ? `${names} தற்போது வக்ர கதியில் இருப்பதால் பழைய திட்டங்களை மறுஆய்வு செய்து வலுப்படுத்த இது ஏற்ற நேரம்.`
        : `${names} is currently retrograde (Vakri), turning focus toward reviewing, refining, and revisiting unfinished plans.`,
    });
  }

  return notes;
}

/**
 * Compute full live & upcoming personalized transit predictions for a Kundli profile.
 */
function computeLiveTransitReport({
  natalChart,
  dashaTimeline,
  ephemeris,
  tz = 'UTC',
  targetDate = null,
  referenceJD = null,
  lang = 'en',
}) {
  let refJD = referenceJD;
  if (!Number.isFinite(refJD)) {
    if (targetDate) {
      const dt = DateTime.fromISO(`${targetDate}T12:00:00`, { zone: tz || 'UTC' });
      if (dt.isValid) {
        refJD = dt.toMillis() / 86400000 + 2440587.5;
      }
    }
    if (!Number.isFinite(refJD)) refJD = nowJD();
  }

  const effectiveLang = lang === 'ta' ? 'ta' : 'en';
  const scanStartJD = addYearsToJD(refJD, -4);
  const scanEndJD = addYearsToJD(refJD, 6.5);
  const timeline = getTransitTimeline({ ephemeris, startJD: scanStartJD, endJD: scanEndJD });

  const livePos = ephemeris.positions(refJD);
  const av = computeAshtakavarga(natalChart);
  const dashaState = dashaTimeline ? getPeriodAt(dashaTimeline, refJD) : null;
  const gochara = analyzeGochara({ natalChart, ephemeris, targetJD: refJD });

  const planetReports = {};
  const upcomingChronological = [];

  for (const planet of SLOW_TRANSIT_PLANETS) {
    const rawPos = livePos[planet];
    const lon = norm360(rawPos.longitude);
    const sign = signOf(lon);
    const deg = degInSign(lon);
    const nak = nakshatraOf(lon);
    const retrograde = (planet === 'Rahu' || planet === 'Ketu') ? true : rawPos.speed < 0;
    const taraInfo = computeTaraBala(nak.index, natalChart.nakshatra?.index);

    const rawIntervals = extractPlanetSignIntervals(timeline, planet, refJD, tz);
    // Fallback if horizon edge leaves current uncaptured
    const intervals = rawIntervals.length ? rawIntervals : [{
      id: `${planet}-${sign}-now`,
      planet,
      sign,
      signName: C.SIGNS[sign],
      startJD: refJD,
      endJD: addYearsToJD(refJD, 1),
      startDate: jdToLocalDateISO(refJD, tz),
      endDate: jdToLocalDateISO(addYearsToJD(refJD, 1), tz),
      durationDays: 365,
      isCurrent: true,
      isUpcoming: false,
      isRetroReturn: false,
      progressPercent: 1,
      daysRemaining: 365,
      daysUntilStart: 0,
    }];

    const currentIdx = Math.max(0, intervals.findIndex((iv) => iv.isCurrent));
    const currentRaw = intervals[currentIdx];
    const upcomingRaws = intervals.slice(currentIdx + 1, currentIdx + 5);

    const currentAnalyzed = analyzeIntervalForChart({
      interval: currentRaw,
      natalChart,
      av,
      dashaState,
      liveNakInfo: nak,
      lang: effectiveLang,
    });

    const upcomingAnalyzed = upcomingRaws.map((iv) => analyzeIntervalForChart({
      interval: iv,
      natalChart,
      av,
      dashaState,
      liveNakInfo: null,
      lang: effectiveLang,
    }));

    upcomingAnalyzed.forEach((item) => upcomingChronological.push(item));

    planetReports[planet] = {
      planet,
      title: PLANET_TITLES[effectiveLang][planet],
      localName: labelPlanet(planet, effectiveLang),
      live: {
        longitude: round(lon, 4),
        sign,
        signName: C.SIGNS[sign],
        signNameLocal: labelSign(sign, effectiveLang),
        degreeInSign: round(deg, 2),
        degreeArc: toArc(deg),
        retrograde,
        houseFromLagna: houseOf(sign, natalChart.lagna.sign),
        houseFromMoon: houseOf(sign, natalChart.rasi.sign),
        nakshatra: {
          ...nak,
          localName: labelNak(nak.index, effectiveLang),
          lordLocal: labelPlanet(nak.lord, effectiveLang),
        },
        taraBala: taraInfo ? {
          ...taraInfo,
          name: TARA_NAMES[effectiveLang][taraInfo.tara],
          effect: TARA_EFFECT[effectiveLang][taraInfo.tara],
        } : null,
      },
      current: currentAnalyzed,
      upcoming: upcomingAnalyzed,
    };
  }

  upcomingChronological.sort((a, b) => a.startJD - b.startJD);

  const notifications = buildNotifications({
    planetReports,
    gochara,
    natalChart,
    lang: effectiveLang,
  });

  // Double transit summary localized
  const doubleTransitHouses = (gochara.doubleTransitHouses || []).map((d) => ({
    ...d,
    signNameLocal: labelSign(natalChart.houses?.[d.house - 1]?.sign ?? 0, effectiveLang),
  }));

  return {
    lang: effectiveLang,
    ephemerisDriver: ephemeris.driver,
    ayanamsaSystem: 'Lahiri (Chitrapaksha)',
    referenceDate: jdToLocalDateISO(refJD, tz),
    timezone: tz,
    chartContext: {
      lagnaSign: natalChart.lagna.sign,
      lagnaName: natalChart.lagna.signName,
      lagnaNameLocal: labelSign(natalChart.lagna.sign, effectiveLang),
      moonSign: natalChart.rasi.sign,
      moonSignName: natalChart.rasi.signName,
      moonSignNameLocal: labelSign(natalChart.rasi.sign, effectiveLang),
      nakshatraIndex: natalChart.nakshatra?.index,
      nakshatraName: natalChart.nakshatra?.name,
      nakshatraNameLocal: labelNak(natalChart.nakshatra?.index, effectiveLang),
      nakshatraPada: natalChart.nakshatra?.pada,
      nakshatraLord: natalChart.nakshatra?.lord,
      nakshatraLordLocal: natalChart.nakshatra?.lord ? labelPlanet(natalChart.nakshatra.lord, effectiveLang) : null,
      currentDasha: dashaState ? {
        mahadasha: dashaState.mahadasha?.lord || null,
        mahadashaLocal: dashaState.mahadasha?.lord ? labelPlanet(dashaState.mahadasha.lord, effectiveLang) : null,
        antardasha: dashaState.antardasha?.lord || null,
        antardashaLocal: dashaState.antardasha?.lord ? labelPlanet(dashaState.antardasha.lord, effectiveLang) : null,
      } : null,
    },
    compositeScore: gochara.compositeScore,
    doubleTransitHouses,
    notifications,
    planets: planetReports,
    upcomingTimeline: upcomingChronological,
    planetOrder: SLOW_TRANSIT_PLANETS,
    domainOrder: DOMAIN_ORDER,
  };
}

module.exports = {
  SLOW_TRANSIT_PLANETS,
  computeLiveTransitReport,
  extractPlanetSignIntervals,
  computeTaraBala,
};
