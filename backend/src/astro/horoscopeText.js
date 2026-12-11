/**
 * astro/horoscopeText.js: language packs (English / Tamil) for the full-horoscope engine.
 *
 * The engine decides WHAT to say (scores, factors, rankings); a pack decides HOW to say it in a language.
 * Both packs expose the same functions. Planet/sign/house keys passed in are always the English
 * identifiers used by the chart engine; packs translate them for display.
 */
const C = require('../constants/astro');
const DE = require('./horoscopeData');
const DT = require('./horoscopeDataTa');
const { ordinal } = require('./text');

const stripDot = (s) => String(s || '').replace(/[.\s]+$/, '');
const lowerFirst = (s) => (s ? s.charAt(0).toLowerCase() + s.slice(1) : s);
const article = (word) => (/^[aeiou]/i.test(word) ? 'an' : 'a');

const EN_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const enJoin = (arr) => {
  if (arr.length <= 1) return arr.join('');
  return `${arr.slice(0, -1).join(', ')} and ${arr[arr.length - 1]}`;
};

// ====================================================================== ENGLISH
const en = {
  lang: 'en',
  // ---- names & data
  planet: (p) => p,
  sign: (i) => C.SIGNS[i],
  signCond: (i) => C.SIGNS[i],
  areaWithLabel: (title, label) => `${title.toLowerCase()} (${label.toLowerCase()})`,
  nak: (i) => C.NAKSHATRAS[i].name,
  ord: (n) => ordinal(n),
  houseName: (h) => DE.HOUSES[h].name,
  houseShort: (h) => DE.HOUSES[h].short,
  houseSignificance: (h) => DE.HOUSES[h].significance,
  signTrait: (i) => DE.SIGN_TRAITS[i],
  planetKeywords: (p) => DE.PLANETS[p].keywords,
  planetInHouse: (p, h) => DE.PLANET_IN_HOUSE[p][h],
  nakProfile: (i) => DE.NAKSHATRA_PROFILES[i],
  pada: (n) => DE.PADAS[n],
  areaData: (id) => {
    const a = DE.LIFE_AREAS.find((x) => x.id === id);
    return { title: a.title, positive: a.advice.positive, challenge: a.advice.challenge };
  },
  strengthText: (k) => k,
  areaLabelText: (k) => k,
  join: enJoin,
  inline: (s) => lowerFirst(s),         // lower-case the first letter when a phrase continues a sentence
  inlineTitle: (s) => s.toLowerCase(),
  endSentence: (s) => { const t = stripDot(s); return t.endsWith('…') ? t : `${t}.`; },
  monthYear: (iso) => {
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? '' : `${EN_MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
  },
  shorten: (s, n) => {
    const t = String(s || '');
    if (t.length <= n) return t;
    return `${t.slice(0, n).replace(/\s+\S*$/, '').replace(/[.,;:\s]+$/, '')}…`;
  },
  periodLabel: (md, ad) => `${md}${ad ? `-${ad}` : ''}`,
  moonNakshatraLabel: (name, pada) => `${name} pada ${pada}`,
  listItem: (text, area) => `${text} (${area.toLowerCase()})`,
  localizeRange: (str) => str,

  yoga: (y) => {
    const shortName = y.name.replace(/\s*\([^)]*\)/g, '').trim();
    return { name: y.name, shortName, effect: y.effect || '' };
  },

  // ---- templates
  dignity: (kind, sign, retro, combust) => {
    let base;
    if (kind === 'exalted') base = `exalted in ${sign}`;
    else if (kind === 'own') base = `in its own sign ${sign}`;
    else if (kind === 'moolatrikona') base = `in its moolatrikona sign ${sign}`;
    else if (kind === 'debilitated') base = `debilitated in ${sign}`;
    else if (kind === 'friend') base = `in the friendly sign ${sign}`;
    else if (kind === 'enemy') base = `in the enemy sign ${sign}`;
    else base = `in ${sign}`;
    if (retro) base += ' (retrograde)';
    if (combust) base += ' (combust)';
    return base;
  },
  lordNote: (kind) => ({
    own: 'the lord stays in its own house, which strengthens and focuses these matters',
    viparita: 'a reversal pattern (viparita): difficulty here tends to turn into resilience and eventual gain',
    dusthana: 'the lord falls in a house of struggle, so these matters involve delays or sacrifice but also build resilience',
    power: 'the lord is in a power house, which supports and stabilises these matters',
    growth: 'the lord is in a growth house, so results improve with time and effort',
    plain: 'the lord connects these matters with that house',
  }[kind]),
  houseIntro: (h, signIdx) => `The ${ordinal(h)} house (${DE.HOUSES[h].name}) covers ${DE.HOUSES[h].short} and falls in ${C.SIGNS[signIdx]}, ${article(DE.SIGN_TRAITS[signIdx])} ${DE.SIGN_TRAITS[signIdx]} sign.`,
  houseLordLine: (lord, cond, lordHouse, note) => `Its lord ${lord} is ${cond} in the ${ordinal(lordHouse)} house (${DE.HOUSES[lordHouse].short}); ${note}.`,
  occupantLine: (p, h) => `${p} here: ${lowerFirst(DE.PLANET_IN_HOUSE[p][h])}`,
  noOccupants: (lord, hasAspects) => `No planet occupies this house, so it is read mainly through its lord ${lord}${hasAspects ? ' and the aspects it receives' : ''}.`,
  aspectsLine: (sup, cha) => {
    const parts = [];
    if (sup.length) parts.push(`${enJoin(sup)} ${sup.length > 1 ? 'lend' : 'lends'} support`);
    if (cha.length) parts.push(`${enJoin(cha)} ${cha.length > 1 ? 'add' : 'adds'} pressure or intensity`);
    return `Aspects: ${parts.join(', while ')}.`;
  },

  planetLine1: (name, house, cond, phrase) => `${name} is in the ${ordinal(house)} house (${DE.HOUSES[house].short}), ${cond}: ${lowerFirst(phrase)}`,
  planetRoute: (kind, name, starLord, slHouse) => {
    if (kind === 'self') return `${name} is its own star-lord, so its results are concentrated and direct.`;
    if (kind === 'same') return `Its star-lord ${starLord} sits in the same house, so results arrive quickly and in a focused way.`;
    return `Its results are delivered through its star-lord ${starLord}, placed in the ${ordinal(slHouse)} house (${DE.HOUSES[slHouse].short}), so ${DE.HOUSES[slHouse].short} become the channel through which ${name}'s promise materialises.`;
  },
  planetLine2: (nakIdx, deity, gift, route) => `In ${C.NAKSHATRAS[nakIdx].name} nakshatra (${deity}) it gains ${gift}. ${route}`,
  planetLine3: ({ pada, d9Sign, vargottama, ruled, shadow }) => {
    const pd = DE.PADAS[pada];
    const lordText = ruled.length ? ` As ruler of the ${enJoin(ruled.map(ordinal))} house${ruled.length > 1 ? 's' : ''}, it ties ${enJoin(ruled.map((r) => DE.HOUSES[r].short))} to this placement.` : '';
    const watch = shadow ? ` Watch for ${shadow}.` : '';
    return `Pada ${pada} (${pd.aim}) steers this toward ${pd.text}; in the Navamsa it falls in ${d9Sign}${vargottama ? ' (vargottama: the same sign as in the birth chart, which strengthens it)' : ''}.${lordText}${watch}`;
  },

  fLord: (h, lord, cond, lordHouse) => `The ${ordinal(h)} lord ${lord} is ${cond} in the ${ordinal(lordHouse)} house (${DE.HOUSES[lordHouse].short})`,
  fOccupant: (p, h, clause) => `${p} in the ${ordinal(h)} house: ${lowerFirst(clause)}`,
  fAspect: (list, h) => `${enJoin(list)} ${list.length > 1 ? 'aspect' : 'aspects'} the ${ordinal(h)} house`,
  fKaraka: (k, areaTitle, cond, house) => `${k} (natural significator of ${areaTitle.toLowerCase()}) is ${cond} in the ${ordinal(house)} house`,
  fNakStrong: (lord, lead, nakName, starLord, gift) => `${lord}, lord of the ${ordinal(lead)}, sits in ${nakName} (${starLord}-ruled), which brings ${gift}`,
  fNakWeak: (lord, lead, nakName, shadow) => `${lord}, lord of the ${ordinal(lead)}, sits in ${nakName}, so watch for ${shadow}`,
  fYoga: (yl, eff) => `${yl.shortName}${eff ? `: ${eff}` : ''}`,

  areaOpen: (title, lead, signName, lord, cond, lordHouse) => `${title} is read mainly from the ${ordinal(lead)} house (${signName}), whose lord ${lord} is ${cond} in the ${ordinal(lordHouse)} house (${DE.HOUSES[lordHouse].short}).`,
  supports: (joined) => `What supports you: ${joined}`,
  attention: (joined) => `What needs attention: ${joined}`,
  marriageLine: (kind, love, arr) => {
    const pattern = kind === 'love' ? 'a leaning towards a love marriage' : kind === 'arranged' ? 'a leaning towards an arranged marriage' : 'a mixed love-cum-arranged pattern';
    return `On how the marriage may come about, the chart shows ${pattern} (about ${love}% love-marriage and ${arr}% arranged-marriage tendency).`;
  },
  marriagePatternShort: (kind) => (kind === 'love' ? 'a leaning towards a love marriage' : kind === 'arranged' ? 'a leaning towards an arranged marriage' : 'a mixed love-cum-arranged pattern'),
  timingLine: (md, ad) => {
    const who = [];
    if (md) who.push(`${md.lord} Mahadasha (linked to the ${enJoin(md.houses.map(ordinal))} house)`);
    if (ad) who.push(`${ad.lord} Antardasha (linked to the ${enJoin(ad.houses.map(ordinal))} house)`);
    return `The running period activates this area through the ${who.join(' and the ')}, so developments here are more likely to come to the surface now.`;
  },
  synth: (label) => ({
    'Very favourable': 'Taken together, the houses, planets and nakshatras give this area a strong foundation.',
    Favourable: 'Taken together, this area is more supported than strained.',
    Mixed: 'Taken together, this area is mixed: real potential, but it needs effort and good timing.',
    'Needs care': 'Taken together, this area asks for deliberate care; the challenges outweigh the supports.',
    Challenging: 'Taken together, this is a demanding area; steady, patient effort turns it around.',
  }[label]),
  guidance: (text) => `Practical guidance: ${text}`,

  ascLord: (lord, house, nakIdx, starLord, slHouse) => `Your ascendant lord ${lord} sits in the ${ordinal(house)} house (${DE.HOUSES[house].short}) in ${C.NAKSHATRAS[nakIdx].name}, ruled by ${starLord}. Your sense of self is therefore expressed through ${DE.HOUSES[house].short}, and its results flow through the ${ordinal(slHouse)} house (${DE.HOUSES[slHouse].short}).`,
  conjunction: (a, b, house, tone) => {
    const t = { friend: 'a cooperative blend', enemy: 'friction that calls for conscious balance', plain: 'a blend that intensifies both' }[tone];
    return `${a} and ${b} share the ${ordinal(house)} house (${DE.HOUSES[house].short}), combining ${DE.PLANETS[a].keywords} with ${DE.PLANETS[b].keywords}: ${t}.`;
  },
  sharedStar: (list, sl, slh) => `${enJoin(list)} ${list.length > 2 ? 'all' : 'both'} sit in nakshatras ruled by ${sl}, which is in the ${ordinal(slh)} house. The ${ordinal(slh)} house (${DE.HOUSES[slh].short}) becomes a focal point where several planetary results converge.`,
  focalHouse: (n, h) => `${n} planets deliver their results through the ${ordinal(h)} house (${DE.HOUSES[h].short}), making it the main stage of your life events.`,
  vargottama: (list) => `${enJoin(list)} ${list.length > 1 ? 'are' : 'is'} vargottama (same sign in the birth chart and Navamsa), so ${list.length > 1 ? 'their' : 'its'} promises are reinforced.`,
  yogaInteraction: (yl) => `${yl.name}: ${stripDot(yl.effect)}.`,

  headline: (lagnaIdx, moonIdx, nakIdx, pada) => `${C.SIGNS[lagnaIdx]} ascendant, ${C.SIGNS[moonIdx]} Moon in ${C.NAKSHATRAS[nakIdx].name} (pada ${pada})`,
  p1: (d) => `You carry ${article(DE.SIGN_TRAITS[d.lagnaIdx])} ${DE.SIGN_TRAITS[d.lagnaIdx]} ${C.SIGNS[d.lagnaIdx]} ascendant ruled by ${d.lagnaLord}, which sits in the ${ordinal(d.llHouse)} house of ${DE.HOUSES[d.llHouse].short}; your life direction is shaped largely through those matters. Your Moon in ${C.SIGNS[d.moonIdx]} (${DE.SIGN_TRAITS[d.moonIdx]}) in ${C.NAKSHATRAS[d.nakIdx].name}, pada ${d.pada}, gives an emotional nature marked by ${d.moonGift}, with a tendency toward ${d.moonShadow}. The Sun in ${C.SIGNS[d.sunIdx]}, ${ordinal(d.sunHouse)} house, points your core purpose toward ${DE.HOUSES[d.sunHouse].short}.`,
  p2: (d) => {
    let p = `Weighing all twelve houses together, the best-supported areas of your chart are ${enJoin(d.topTxt)}`;
    p += d.topFactor.length ? `. What lifts them: ${d.topFactor.join('; ')}.` : '.';
    p += ` The areas needing the most conscious effort are ${enJoin(d.lowTxt)}`;
    p += d.lowFactor.length ? `. What holds them back: ${d.lowFactor.join('; ')}.` : '.';
    return p;
  },
  p3: (d) => {
    let p = '';
    if (d.good.length) p += `Supportive combinations such as ${enJoin(d.good)} lift the areas they touch. `;
    if (d.bad.length) p += `${enJoin(d.bad)} ${d.bad.length > 1 ? 'are' : 'is'} the main challenging combination${d.bad.length > 1 ? 's' : ''}; handled with awareness, ${d.bad.length > 1 ? 'they' : 'it'} need${d.bad.length > 1 ? '' : 's'} care mainly in ${enJoin(d.badHouses)}. `;
    return p.trim();
  },
  p4: (d) => `You are currently in the ${d.mdLord}${d.adLord ? `-${d.adLord}` : ''} period (the ${d.mdLord} Mahadasha runs until ${d.endLabel}). ${d.mdLord} is linked with the ${enJoin(d.houses.map(ordinal))} house${d.houses.length > 1 ? 's' : ''}, so ${enJoin(d.themes)} are the themes most likely to come to the surface in this phase.`,
  oppNext: (lord, startLabel, themes) => `From ${startLabel} the ${lord} Mahadasha begins, bringing ${enJoin(themes)} into focus.`,
  oppYoga: (shortName, active, dashaLabel, range) => `${shortName} is ${active ? 'active now' : 'best activated'} during ${dashaLabel || ''} (${range || ''}).`,
  oppArea: (title, advice) => `${title} is well supported: ${advice}`,
  p5: (d) => {
    let p = 'Pulling it together: ';
    p += d.focalText ? `${d.focalText} ` : '';
    p += `Use ${d.topTitle.toLowerCase()} as your foundation`;
    p += `, and give deliberate attention to ${d.lowTitle.toLowerCase()}. `;
    if (d.marriageKind) p += `On how a marriage may come about, the chart shows ${en.marriagePatternShort(d.marriageKind)}. `;
    p += 'These readings describe tendencies drawn from the whole chart; your choices, effort and circumstances decide how they unfold.';
    return p;
  },
  disclaimer: 'This reading is generated from classical Vedic (Parashari) rules applied to your chart: houses, planets, nakshatras, padas, yogas and the running dasha. It describes tendencies, not certainties; astrological schools differ and no reading can be 100% accurate.',
};

// ====================================================================== TAMIL
const TA_YOGA = [
  [/^PARIVARTANA_(\w+)_(\w+)$/, (m) => ({ n: 'பரிவர்த்தனை யோகம்', e: (a, b) => `${a} மற்றும் ${b} ஆகிய கிரகங்கள் ராசிகளைப் பரிமாறிக்கொள்வதால் அவை தொடர்புடைய வீடுகள் ஒன்றையொன்று வலுப்படுத்துகின்றன`, p: [m[1], m[2]] })],
  [/^DHANA_(\w+)_(\w+)$/, (m) => ({ n: 'தன யோகம்', e: (a, b) => `${a} மற்றும் ${b} கிரகங்களின் இணைப்பு வருமானத்தையும் சொத்துச் சேர்க்கையையும் ஊக்குவிக்கிறது`, p: [m[1], m[2]] })],
  [/^GAJAKESARI/, () => ({ n: 'கஜகேசரி யோகம்', e: () => 'சந்திரனிலிருந்து குரு கேந்திரத்தில் இருப்பதால் ஞானம், நற்பெயர் மற்றும் மீள்திறன் கிடைக்கும்', p: [] })],
  [/^AMALA/, () => ({ n: 'அமல கீர்த்தி யோகம்', e: () => 'லக்னம் அல்லது சந்திரனிலிருந்து 10-ஆம் வீட்டில் சுப கிரகம் இருப்பதால் நெறிமுறையான புகழும் நீடித்த நல்லெண்ணமும் கிடைக்கும்', p: [] })],
  [/^BUDHADITYA/, () => ({ n: 'புதாதித்ய யோகம்', e: () => 'சூரியனும் புதனும் இணைவதால் அறிவுக்கூர்மை, தகவல்தொடர்பு மற்றும் தொழில் பிரகாசம் மேம்படும்', p: [] })],
  [/^SUNAPHA/, () => ({ n: 'சுனபா யோகம்', e: () => 'சந்திரனுக்கு 2-ஆம் வீட்டில் கிரகம் இருப்பதால் சுய சம்பாத்தியமும் கூர்மையான முடிவெடுக்கும் திறனும் கிடைக்கும்', p: [] })],
  [/^ANAPHA/, () => ({ n: 'அனபா யோகம்', e: () => 'சந்திரனுக்கு 12-ஆம் வீட்டில் கிரகம் இருப்பதால் நல்ல குணமும் கண்ணியமான நற்பெயரும் கிடைக்கும்', p: [] })],
  [/^VOSHI/, () => ({ n: 'வோஷி யோகம்', e: () => 'சூரியனுக்கு 12-ஆம் வீட்டில் கிரகம் இருப்பதால் தொழில் திறனும் தர்ம சிந்தனையும் வளரும்', p: [] })],
  [/^VESHI/, () => ({ n: 'வேஷி யோகம்', e: () => 'சூரியனுக்கு 2-ஆம் வீட்டில் கிரகம் இருப்பதால் உண்மையும் நிதி நிலைப்பாடும் வலுப்படும்', p: [] })],
  [/^UBHAYACHARI/, () => ({ n: 'உபயசாரி யோகம்', e: () => 'சூரியனின் இருபுறமும் கிரகங்கள் இருப்பதால் பரந்த திறன்களும் நிர்வாக ஆளுமையும் கிடைக்கும்', p: [] })],
  [/^DURUDHARA/, () => ({ n: 'துருதுரா யோகம்', e: () => 'சந்திரனின் இருபுறமும் கிரகங்கள் இருப்பதால் சமநிலையான ஆதரவும் நிலையான செல்வமும் கிடைக்கும்', p: [] })],
  [/^KEMADRUMA/, () => ({ n: 'கேமத்ரும யோகம்', e: () => 'சந்திரனின் இருபுறமும் கிரகங்கள் இல்லாததால் சந்திர தசைகளில் தன்னம்பிக்கைத் தேர்வுகள் ஏற்படலாம்', p: [] })],
  [/^SHAKATA/, () => ({ n: 'சகட யோகம்', e: () => 'குருவிலிருந்து சந்திரன் 6, 8 அல்லது 12-இல் இருப்பதால் முன்னேற்றத்தில் ஏற்ற இறக்கங்கள் வரலாம்; நிதி இருப்பு அவசியம்', p: [] })],
  [/^ADHI_YOGA/, () => ({ n: 'சந்திர அதி யோகம்', e: () => 'சந்திரனுக்கு 6, 7, 8-ஆம் இடங்களில் சுப கிரகங்கள் இருப்பதால் தலைமைத் திறனும் எதிரிகளிடமிருந்து பாதுகாப்பும் கிடைக்கும்', p: [] })],
  [/^VIPAREETA_(\d+)_(\w+)$/, (m) => ({ n: 'விபரீத ராஜயோகம்', e: (a) => `${m[1]}-ஆம் வீட்டு அதிபதி ${a} மறைவு ஸ்தானத்தில் இருப்பதால் இடையூறுகள் எதிர்பாராத லாபமாக மாறும்`, p: [m[2]] })],
  [/^MANGLIK/, () => ({ n: 'செவ்வாய் தோஷம்', e: () => 'செவ்வாயின் தாக்கம் திருமணப் பொருத்தத்தில் கவனத்தைக் கோருகிறது; பொருத்தம் பார்த்து பொறுமையுடன் செயல்படுவது நல்லது', p: [] })],
  [/^RAJA_YK_(\w+)$/, (m) => ({ n: 'யோககாரக ராஜயோகம்', e: (a) => `${a} கேந்திரம் மற்றும் திரிகோணம் இரண்டுக்கும் அதிபதியாக இருப்பதால் அதிகாரமும் அந்தஸ்து உயர்வும் கிடைக்கும்`, p: [m[1]] })],
  [/^RAJA_(\w+)_(\w+)$/, (m) => ({ n: 'ராஜயோகம்', e: (a, b) => `${a} மற்றும் ${b} கிரகங்களின் இணைப்பு அந்தஸ்து, தொழில் உயர்வு மற்றும் அதிகாரத்தை உருவாக்கும்`, p: [m[1], m[2]] })],
  [/^MP_MARS/, () => ({ n: 'ருசக யோகம்', e: () => 'தைரியம், தலைமை மற்றும் செயல்திறனுக்கான பஞ்ச மகாபுருஷ யோகம்', p: [] })],
  [/^MP_MERCURY/, () => ({ n: 'பத்ர யோகம்', e: () => 'கூர்மையான அறிவு, பேச்சுத் திறன் மற்றும் வணிகத் திறமைக்கான பஞ்ச மகாபுருஷ யோகம்', p: [] })],
  [/^MP_JUPITER/, () => ({ n: 'ஹம்ச யோகம்', e: () => 'ஞானம், நெறிமுறை அதிகாரம் மற்றும் ஆன்மிக அருளுக்கான பஞ்ச மகாபுருஷ யோகம்', p: [] })],
  [/^MP_VENUS/, () => ({ n: 'மாளவ்ய யோகம்', e: () => 'கலை நுட்பம், வசதி மற்றும் இணக்கமான உறவுகளுக்கான பஞ்ச மகாபுருஷ யோகம்', p: [] })],
  [/^MP_SATURN/, () => ({ n: 'சச யோகம்', e: () => 'நீடித்த அதிகாரம், ஒழுக்கமான தலைமை மற்றும் செல்வாக்குக்கான பஞ்ச மகாபுருஷ யோகம்', p: [] })],
  [/^NEECHA_BHANGA_(\w+)$/, (m) => ({ n: 'நீசபங்க ராஜயோகம்', e: (a) => `${a} நீசம் பெற்றிருந்தாலும் அந்தக் குறை நீங்கி ஆரம்பகாலத் தாமதங்கள் பலமாக மாறும்`, p: [m[1]] })],
  [/^GRAHAN_(\w+)_(\w+)$/, (m) => ({ n: 'கிரகண யோகம்', e: (a, b) => `${a} மற்றும் ${b} இணைவதால் அந்த கிரகங்கள் குறிக்கும் விஷயங்களில் உணர்திறனும் தீவிரமும் அதிகரிக்கும்`, p: [m[1], m[2]] })],
  [/^GURU_CHANDAL/, () => ({ n: 'குரு சண்டாள யோகம்', e: () => 'குருவுடன் ராகு இணைவதால் வழக்கத்துக்கு மாறான சிந்தனையும் வழிகாட்டுதல் மற்றும் தீர்ப்பில் சோதனையும் ஏற்படும்', p: [] })],
  [/^KAAL_SARP/, () => ({ n: 'கால சர்ப்ப யோகம்', e: () => 'அனைத்து கிரகங்களும் ராகு-கேது அச்சுக்குள் இருப்பதால் தீவிர மாற்றங்களும் தாமதங்களும் இருக்கலாம்; விழிப்புணர்வுடன் செயல்படவும்', p: [] })],
  [/^LAKSHMI/, () => ({ n: 'லட்சுமி யோகம்', e: () => 'செல்வம், நற்பெயர் மற்றும் வசதிகளுக்கு ஆதரவான சேர்க்கை', p: [] })],
  [/^SARASWATI/, () => ({ n: 'சரஸ்வதி யோகம்', e: () => 'கல்வி, கலை மற்றும் அறிவுத்திறனுக்கு ஆதரவான சேர்க்கை', p: [] })],
  [/^ANGARAK/, () => ({ n: 'அங்காரக யோகம்', e: () => 'செவ்வாயுடன் ராகு இணைவதால் தீவிர ஆற்றலும் கோபக் கட்டுப்பாட்டின் அவசியமும் உண்டாகும்', p: [] })],
  [/^SHRAPIT/, () => ({ n: 'சாப யோகம்', e: () => 'சனியுடன் ராகு இணைவதால் தாமதங்களும் கர்ம பாடங்களும் பொறுமையைக் கோருகின்றன', p: [] })],
  [/^VISH/, () => ({ n: 'விஷ யோகம்', e: () => 'சந்திரனுடன் சனி இணைவதால் மன அழுத்தமும் உணர்வு அடக்கமும் கவனிக்கப்பட வேண்டும்', p: [] })],
  [/^CHANDRA_MANGALA/, () => ({ n: 'சந்திர மங்கள யோகம்', e: () => 'சந்திரனுடன் செவ்வாய் இணைவதால் முயற்சி மூலம் செல்வம் ஈட்டும் திறன் கிடைக்கும்', p: [] })],
];

const taJoin = (arr) => {
  if (arr.length <= 1) return arr.join('');
  return `${arr.slice(0, -1).join(', ')} மற்றும் ${arr[arr.length - 1]}`;
};
const hNom = (n) => `${n}-ஆம் வீடு`;
const TA_MONTHS_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
// "5 மற்றும் 6-ஆம் வீடுகள்" / "6-ஆம் வீடு", with case endings
const hsNom = (arr) => (arr.length === 1 ? `${arr[0]}-ஆம் வீடு` : `${taJoin(arr)}-ஆம் வீடுகள்`);
const hsWith = (arr) => (arr.length === 1 ? `${arr[0]}-ஆம் வீட்டுடன்` : `${taJoin(arr)}-ஆம் வீடுகளுடன்`);
const hsDat = (arr) => (arr.length === 1 ? `${arr[0]}-ஆம் வீட்டிற்கு` : `${taJoin(arr)}-ஆம் வீடுகளுக்கு`);
const listComma = (arr) => arr.join(', ');
const hLoc = (n) => `${n}-ஆம் வீட்டில்`;
const hGen = (n) => `${n}-ஆம் வீட்டின்`;
const tp = (p) => DT.PLANET_NAMES[p];
const titleCase = (s) => s.charAt(0) + s.slice(1).toLowerCase();

const ta = {
  lang: 'ta',
  planet: (p) => DT.PLANET_NAMES[p],
  sign: (i) => DT.SIGN_NAMES[i],
  signCond: (i) => DT.SIGN_LOC[i],
  areaWithLabel: (title, label) => `${title} (${ta.areaLabelText(label)})`,
  nak: (i) => DT.NAK_NAMES[i],
  ord: (n) => `${n}-ஆம்`,
  houseName: (h) => DT.HOUSES[h].name,
  houseShort: (h) => DT.HOUSES[h].short,
  houseSignificance: (h) => DT.HOUSES[h].significance,
  signTrait: (i) => DT.SIGN_TRAITS[i],
  planetKeywords: (p) => DT.PLANETS[p].keywords,
  planetInHouse: (p, h) => DT.PLANET_IN_HOUSE[p][h],
  nakProfile: (i) => DT.NAKSHATRA_PROFILES[i],
  pada: (n) => DT.PADAS[n],
  areaData: (id) => DT.LIFE_AREAS[id],
  strengthText: (k) => ({ 'Very strong': 'மிக வலிமை', Strong: 'வலிமை', Moderate: 'மத்திமம்', Challenged: 'சவாலானது', Weak: 'பலவீனம்' }[k]),
  areaLabelText: (k) => ({ 'Very favourable': 'மிகவும் சாதகம்', Favourable: 'சாதகம்', Mixed: 'கலவையான பலன்', 'Needs care': 'கவனம் தேவை', Challenging: 'சவாலானது' }[k]),
  join: taJoin,
  inline: (s) => s,
  inlineTitle: (s) => s,
  endSentence: (s) => { const t = stripDot(s); return t.endsWith('…') ? t : `${t}.`; },
  monthYear: (iso) => {
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? '' : `${DT.MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
  },
  shorten: (s, n) => {
    const t = String(s || '');
    if (t.length <= n) return t;
    return `${t.slice(0, n).replace(/\s+\S*$/, '').replace(/[.,;:\s]+$/, '')}…`;
  },
  periodLabel: (md, ad) => `${tp(md)}${ad ? `-${tp(ad)}` : ''}`,
  moonNakshatraLabel: (name, pada) => `${name} பாதம் ${pada}`,
  listItem: (text, area) => `${text} (${area})`,
  localizeRange: (str) => String(str || '').replace(/\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\b/g, (m) => DT.MONTHS[TA_MONTHS_EN.indexOf(m)]),

  yoga: (y) => {
    const id = y.id || '';
    const planetName = (code) => tp(titleCase(code)) || code;
    for (const [re, fn] of TA_YOGA) {
      const m = re.exec(id);
      if (m) {
        const r = fn(m);
        const ps = r.p.map(planetName);
        const eff = stripDot(r.e(...ps));
        const shortName = r.n;
        const name = ps.length && !/^VIPAREETA|^RAJA_YK|^NEECHA/.test(id) ? `${shortName} (${ps.join(' + ')})` : (ps.length ? `${shortName} (${ps.join(' + ')})` : shortName);
        return { name, shortName, effect: `${eff}.` };
      }
    }
    return { name: 'சிறப்பு யோகம்', shortName: 'சிறப்பு யோகம்', effect: 'ஜாதகத்தில் உள்ள ஒரு சிறப்புச் சேர்க்கை.' };
  },

  dignity: (kind, sign, retro, combust) => {
    // `sign` is the locative form of the sign name (for example "கடகத்தில்")
    let base;
    if (kind === 'exalted') base = `${sign} உச்சம் பெற்று`;
    else if (kind === 'own') base = `${sign} ஆட்சி பெற்று`;
    else if (kind === 'moolatrikona') base = `${sign} மூலத்திரிகோண வலிமையுடன்`;
    else if (kind === 'debilitated') base = `${sign} நீசம் பெற்று`;
    else if (kind === 'friend') base = `${sign} (நட்பு ராசி)`;
    else if (kind === 'enemy') base = `${sign} (பகை ராசி)`;
    else base = sign;
    if (retro) base += ' (வக்ரம்)';
    if (combust) base += ' (அஸ்தங்கம்)';
    return base;
  },
  lordNote: (kind) => ({
    own: 'அதிபதி தன் சொந்த வீட்டிலேயே இருப்பதால் இந்த விஷயங்கள் வலுப்பெற்று ஒருமுகப்படும்',
    viparita: 'விபரீத அமைப்பு: இங்குள்ள சிரமம் காலப்போக்கில் மீள்திறனாகவும் இறுதியில் லாபமாகவும் மாறும்',
    dusthana: 'அதிபதி போராட்ட ஸ்தானத்தில் இருப்பதால் இந்த விஷயங்களில் தாமதம் அல்லது தியாகம் இருந்தாலும் மீள்திறனும் வளரும்',
    power: 'அதிபதி வலிமையான வீட்டில் இருப்பதால் இந்த விஷயங்கள் ஆதரவு பெற்று நிலைப்படும்',
    growth: 'அதிபதி வளர்ச்சி வீட்டில் இருப்பதால் காலமும் முயற்சியும் கூடக்கூட பலன் மேம்படும்',
    plain: 'அதிபதி இந்த விஷயங்களை அந்த வீட்டுடன் இணைக்கிறார்',
  }[kind]),
  houseIntro: (h, signIdx) => `${hNom(h)} (${DT.HOUSES[h].name}) ${DT.HOUSES[h].short} பற்றியது; இது ${DT.SIGN_TRAITS[signIdx]} ${DT.SIGN_NAMES[signIdx]} ராசியில் அமைந்துள்ளது.`,
  houseLordLine: (lord, cond, lordHouse, note) => `இதன் அதிபதி ${tp(lord)} ${hLoc(lordHouse)} (${DT.HOUSES[lordHouse].short}), ${cond} உள்ளார்; ${note}.`,
  occupantLine: (p, h) => `${tp(p)} இங்கு: ${DT.PLANET_IN_HOUSE[p][h]}`,
  noOccupants: (lord, hasAspects) => `இந்த வீட்டில் எந்த கிரகமும் இல்லாததால், இதன் அதிபதி ${tp(lord)}${hasAspects ? ' மற்றும் இதற்குக் கிடைக்கும் பார்வைகள்' : ''} மூலமே பலன் காணப்படுகிறது.`,
  aspectsLine: (sup, cha) => {
    const parts = [];
    if (sup.length) parts.push(`${taJoin(sup.map(tp))} ${sup.length > 1 ? 'ஆதரவு தருகின்றன' : 'ஆதரவு தருகிறார்'}`);
    if (cha.length) parts.push(`${taJoin(cha.map(tp))} ${cha.length > 1 ? 'அழுத்தம் அல்லது தீவிரத்தைக் கூட்டுகின்றன' : 'அழுத்தம் அல்லது தீவிரத்தைக் கூட்டுகிறார்'}`);
    return `பார்வைகள்: ${parts.join('; மறுபுறம் ')}.`;
  },

  planetLine1: (name, house, cond, phrase) => `${tp(name)} ${hLoc(house)} (${DT.HOUSES[house].short}), ${cond} உள்ளார்: ${phrase}`,
  planetRoute: (kind, name, starLord, slHouse) => {
    if (kind === 'self') return `${tp(name)} தானே தன் நட்சத்திர அதிபதியாக இருப்பதால் பலன்கள் ஒருமுகப்பட்டும் நேரடியாகவும் இருக்கும்.`;
    if (kind === 'same') return `இதன் நட்சத்திர அதிபதி ${tp(starLord)} அதே வீட்டில் இருப்பதால் பலன்கள் விரைவாகவும் கவனம் குவிந்தும் வரும்.`;
    return `இதன் பலன்கள் நட்சத்திர அதிபதி ${tp(starLord)} மூலம் வழங்கப்படுகின்றன; அவர் ${hLoc(slHouse)} (${DT.HOUSES[slHouse].short}) இருப்பதால், அந்த விஷயங்களே இந்தக் கிரகத்தின் வாக்குறுதி நிறைவேறும் வழியாகின்றன.`;
  },
  planetLine2: (nakIdx, deity, gift, route) => `${DT.NAK_NAMES[nakIdx]} நட்சத்திரத்தில் (${deity}) இருப்பதால் ${gift} கிடைக்கிறது. ${route}`,
  planetLine3: ({ pada, d9Sign, vargottama, ruled, shadow }) => {
    const pd = DT.PADAS[pada];
    const lordText = ruled.length ? ` ${hsDat(ruled)} அதிபதியாக இருப்பதால், இந்த அமைப்புடன் ${listComma(ruled.map((r) => DT.HOUSES[r].short))} இணைக்கப்படுகின்றன.` : '';
    const watch = shadow ? ` கவனிக்க வேண்டியது: ${shadow}.` : '';
    return `பாதம் ${pada} (${pd.aim}) இதை ${pd.text} நோக்கி இட்டுச் செல்கிறது; நவாம்சத்தில் ${d9Sign} ராசியில் உள்ளது${vargottama ? ' (வர்கோத்தமம்: ராசியிலும் நவாம்சத்திலும் ஒரே ராசி என்பதால் வலிமை கூடுகிறது)' : ''}.${lordText}${watch}`;
  },

  fLord: (h, lord, cond, lordHouse) => `${hGen(h)} அதிபதி ${tp(lord)} ${hLoc(lordHouse)} (${DT.HOUSES[lordHouse].short}), ${cond} உள்ளார்`,
  fOccupant: (p, h, clause) => `${hLoc(h)} ${tp(p)}: ${clause}`,
  fAspect: (list, h) => `${taJoin(list.map(tp))} ${hGen(h)} மீது பார்வை ${list.length > 1 ? 'செலுத்துகின்றன' : 'செலுத்துகிறார்'}`,
  fKaraka: (k, areaTitle, cond, house) => `${tp(k)} (${areaTitle} காரகன்) ${hLoc(house)}, ${cond} உள்ளார்`,
  fNakStrong: (lord, lead, nakName, starLord, gift) => `${hGen(lead)} அதிபதி ${tp(lord)} ${nakName} நட்சத்திரத்தில் (${tp(starLord)} அதிபதி) இருப்பதால் ${gift} கிடைக்கும்`,
  fNakWeak: (lord, lead, nakName, shadow) => `${hGen(lead)} அதிபதி ${tp(lord)} ${nakName} நட்சத்திரத்தில் இருப்பதால் ${shadow} குறித்து எச்சரிக்கை தேவை`,
  fYoga: (yl, eff) => `${yl.shortName}${eff ? `: ${eff}` : ''}`,

  areaOpen: (title, lead, signName, lord, cond, lordHouse) => `${title} முக்கியமாக ${hNom(lead)} (${signName}) மூலம் காணப்படுகிறது; அதன் அதிபதி ${tp(lord)} ${hLoc(lordHouse)} (${DT.HOUSES[lordHouse].short}), ${cond} உள்ளார்.`,
  supports: (joined) => `உங்களுக்கு ஆதரவாக உள்ளவை: ${joined}`,
  attention: (joined) => `கவனிக்க வேண்டியவை: ${joined}`,
  marriageLine: (kind, love, arr) => {
    const pattern = kind === 'love' ? 'காதல் திருமணத்தை நோக்கிய சாய்வு' : kind === 'arranged' ? 'பெரியோர் நிச்சயித்த திருமணத்தை நோக்கிய சாய்வு' : 'காதலும் பெரியோர் ஏற்பாடும் கலந்த அமைப்பு';
    return `திருமணம் எவ்வாறு அமையலாம் என்பதில், ஜாதகம் ${pattern} காட்டுகிறது (தோராயமாக ${love}% காதல் திருமணம், ${arr}% நிச்சயித்த திருமணப் போக்கு).`;
  },
  marriagePatternShort: (kind) => (kind === 'love' ? 'காதல் திருமணத்தை நோக்கிய சாய்வு' : kind === 'arranged' ? 'பெரியோர் நிச்சயித்த திருமணத்தை நோக்கிய சாய்வு' : 'காதலும் பெரியோர் ஏற்பாடும் கலந்த அமைப்பு'),
  timingLine: (md, ad) => {
    const who = [];
    if (md) who.push(`${tp(md.lord)} மகா தசை (${hsWith(md.houses)} தொடர்பு)`);
    if (ad) who.push(`${tp(ad.lord)} புத்தி (${hsWith(ad.houses)} தொடர்பு)`);
    return `தற்போதைய காலகட்டம் ${who.join(' மற்றும் ')} மூலம் இந்தத் துறையைச் செயல்படுத்துவதால், இதில் நிகழ்வுகள் இப்போது வெளிப்பட அதிக வாய்ப்புள்ளது.`;
  },
  synth: (label) => ({
    'Very favourable': 'ஒட்டுமொத்தமாக, வீடுகள், கிரகங்கள் மற்றும் நட்சத்திரங்கள் இந்தத் துறைக்கு வலுவான அடித்தளம் தருகின்றன.',
    Favourable: 'ஒட்டுமொத்தமாக, இந்தத் துறை சிரமத்தை விட ஆதரவையே அதிகம் பெறுகிறது.',
    Mixed: 'ஒட்டுமொத்தமாக, இந்தத் துறை கலவையான பலன் தரும்: நல்ல வாய்ப்பு உண்டு, ஆனால் முயற்சியும் சரியான நேரமும் தேவை.',
    'Needs care': 'ஒட்டுமொத்தமாக, இந்தத் துறைக்கு கவனமான அணுகுமுறை தேவை; சவால்கள் ஆதரவை விட அதிகம்.',
    Challenging: 'ஒட்டுமொத்தமாக, இது சவாலான துறை; நிலையான, பொறுமையான முயற்சி நிலைமையை மாற்றும்.',
  }[label]),
  guidance: (text) => `நடைமுறை வழிகாட்டல்: ${text}`,

  ascLord: (lord, house, nakIdx, starLord, slHouse) => `உங்கள் லக்னாதிபதி ${tp(lord)} ${hLoc(house)} (${DT.HOUSES[house].short}), ${DT.NAK_NAMES[nakIdx]} நட்சத்திரத்தில் (அதிபதி ${tp(starLord)}) உள்ளார். எனவே உங்கள் சுய அடையாளம் ${DT.HOUSES[house].short} மூலம் வெளிப்படுகிறது; அதன் பலன்கள் ${hGen(slHouse)} (${DT.HOUSES[slHouse].short}) வழியாக வருகின்றன.`,
  conjunction: (a, b, house, tone) => {
    const t = { friend: 'ஒத்துழைக்கும் கலவை', enemy: 'நனவான சமநிலை தேவைப்படும் உரசல்', plain: 'இரண்டையும் தீவிரப்படுத்தும் கலவை' }[tone];
    return `${tp(a)} மற்றும் ${tp(b)} ${hLoc(house)} (${DT.HOUSES[house].short}) சேர்ந்துள்ளன; ${DT.PLANETS[a].keywords} மற்றும் ${DT.PLANETS[b].keywords} இணைகின்றன: ${t}.`;
  },
  sharedStar: (list, sl, slh) => `${taJoin(list.map(tp))} ஆகியவை ${tp(sl)} அதிபதியான நட்சத்திரங்களில் உள்ளன; ${tp(sl)} ${hLoc(slh)} இருக்கிறார். எனவே ${hNom(slh)} (${DT.HOUSES[slh].short}) பல கிரகப் பலன்கள் ஒன்றுகூடும் மையமாகிறது.`,
  focalHouse: (n, h) => `${n} கிரகங்கள் தங்கள் பலன்களை ${hGen(h)} (${DT.HOUSES[h].short}) வழியாக வழங்குகின்றன; இதுவே உங்கள் வாழ்க்கை நிகழ்வுகளின் முக்கிய மேடை.`,
  vargottama: (list) => `${taJoin(list.map(tp))} வர்கோத்தமம் (ராசியிலும் நவாம்சத்திலும் ஒரே ராசி) பெற்றுள்ளதால் அவற்றின் வாக்குறுதிகள் வலுப்பெறுகின்றன.`,
  yogaInteraction: (yl) => `${yl.name}: ${stripDot(yl.effect)}.`,

  headline: (lagnaIdx, moonIdx, nakIdx, pada) => `${DT.SIGN_NAMES[lagnaIdx]} லக்னம், ${DT.SIGN_NAMES[moonIdx]} ராசியில் சந்திரன், ${DT.NAK_NAMES[nakIdx]} நட்சத்திரம் (பாதம் ${pada})`,
  p1: (d) => `உங்களுக்கு ${DT.SIGN_TRAITS[d.lagnaIdx]} ${DT.SIGN_NAMES[d.lagnaIdx]} லக்னம்; அதன் அதிபதி ${tp(d.lagnaLord)} ${hLoc(d.llHouse)} (${DT.HOUSES[d.llHouse].short}) உள்ளதால், உங்கள் வாழ்க்கைத் திசை பெரும்பாலும் அந்த விஷயங்கள் வழியாக அமைகிறது. ${DT.SIGN_TRAITS[d.moonIdx]} ${DT.SIGN_NAMES[d.moonIdx]} ராசியில், ${DT.NAK_NAMES[d.nakIdx]} நட்சத்திரம் பாதம் ${d.pada}-இல் உள்ள சந்திரன், ${d.moonGift} நிறைந்த உணர்வுக் குணத்தையும், ${d.moonShadow} நோக்கிய போக்கையும் தருகிறது. ${DT.SIGN_NAMES[d.sunIdx]} ராசியில் ${hLoc(d.sunHouse)} உள்ள சூரியன் உங்கள் அடிப்படை நோக்கத்தை ${DT.HOUSES[d.sunHouse].short} நோக்கித் திருப்புகிறது.`,
  p2: (d) => {
    let p = `பன்னிரண்டு வீடுகளையும் சேர்த்து எடைபோடும்போது, உங்கள் ஜாதகத்தில் அதிக ஆதரவு உள்ள துறைகள்: ${listComma(d.topTxt)}`;
    p += d.topFactor.length ? `. இவற்றை உயர்த்துபவை: ${d.topFactor.join('; ')}.` : '.';
    p += ` அதிக நனவான முயற்சி தேவைப்படும் துறைகள்: ${listComma(d.lowTxt)}`;
    p += d.lowFactor.length ? `. இவற்றைப் பின்னிழுப்பவை: ${d.lowFactor.join('; ')}.` : '.';
    return p;
  },
  p3: (d) => {
    let p = '';
    if (d.good.length) p += `${listComma(d.good)} போன்ற ஆதரவான அமைப்புகள் அவை தொடும் துறைகளை உயர்த்துகின்றன. `;
    if (d.bad.length) p += `${taJoin(d.bad)} முக்கியமான சவாலான அமைப்பு${d.bad.length > 1 ? 'கள்' : ''}; விழிப்புணர்வுடன் கையாண்டால், முக்கியமாக ${listComma(d.badHouses)} விஷயங்களில் மட்டும் கவனம் தேவை. `;
    return p.trim();
  },
  p4: (d) => `நீங்கள் தற்போது ${tp(d.mdLord)}${d.adLord ? `-${tp(d.adLord)}` : ''} காலகட்டத்தில் உள்ளீர்கள் (${tp(d.mdLord)} மகா தசை ${d.endLabel} வரை). ${tp(d.mdLord)} ${hsWith(d.houses)} தொடர்புடையவர் என்பதால், இந்தக் கட்டத்தில் ${listComma(d.themes)} ஆகிய விஷயங்கள் அதிகமாக வெளிப்படும்.`,
  oppNext: (lord, startLabel, themes) => `${startLabel} முதல் ${tp(lord)} மகா தசை தொடங்குகிறது; அது ${listComma(themes)} ஆகியவற்றை முன்னிலைப்படுத்தும்.`,
  oppYoga: (shortName, active, dashaLabel, range) => `${shortName} ${active ? 'இப்போது செயலில் உள்ளது' : 'சிறப்பாகச் செயல்படும் காலம்'}: ${ta.localizeRange(range)}.`,
  oppArea: (title, advice) => `${title} நன்கு ஆதரிக்கப்படுகிறது: ${advice}`,
  p5: (d) => {
    let p = 'அனைத்தையும் இணைத்துப் பார்த்தால்: ';
    p += d.focalText ? `${d.focalText} ` : '';
    p += `${d.topTitle} துறையை உங்கள் அடித்தளமாகக் கொள்ளுங்கள்`;
    p += `, ${d.lowTitle} துறைக்கு நனவான கவனம் கொடுங்கள். `;
    if (d.marriageKind) p += `திருமணம் எவ்வாறு அமையலாம் என்பதில், ஜாதகம் ${ta.marriagePatternShort(d.marriageKind)} காட்டுகிறது. `;
    p += 'இந்த விளக்கங்கள் முழு ஜாதகத்திலிருந்து பெறப்பட்ட போக்குகளே; அவை எப்படி நிகழும் என்பதை உங்கள் தேர்வுகளும் முயற்சியும் சூழ்நிலைகளும் தீர்மானிக்கும்.';
    return p;
  },
  disclaimer: 'இந்த விளக்கம் உங்கள் ஜாதகத்தில் உள்ள வீடுகள், கிரகங்கள், நட்சத்திரங்கள், பாதங்கள், யோகங்கள் மற்றும் நடப்பு தசை ஆகியவற்றுக்குப் பாரம்பரிய வேத (பராசர) விதிகளைப் பயன்படுத்தி உருவாக்கப்பட்டது. இது போக்குகளைக் குறிக்கிறதே தவிர உறுதிப்பாடுகளை அல்ல; ஜோதிடப் பள்ளிகளுக்கிடையே வேறுபாடுகள் உண்டு, எந்த விளக்கமும் 100% துல்லியமானது அல்ல.',
};

function getPack(lang) {
  return lang === 'ta' ? ta : en;
}

module.exports = { getPack, en, ta };
