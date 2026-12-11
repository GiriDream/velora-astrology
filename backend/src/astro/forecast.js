/**
 * astro/forecast.js: personalised Daily and Monthly forecast (English / Tamil).
 *
 * Classical, rule-based and deterministic. For each day it combines:
 *   - Chandra Bala : the Moon's transit house counted from your birth Moon
 *   - Tara Bala    : the transiting Moon's nakshatra counted from your birth nakshatra (9-fold cycle)
 *   - Vara lord    : strength of the weekday's ruling planet in your chart
 *   - Gochara      : Jupiter, Saturn and the nodes from your birth Moon (incl. Sade Sati phases)
 *   - Dasha        : the running Mahadasha/Antardasha themes
 * The Moon is read at 06:00 local time (a sunrise-like convention). This is a tendency guide, not a prediction.
 */
const { DateTime } = require('luxon');
const C = require('../constants/astro');
const DT = require('./horoscopeDataTa');
const { ordinal } = require('./text');
const { analyzeGochara } = require('./transit');
const { computePanchangam } = require('./panchangam');
const { planetStrength, currentPeriods, activatedHouses } = require('./horoscopeReading');
const { REMEDY_DATA } = require('./remedies');
const { nowJD } = require('./time');

const METHOD_VERSION = 'forecast-1.0';
const WEEKDAY_LORDS = ['Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn'];
const EN_WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const EN_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const EN_MON_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const round1 = (n) => Math.round(n * 10) / 10;

// Moon's transit house counted from the birth Moon
const CHANDRA = { 1: 1.5, 2: -0.3, 3: 1.5, 4: -0.8, 5: -0.3, 6: 1.5, 7: 1.5, 8: -1.8, 9: -0.2, 10: 1.8, 11: 1.8, 12: -1 };
// Tara (1..9): Janma, Sampat, Vipat, Kshema, Pratyak, Sadhana, Naidhana, Mitra, Parama Mitra
const TARA = [null, -0.4, 1, -1, 1, -1, 1, -1.4, 1, 1];

const TEXT = {
  en: {
    weekday: (i) => EN_WEEKDAYS[i],
    month: (i) => EN_MONTHS[i],
    dateShort: (iso) => { const d = DateTime.fromISO(iso); return `${d.day} ${EN_MON_SHORT[d.month - 1]}`; },
    planet: (p) => p,
    sign: (i) => C.SIGNS[i],
    taraName: ['', 'Janma', 'Sampat', 'Vipat', 'Kshema', 'Pratyak', 'Sadhana', 'Naidhana', 'Mitra', 'Parama Mitra'],
    taraMeaning: ['', 'sensitive day, look after your health and mood', 'gains and prosperity', 'obstacles are possible', 'well-being and comfort', 'hindrances, go slowly', 'achievement and progress', 'difficulty, extra care needed', 'friendly support', 'strong support from others'],
    rating: { excellent: 'Excellent', good: 'Good', average: 'Average', careful: 'Be careful', difficult: 'Difficult' },
    focus: (houseShort) => `Your attention naturally turns to ${houseShort}.`,
    dayHeadline: (d) => `${d.weekdayLabel}: ${d.ratingText} day`,
    daySummary: (d) => `The Moon is in ${d.moonSignLabel}, the ${ordinal(d.chandraHouse)} house from your birth Moon (${d.chandraGood ? 'a supportive position' : d.chandrashtama ? 'Chandrashtama, a sensitive position' : 'a neutral to mixed position'}). Tara Bala is ${d.taraName} (${d.taraMeaning}). ${d.focusText}`,
    chandrashtama: 'The Moon is in the 8th house from your birth Moon today (Chandrashtama): traditionally a day to stay calm and avoid starting major things.',
    dos: {
      good: ['Start important tasks, meetings or learning', 'Reach out to people you want to connect with', 'Make progress on goals you have been postponing'],
      average: ['Handle routine work and planning', 'Review your tasks, money and commitments'],
      careful: ['Keep the day simple and prioritise the key tasks', 'Double-check documents, messages and travel plans', 'Make time for rest, prayer or quiet'],
    },
    avoids: {
      good: ['Overcommitting; keep a realistic plan'],
      average: ['Major irreversible decisions without a second look'],
      careful: ['Launching big ventures, heated arguments, rushed decisions and risky spending'],
    },
    dashaLine: (md, ad, themes) => `Running period: ${md}${ad ? `-${ad}` : ''}. Its themes (${themes}) stay in the background of every day.`,
    colourLine: (weekday, lord, colour) => `${weekday} is ruled by ${lord}: a ${colour} touch is traditionally considered supportive.`,
    gochara: {
      jupiter: (h, guru) => `Jupiter is in the ${ordinal(h)} house from your Moon${guru ? ' (a supportive Jupiter transit)' : ''}.`,
      saturn: (h) => `Saturn is in the ${ordinal(h)} house from your Moon.`,
      sade: (h) => `Sade Sati (${h === 12 ? 'rising phase' : h === 1 ? 'peak phase' : 'setting phase'}) is running: steady discipline and patience help.`,
      ashtama: 'Saturn is in the 8th from your Moon (Ashtama Sani): go steady with health, money and big changes.',
      ardhashtama: 'Saturn is in the 4th from your Moon (Ardhashtama Sani): give extra care to home and emotional comfort.',
    },
    monthHeadline: (label) => `${label} forecast`,
    monthSummary: (best, careful, chandra) => {
      let s = '';
      if (best.length) s += `The most supportive days look like ${best.join(', ')}. `;
      if (careful.length) s += `Take extra care on ${careful.join(', ')}. `;
      if (chandra.length) s += `Chandrashtama days (Moon in your 8th): ${chandra.join(', ')}. `;
      return s.trim();
    },
    monthAdvice: (comp) => (comp >= 0.25 ? 'The slower planets support you this month: a good time to build and commit.' : comp <= -0.25 ? 'The slower planets ask for patience this month: prefer steady routines over big risks.' : 'The slower planets are neutral this month: your own effort sets the tone.'),
    disclaimer: 'This forecast applies classical Chandra Bala, Tara Bala, weekday and transit rules to your birth chart. It describes tendencies, not certainties; please use your own judgement.',
  },
  ta: {
    weekday: (i) => DT.WEEKDAYS[i],
    month: (i) => DT.MONTHS[i],
    dateShort: (iso) => { const d = DateTime.fromISO(iso); return `${d.day} ${DT.MONTHS[d.month - 1]}`; },
    planet: (p) => DT.PLANET_NAMES[p],
    sign: (i) => DT.SIGN_NAMES[i],
    taraName: ['', 'ஜன்ம', 'சம்பத்', 'விபத்', 'க்ஷேம', 'பிரத்யக்', 'சாதக', 'நைதன', 'மித்ர', 'பரம மித்ர'],
    taraMeaning: ['', 'உணர்வுமிக்க நாள்; உடல்நலத்திலும் மனநிலையிலும் கவனம்', 'லாபமும் செழிப்பும்', 'தடைகள் வர வாய்ப்பு', 'நலமும் வசதியும்', 'இடையூறுகள்; நிதானமாகச் செல்லவும்', 'சாதனையும் முன்னேற்றமும்', 'சிரமம்; கூடுதல் கவனம் தேவை', 'நட்பான ஆதரவு', 'பிறரிடமிருந்து வலுவான ஆதரவு'],
    rating: { excellent: 'மிகச் சிறப்பு', good: 'நன்று', average: 'சராசரி', careful: 'கவனம் தேவை', difficult: 'சவாலான நாள்' },
    focus: (houseShort) => `உங்கள் கவனம் இயல்பாகவே ${houseShort} பக்கம் திரும்பும்.`,
    dayHeadline: (d) => `${d.weekdayLabel}: ${d.ratingText}`,
    daySummary: (d) => `சந்திரன் ${d.moonSignLabel} ராசியில் உள்ளார்; இது உங்கள் ஜன்ம ராசியிலிருந்து ${d.chandraHouse}-ஆம் வீடு (${d.chandraGood ? 'ஆதரவான நிலை' : d.chandrashtama ? 'சந்திராஷ்டமம், உணர்திறன் மிக்க நிலை' : 'நடுநிலை அல்லது கலவையான நிலை'}). தாரா பலம் ${d.taraName} (${d.taraMeaning}). ${d.focusText}`,
    chandrashtama: 'இன்று சந்திரன் உங்கள் ஜன்ம ராசிக்கு 8-ஆம் இடத்தில் (சந்திராஷ்டமம்): பாரம்பரியமாக அமைதி காத்து, பெரிய விஷயங்களைத் தொடங்குவதைத் தவிர்க்க வேண்டிய நாள்.',
    dos: {
      good: ['முக்கியமான பணிகள், சந்திப்புகள் அல்லது கற்றலைத் தொடங்கலாம்', 'நீங்கள் தொடர்புகொள்ள விரும்புபவர்களை அணுகலாம்', 'தள்ளிப்போடிய இலக்குகளில் முன்னேறலாம்'],
      average: ['வழக்கமான பணிகளையும் திட்டமிடலையும் செய்யலாம்', 'பணிகள், பணம் மற்றும் கடமைகளை மறுஆய்வு செய்யலாம்'],
      careful: ['நாளை எளிமையாக வைத்து முக்கியப் பணிகளுக்கு முன்னுரிமை கொடுங்கள்', 'ஆவணங்கள், தகவல்கள் மற்றும் பயணத் திட்டங்களை இருமுறை சரிபாருங்கள்', 'ஓய்வு, பிரார்த்தனை அல்லது அமைதிக்கு நேரம் ஒதுக்குங்கள்'],
    },
    avoids: {
      good: ['அதிகமாகப் பொறுப்புகளை ஏற்பதைத் தவிர்க்கவும்; நடைமுறைக்கேற்ற திட்டம் வைத்திருங்கள்'],
      average: ['மறுபரிசீலனை இல்லாமல் மாற்ற முடியாத பெரிய முடிவுகளை எடுக்க வேண்டாம்'],
      careful: ['பெரிய முயற்சிகளைத் தொடங்குதல், கடும் வாக்குவாதம், அவசர முடிவுகள் மற்றும் ஆபத்தான செலவுகளைத் தவிர்க்கவும்'],
    },
    dashaLine: (md, ad, themes) => `நடப்பு காலகட்டம்: ${md}${ad ? `-${ad}` : ''}. அதன் விஷயங்கள் (${themes}) ஒவ்வொரு நாளின் பின்னணியிலும் இருக்கும்.`,
    colourLine: (weekday, lord, colour) => `${weekday} கிழமையின் அதிபதி ${lord}: ${colour} நிறம் பாரம்பரியமாக ஆதரவானதாகக் கருதப்படுகிறது.`,
    gochara: {
      jupiter: (h, guru) => `குரு உங்கள் சந்திரனிலிருந்து ${h}-ஆம் வீட்டில் உள்ளார்${guru ? ' (ஆதரவான குரு பெயர்ச்சி)' : ''}.`,
      saturn: (h) => `சனி உங்கள் சந்திரனிலிருந்து ${h}-ஆம் வீட்டில் உள்ளார்.`,
      sade: (h) => `ஏழரைச் சனி (${h === 12 ? 'தொடக்க கட்டம்' : h === 1 ? 'உச்ச கட்டம்' : 'நிறைவு கட்டம்'}) நடக்கிறது: நிலையான ஒழுக்கமும் பொறுமையும் உதவும்.`,
      ashtama: 'சனி உங்கள் சந்திரனுக்கு 8-ஆம் இடத்தில் (அஷ்டமச் சனி): உடல்நலம், பணம் மற்றும் பெரிய மாற்றங்களில் நிதானம் தேவை.',
      ardhashtama: 'சனி உங்கள் சந்திரனுக்கு 4-ஆம் இடத்தில் (அர்த்தாஷ்டமச் சனி): வீடு மற்றும் மன ஆறுதலில் கூடுதல் கவனம் கொடுங்கள்.',
    },
    monthHeadline: (label) => `${label} பலன்`,
    monthSummary: (best, careful, chandra) => {
      let s = '';
      if (best.length) s += `மிகவும் ஆதரவான நாட்கள்: ${best.join(', ')}. `;
      if (careful.length) s += `கூடுதல் கவனம் தேவைப்படும் நாட்கள்: ${careful.join(', ')}. `;
      if (chandra.length) s += `சந்திராஷ்டம நாட்கள் (சந்திரன் உங்கள் 8-ஆம் இடத்தில்): ${chandra.join(', ')}. `;
      return s.trim();
    },
    monthAdvice: (comp) => (comp >= 0.25 ? 'மெதுவாக நகரும் கிரகங்கள் இந்த மாதம் உங்களுக்கு ஆதரவாக உள்ளன: கட்டமைக்கவும் உறுதியளிக்கவும் நல்ல நேரம்.' : comp <= -0.25 ? 'மெதுவாக நகரும் கிரகங்கள் இந்த மாதம் பொறுமையைக் கோருகின்றன: பெரிய ரிஸ்க்குகளை விட நிலையான வழக்கங்களுக்கு முன்னுரிமை கொடுங்கள்.' : 'மெதுவாக நகரும் கிரகங்கள் இந்த மாதம் நடுநிலையில் உள்ளன: உங்கள் சொந்த முயற்சியே தொனியை அமைக்கும்.'),
    disclaimer: 'இந்தப் பலன் உங்கள் ஜாதகத்துக்குப் பாரம்பரிய சந்திர பலம், தாரா பலம், கிழமை மற்றும் கோசார விதிகளைப் பயன்படுத்தி உருவாக்கப்பட்டது. இது போக்குகளைக் குறிக்கிறதே தவிர உறுதிப்பாடுகளை அல்ல; உங்கள் சொந்த விவேகத்தையும் பயன்படுத்துங்கள்.',
  },
};

const ratingOf = (score) => (score >= 4.2 ? 'excellent' : score >= 3.5 ? 'good' : score >= 2.7 ? 'average' : score >= 1.9 ? 'careful' : 'difficult');
const bucket = (rating) => (rating === 'excellent' || rating === 'good' ? 'good' : rating === 'average' ? 'average' : 'careful');

function dawnJD(dateLocal, tz) {
  const dt = DateTime.fromISO(`${dateLocal}T06:00:00`, { zone: tz });
  if (!dt.isValid) throw Object.assign(new Error('Invalid date or time zone'), { statusCode: 400 });
  return dt.toMillis() / 86400000 + 2440587.5;
}

function weekdayIndex(dateLocal) {
  const d = DateTime.fromISO(dateLocal);
  return d.weekday % 7; // Sunday = 0
}

function scoreDay({ chart, shadbala, ephemeris, dateLocal, tz, gochScore, T }) {
  const jd = dawnJD(dateLocal, tz);
  const moonLon = ephemeris.longitudes(jd, ['Moon']).Moon;
  const tSign = Math.floor(moonLon / 30) % 12;
  const tNak = Math.floor(moonLon / (360 / 27)) % 27;
  const natalSign = chart.rasi.sign;
  const natalNak = chart.planets.Moon.nakshatra.index;
  const chandraHouse = ((tSign - natalSign + 12) % 12) + 1;
  const taraIdx = ((tNak - natalNak + 27) % 27 + 1) % 9 || 9;
  const wd = weekdayIndex(dateLocal);
  const lord = WEEKDAY_LORDS[wd];
  const lordEffect = clamp(planetStrength(chart, shadbala, lord) * 0.3, -0.6, 0.6);

  const raw = 3 + CHANDRA[chandraHouse] * 0.45 + TARA[taraIdx] * 0.45 + lordEffect + gochScore * 0.8;
  const score = round1(clamp(raw, 1, 5));
  const rating = ratingOf(score);
  const focusHouse = ((tSign - chart.lagna.sign + 12) % 12) + 1;

  return {
    date: dateLocal,
    weekday: wd,
    weekdayLabel: T.weekday(wd),
    weekdayLord: lord,
    score,
    rating,
    ratingText: T.rating[rating],
    moonSign: tSign,
    moonSignLabel: T.sign(tSign),
    chandraHouse,
    chandraGood: [1, 3, 6, 7, 10, 11].includes(chandraHouse),
    chandrashtama: chandraHouse === 8,
    taraIdx,
    taraName: T.taraName[taraIdx],
    taraMeaning: T.taraMeaning[taraIdx],
    taraGood: TARA[taraIdx] > 0,
    focusHouse,
  };
}

function gocharaInfo({ chart, ephemeris, jd, T }) {
  const g = analyzeGochara({ natalChart: chart, ephemeris, targetJD: jd });
  const lines = [];
  lines.push(T.gochara.jupiter(g.planets.Jupiter.houseFromMoon, g.flags.guruBala));
  lines.push(T.gochara.saturn(g.planets.Saturn.houseFromMoon));
  if (g.flags.sadeSati) lines.push(T.gochara.sade(g.planets.Saturn.houseFromMoon));
  if (g.flags.ashtamaSani) lines.push(T.gochara.ashtama);
  if (g.flags.ardhashtamaSani) lines.push(T.gochara.ardhashtama);
  return { score: g.compositeScore, lines, flags: g.flags };
}

const TITHI_TA = {
  Pratipada: 'பிரதமை', Dwitiya: 'துவிதியை', Tritiya: 'திரிதியை', Chaturthi: 'சதுர்த்தி', Panchami: 'பஞ்சமி', Shashthi: 'சஷ்டி',
  Saptami: 'சப்தமி', Ashtami: 'அஷ்டமி', Navami: 'நவமி', Dashami: 'தசமி', Ekadashi: 'ஏகாதசி', Dwadashi: 'துவாதசி',
  Trayodashi: 'திரயோதசி', Chaturdashi: 'சதுர்த்தசி', Purnima: 'பௌர்ணமி', Amavasya: 'அமாவாசை',
};

function localisePanchang(L, p) {
  const tithiName = p.tithi.name;
  const paksha = /Krishna/i.test(p.tithi.paksha) ? 'Krishna' : 'Shukla';
  if (L !== 'ta') return { tithi: `${p.tithi.paksha} ${tithiName}`, nakshatra: p.nakshatra.name };
  const nakIdx = C.NAKSHATRAS.findIndex((n) => n.name === p.nakshatra.name);
  return {
    tithi: `${paksha === 'Krishna' ? 'தேய்பிறை' : 'வளர்பிறை'} ${TITHI_TA[tithiName] || tithiName}`,
    nakshatra: nakIdx >= 0 ? DT.NAK_NAMES[nakIdx] : p.nakshatra.name,
  };
}

function houseShortFor(lang, h) {
  return lang === 'ta' ? DT.HOUSES[h].short : require('./horoscopeData').HOUSES[h].short;
}

/**
 * @param {object} p { chart, shadbala, dashaTimeline, ephemeris, dateLocal, range, tz, lat, lon, lang }
 */
function buildForecast({ chart, shadbala, dashaTimeline, ephemeris, dateLocal, range = 'day', tz = 'Asia/Kolkata', lat, lon, lang = 'en' }) {
  const L = lang === 'ta' ? 'ta' : 'en';
  const T = TEXT[L];
  const base = DateTime.fromISO(dateLocal, { zone: tz });
  if (!base.isValid) throw Object.assign(new Error('Invalid date'), { statusCode: 400 });
  const midJD = dawnJD(base.toISODate(), tz) + (range === 'month' ? 14 - base.day + 1 : 0);

  const goch = gocharaInfo({ chart, ephemeris, jd: midJD, T });
  const periods = currentPeriods(dashaTimeline, dawnJD(base.toISODate(), tz));
  const dashaLine = periods
    ? T.dashaLine(
      T.planet(periods.md.lord), periods.ad ? T.planet(periods.ad.lord) : null,
      [...activatedHouses(chart, periods.md.lord)].sort((a, b) => a - b).slice(0, 3).map((h) => houseShortFor(L, h)).join(', ')
    )
    : null;

  if (range === 'month') {
    const daysInMonth = base.daysInMonth;
    const days = [];
    for (let d = 1; d <= daysInMonth; d += 1) {
      const iso = base.set({ day: d }).toISODate();
      days.push(scoreDay({ chart, shadbala, ephemeris, dateLocal: iso, tz, gochScore: goch.score, T }));
    }
    const sorted = days.slice().sort((a, b) => b.score - a.score || a.date.localeCompare(b.date));
    const best = sorted.filter((d) => d.rating === 'excellent' || d.rating === 'good').slice(0, 5).map((d) => T.dateShort(d.date));
    const careful = days.slice().sort((a, b) => a.score - b.score || a.date.localeCompare(b.date))
      .filter((d) => d.rating === 'careful' || d.rating === 'difficult').slice(0, 5).map((d) => T.dateShort(d.date));
    const chandra = days.filter((d) => d.chandrashtama).map((d) => T.dateShort(d.date));
    const monthLabel = `${T.month(base.month - 1)} ${base.year}`;
    return {
      methodVersion: METHOD_VERSION,
      lang: L,
      range: 'month',
      month: base.toFormat('yyyy-MM'),
      monthLabel,
      headline: T.monthHeadline(monthLabel),
      summary: T.monthSummary(best, careful, chandra),
      advice: T.monthAdvice(goch.score),
      gochara: goch.lines,
      dasha: dashaLine,
      days: days.map((d) => ({
        date: d.date, weekday: d.weekday, weekdayLabel: d.weekdayLabel, score: d.score, rating: d.rating, ratingText: d.ratingText,
        moonSignLabel: d.moonSignLabel, chandraHouse: d.chandraHouse, chandrashtama: d.chandrashtama, taraName: d.taraName,
      })),
      disclaimer: T.disclaimer,
    };
  }

  // ---- single day
  const day = scoreDay({ chart, shadbala, ephemeris, dateLocal: base.toISODate(), tz, gochScore: goch.score, T });
  day.focusText = T.focus(houseShortFor(L, day.focusHouse));
  const b = bucket(day.rating);
  const dos = [...T.dos[b]];
  const avoids = [...T.avoids[b]];
  if (day.chandrashtama) avoids.unshift(T.chandrashtama);

  let panchang = null;
  if (typeof lat === 'number' && typeof lon === 'number') {
    try {
      const p = computePanchangam({ dateLocal: day.date, lat, lon, tzIdentifier: tz, ephemeris });
      const lp = localisePanchang(L, p);
      panchang = {
        tithi: lp.tithi,
        nakshatra: lp.nakshatra,
        sunrise: p.sunTimes.sunrise,
        sunset: p.sunTimes.sunset,
        rahuKalam: p.muhurtas.rahuKalam?.range || null,
        yamagandam: p.muhurtas.yamagandam?.range || null,
        abhijit: p.muhurtas.abhijit?.range || null,
      };
    } catch {
      panchang = null; // optional extra; never fail the forecast because of it
    }
  }

  const colour = REMEDY_DATA[L][day.weekdayLord].colour;
  return {
    methodVersion: METHOD_VERSION,
    lang: L,
    range: 'day',
    date: day.date,
    headline: T.dayHeadline(day),
    score: day.score,
    rating: day.rating,
    ratingText: day.ratingText,
    summary: T.daySummary(day),
    moon: { sign: day.moonSignLabel, houseFromBirthMoon: day.chandraHouse, chandrashtama: day.chandrashtama, tara: day.taraName, taraMeaning: day.taraMeaning },
    dos,
    avoids,
    gochara: goch.lines,
    dasha: dashaLine,
    colour: T.colourLine(day.weekdayLabel, T.planet(day.weekdayLord), colour),
    panchangam: panchang,
    disclaimer: T.disclaimer,
  };
}

module.exports = { buildForecast, METHOD_VERSION, scoreDay, TARA, CHANDRA };
