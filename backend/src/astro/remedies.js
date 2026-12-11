/**
 * astro/remedies.js: traditional supportive practices (upaya) for weak or afflicted planets, plus the
 * running dasha lord. Rule-based and deterministic; English or Tamil.
 *
 * Safety: remedies are presented as optional, low-cost, traditional practices (mantra, worship, charity,
 * conduct). Never fear-based, no guarantees, no medical/legal/financial claims. Gemstones are mentioned
 * only for the six classical planets, with a strong caution, and never for Saturn or the nodes.
 */
const C = require('../constants/astro');
const { planetStrength, currentPeriods } = require('./horoscopeReading');
const { nowJD } = require('./time');
const { ordinal } = require('./text');
const DT = require('./horoscopeDataTa');

const METHOD_VERSION = 'remedies-1.0';
const NATURAL_BENEFICS = ['Jupiter', 'Venus', 'Mercury', 'Moon'];
const ORDER = ['Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn', 'Rahu', 'Ketu'];
const WEEKDAY_INDEX = { Sun: 0, Moon: 1, Mars: 2, Mercury: 3, Jupiter: 4, Venus: 5, Saturn: 6, Rahu: 6, Ketu: 2 };
const EN_WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const DATA = {
  en: {
    Sun: { deity: 'Lord Surya (also Lord Shiva)', mantra: 'Om Suryaya Namah', colour: 'red, orange or gold', gem: 'Ruby', temple: 'Suryanar Koyil near Kumbakonam',
      charity: 'wheat, jaggery or a copper item to someone in need', lifestyle: 'Wake early, spend a few minutes in morning sunlight or do Surya Namaskar, offer water to the rising Sun, and show respect to your father and elders.' },
    Moon: { deity: 'Goddess Parvati / Lord Shiva (Chandra)', mantra: 'Om Chandraya Namah', colour: 'white or cream', gem: 'Pearl', temple: 'Thingalur (Kailasanathar temple) near Thiruvaiyaru',
      charity: 'rice, milk or white cloth', lifestyle: 'Keep a regular sleep routine, practise a few minutes of quiet meditation, spend time with your mother or a motherly figure, and stay well hydrated.' },
    Mars: { deity: 'Lord Murugan / Lord Hanuman', mantra: 'Om Angarakaya Namah', colour: 'red', gem: 'Red coral', temple: 'Vaitheeswaran Koil',
      charity: 'red lentils (thuvaram paruppu) or jaggery', lifestyle: 'Exercise regularly to channel energy, pause before reacting in anger, and avoid unnecessary arguments and risky shortcuts.' },
    Mercury: { deity: 'Lord Vishnu (Perumal)', mantra: 'Om Budhaya Namah', colour: 'green', gem: 'Emerald', temple: 'Thiruvenkadu',
      charity: 'green gram (pachai payaru) or green vegetables', lifestyle: 'Read or write daily, speak truthfully and clearly, keep your work organised, and help students with books or knowledge.' },
    Jupiter: { deity: 'Lord Dakshinamurthy / Guru', mantra: 'Om Gurave Namah', colour: 'yellow', gem: 'Yellow sapphire', temple: 'Alangudi',
      charity: 'chana dal (kadalai paruppu), turmeric or books for students', lifestyle: 'Respect teachers and elders, keep learning or teaching, live simply and be generous without expecting returns.' },
    Venus: { deity: 'Goddess Mahalakshmi', mantra: 'Om Shukraya Namah', colour: 'white or soft pastel shades', gem: 'Diamond or white sapphire', temple: 'Kanjanur',
      charity: 'rice, sugar, white flowers or clothes for women in need', lifestyle: 'Respect women and your partner, keep your surroundings clean and pleasant, and balance comforts with moderation.' },
    Saturn: { deity: 'Lord Sani Bhagavan / Lord Hanuman / Lord Ayyappa', mantra: 'Om Shanaischaraya Namah', colour: 'black or dark blue', gem: null, temple: 'Thirunallar',
      charity: 'sesame oil, black sesame, blankets, or help for elderly people and workers', lifestyle: 'Be punctual and disciplined, serve the elderly or those who work for you, and practise patience; steady effort is the best remedy for Saturn.' },
    Rahu: { deity: 'Goddess Durga / Naga devata', mantra: 'Om Rahave Namah', colour: 'dark blue or smoky grey', gem: null, temple: 'Thirunageswaram',
      charity: 'black gram (ulundhu), blankets or food for the needy', lifestyle: 'Avoid shortcuts, intoxicants and endless screen time; keep your goals honest and your daily routine steady.' },
    Ketu: { deity: 'Lord Ganesha (Vinayagar)', mantra: 'Om Ketave Namah', colour: 'brown or grey', gem: null, temple: 'Keezhperumpallam',
      charity: 'feeding stray dogs, blankets, or supporting a spiritual or educational cause', lifestyle: 'Set aside quiet time for meditation or prayer, simplify your surroundings, and stay connected with people rather than withdrawing.' },
  },
  ta: {
    Sun: { deity: 'சூரிய பகவான் (சிவ சூரியன்)', mantra: 'ஓம் சூர்யாய நமஹ', colour: 'சிவப்பு, ஆரஞ்சு அல்லது தங்க நிறம்', gem: 'மாணிக்கம்', temple: 'சூரியனார் கோயில் (கும்பகோணம் அருகில்)',
      charity: 'கோதுமை, வெல்லம் அல்லது செப்புப் பொருளை தேவைப்படுபவருக்கு', lifestyle: 'அதிகாலையில் எழுந்து, காலை வெயிலில் சில நிமிடம் செலவிடுங்கள் அல்லது சூரிய நமஸ்காரம் செய்யுங்கள்; உதய சூரியனுக்கு நீர் அர்ப்பணியுங்கள்; தந்தையையும் பெரியோர்களையும் மதியுங்கள்.' },
    Moon: { deity: 'அம்பிகை / சிவபெருமான் (சந்திர பகவான்)', mantra: 'ஓம் சந்திராய நமஹ', colour: 'வெள்ளை அல்லது கிரீம் நிறம்', gem: 'முத்து', temple: 'திங்களூர் கைலாசநாதர் கோயில் (திருவையாறு அருகில்)',
      charity: 'அரிசி, பால் அல்லது வெள்ளை ஆடை', lifestyle: 'ஒழுங்கான தூக்க வழக்கம் வைத்துக்கொள்ளுங்கள்; சில நிமிடம் அமைதியான தியானம் செய்யுங்கள்; தாயாருடன் அல்லது தாய் போன்றவர்களுடன் நேரம் செலவிடுங்கள்; போதிய நீர் அருந்துங்கள்.' },
    Mars: { deity: 'முருகப்பெருமான் / ஹனுமான்', mantra: 'ஓம் அங்காரகாய நமஹ', colour: 'சிவப்பு', gem: 'பவளம்', temple: 'வைத்தீஸ்வரன் கோயில்',
      charity: 'துவரம் பருப்பு அல்லது வெல்லம்', lifestyle: 'ஆற்றலைச் சரியாகச் செலுத்த தொடர்ந்து உடற்பயிற்சி செய்யுங்கள்; கோபப்படும் முன் சற்று நிதானியுங்கள்; தேவையற்ற வாக்குவாதங்களையும் ஆபத்தான குறுக்குவழிகளையும் தவிர்க்கவும்.' },
    Mercury: { deity: 'பெருமாள் (விஷ்ணு)', mantra: 'ஓம் புதாய நமஹ', colour: 'பச்சை', gem: 'மரகதம்', temple: 'திருவெண்காடு',
      charity: 'பாசிப்பயறு அல்லது பச்சைக் காய்கறிகள்', lifestyle: 'தினமும் படியுங்கள் அல்லது எழுதுங்கள்; உண்மையாகவும் தெளிவாகவும் பேசுங்கள்; பணிகளை ஒழுங்காக வைத்துக்கொள்ளுங்கள்; மாணவர்களுக்குப் புத்தகங்கள் அல்லது அறிவு மூலம் உதவுங்கள்.' },
    Jupiter: { deity: 'தட்சிணாமூர்த்தி / குரு பகவான்', mantra: 'ஓம் குரவே நமஹ', colour: 'மஞ்சள்', gem: 'புஷ்பராகம்', temple: 'ஆலங்குடி',
      charity: 'கடலைப் பருப்பு, மஞ்சள் அல்லது மாணவர்களுக்குப் புத்தகங்கள்', lifestyle: 'ஆசிரியர்களையும் பெரியோர்களையும் மதியுங்கள்; கற்றுக்கொள்ளவும் கற்பிக்கவும் தொடருங்கள்; எளிமையாக வாழுங்கள்; பலனை எதிர்பாராமல் தாராளமாக இருங்கள்.' },
    Venus: { deity: 'மகாலட்சுமி', mantra: 'ஓம் சுக்ராய நமஹ', colour: 'வெள்ளை அல்லது மென்மையான வண்ணங்கள்', gem: 'வைரம் அல்லது வெள்ளைக் கல்', temple: 'கஞ்சனூர்',
      charity: 'அரிசி, சர்க்கரை, வெள்ளை மலர்கள் அல்லது தேவைப்படும் பெண்களுக்கு ஆடை', lifestyle: 'பெண்களையும் உங்கள் துணையையும் மதியுங்கள்; சுற்றுப்புறத்தைத் தூய்மையாகவும் இனிமையாகவும் வைத்திருங்கள்; வசதிகளில் மிதமாக இருங்கள்.' },
    Saturn: { deity: 'சனீஸ்வரர் / ஹனுமான் / ஐயப்பன்', mantra: 'ஓம் சனைச்சராய நமஹ', colour: 'கருப்பு அல்லது அடர் நீலம்', gem: null, temple: 'திருநள்ளாறு',
      charity: 'நல்லெண்ணெய், கருப்பு எள், போர்வை அல்லது முதியவர்கள் மற்றும் உழைப்பாளிகளுக்கு உதவி', lifestyle: 'நேரம் தவறாமல், ஒழுக்கத்துடன் இருங்கள்; முதியவர்களுக்கும் உங்களிடம் பணிபுரிபவர்களுக்கும் சேவை செய்யுங்கள்; பொறுமையாக இருங்கள்; சனிக்கு நிலையான முயற்சியே சிறந்த பரிகாரம்.' },
    Rahu: { deity: 'துர்க்கை / நாக தேவதை', mantra: 'ஓம் ராகவே நமஹ', colour: 'அடர் நீலம் அல்லது புகை சாம்பல்', gem: null, temple: 'திருநாகேஸ்வரம்',
      charity: 'உளுந்து, போர்வை அல்லது தேவைப்படுபவர்களுக்கு உணவு', lifestyle: 'குறுக்குவழிகள், போதைப் பொருட்கள் மற்றும் முடிவில்லாத திரை நேரத்தைத் தவிர்க்கவும்; இலக்குகளை நேர்மையாகவும் அன்றாட வழக்கத்தை நிலையாகவும் வைத்திருங்கள்.' },
    Ketu: { deity: 'விநாயகர்', mantra: 'ஓம் கேதவே நமஹ', colour: 'பழுப்பு அல்லது சாம்பல்', gem: null, temple: 'கீழப்பெரும்பள்ளம்',
      charity: 'தெருநாய்களுக்கு உணவு, போர்வை அல்லது ஆன்மிக அல்லது கல்விப் பணிக்கு ஆதரவு', lifestyle: 'தியானம் அல்லது பிரார்த்தனைக்கு அமைதியான நேரம் ஒதுக்குங்கள்; சுற்றுப்புறத்தை எளிமையாக்குங்கள்; விலகிக்கொள்ளாமல் மனிதர்களுடன் தொடர்பில் இருங்கள்.' },
  },
};

const TEXT = {
  en: {
    reason: {
      debilitated: (p, sign) => `${p} is debilitated in ${sign}`,
      combust: (p) => `${p} is combust (very close to the Sun), which can dim its results`,
      enemy: (p) => `${p} is in an enemy sign`,
      dusthana: (p, h) => `${p} sits in the ${ordinal(h)} house, a house of struggle`,
      lowStrength: (p) => `${p}'s overall strength in your chart is on the lower side`,
      weak: (p) => `${p} is weakly placed overall`,
      mahadasha: (p) => `${p} is the lord of your running Mahadasha, so its themes are active now`,
      antardasha: (p) => `${p} rules your running Antardasha (sub-period)`,
      manglik: () => 'Mars forms the Manglik (Kuja) pattern in your chart',
      node: (p, h) => `${p} sits in the ${ordinal(h)} house, a sensitive house for the nodes`,
    },
    priority: { high: 'Priority', medium: 'Helpful', supportive: 'Supportive (running period)' },
    planetName: (p) => p,
    signName: (i) => C.SIGNS[i],
    day: (p) => EN_WEEKDAYS[WEEKDAY_INDEX[p]],
    fasting: (day) => `Optional: keep a simple, light meal on ${day}s, only if your health allows.`,
    japa: 'Chant the mantra 108 times (or 11 times if short on time), ideally on the day above, with a calm mind.',
    temple: (t) => `Navagraha temple: ${t} (visit if convenient)`,
    gem: (g) => `Traditionally associated stone: ${g}. Optional, and best avoided without advice from a qualified astrologer.`,
    summary: 'These are traditional, optional practices that many people find grounding. They are not a substitute for practical effort or for medical, legal or financial advice. Pick one or two you are comfortable with and keep them simple and consistent.',
    general: [
      'Simple daily habits help every planet: regular sleep, a few minutes of prayer or quiet, honest work and kindness to elders.',
      'Charity works best when it is modest, regular and done without show; helping someone in real need matters more than the item given.',
      'Offering a lamp, visiting a temple or chanting a mantra is a personal practice; choose what feels meaningful for you.',
    ],
    cautions: [
      'Do not spend heavily on rituals, gemstones or "special pujas" out of fear; no remedy can guarantee an outcome.',
      'Never wear a gemstone without a trial period and advice from a qualified astrologer; a wrong stone can affect some people badly.',
      'For health, legal or money matters, consult a qualified professional first; remedies only complement practical steps.',
    ],
    disclaimer: 'Remedies are traditional practices offered for reflection and comfort; they do not guarantee any result, and astrological schools differ on them.',
  },
  ta: {
    reason: {
      debilitated: (p, sign) => `${p} ${sign} நீசம் பெற்றுள்ளார்`,
      combust: (p) => `${p} அஸ்தங்கம் (சூரியனுக்கு மிக அருகில்) அடைந்துள்ளதால் அவரது பலன்கள் மங்கலாம்`,
      enemy: (p) => `${p} பகை ராசியில் உள்ளார்`,
      dusthana: (p, h) => `${p} ${h}-ஆம் வீட்டில், அதாவது சவாலான ஸ்தானத்தில் உள்ளார்`,
      lowStrength: (p) => `உங்கள் ஜாதகத்தில் ${p} கிரகத்தின் ஒட்டுமொத்த வலிமை சற்றுக் குறைவாக உள்ளது`,
      weak: (p) => `${p} ஒட்டுமொத்தமாக பலவீனமாக அமைந்துள்ளார்`,
      mahadasha: (p) => `${p} உங்கள் நடப்பு மகா தசையின் அதிபதி; எனவே அவருக்குரிய விஷயங்கள் இப்போது செயலில் உள்ளன`,
      antardasha: (p) => `${p} உங்கள் நடப்பு புத்திக்கு (உப காலம்) அதிபதி`,
      manglik: () => 'உங்கள் ஜாதகத்தில் செவ்வாய் தோஷ அமைப்பை உருவாக்குகிறார்',
      node: (p, h) => `${p} ${h}-ஆம் வீட்டில், அதாவது நிழல் கிரகங்களுக்கு உணர்திறன் மிக்க ஸ்தானத்தில் உள்ளார்`,
    },
    priority: { high: 'முன்னுரிமை', medium: 'உதவியாக இருக்கும்', supportive: 'ஆதரவு (நடப்பு காலகட்டம்)' },
    planetName: (p) => DT.PLANET_NAMES[p],
    signName: (i) => DT.SIGN_LOC[i],
    day: (p) => DT.WEEKDAYS[WEEKDAY_INDEX[p]],
    fasting: (day) => `விருப்பப்பட்டால்: உடல்நிலை அனுமதித்தால் ${day} அன்று எளிய, இலகுவான உணவு மட்டும் உண்ணலாம்.`,
    japa: 'மந்திரத்தை 108 முறை (நேரம் குறைவாக இருந்தால் 11 முறை), முடிந்தவரை மேலே குறிப்பிட்ட நாளில், அமைதியான மனதுடன் ஜபிக்கலாம்.',
    temple: (t) => `நவகிரக ஸ்தலம்: ${t} (வசதியிருந்தால் சென்று வழிபடலாம்)`,
    gem: (g) => `பாரம்பரியமாகத் தொடர்புடைய கல்: ${g}. இது விருப்பத்துக்குரியது; தகுதியான ஜோதிடரின் ஆலோசனை இல்லாமல் அணிவதைத் தவிர்ப்பது நல்லது.`,
    summary: 'இவை பலரும் மன அமைதிக்காகப் பின்பற்றும் பாரம்பரிய, விருப்பத்துக்குரிய நடைமுறைகள். நடைமுறை முயற்சிக்கோ மருத்துவ, சட்ட அல்லது நிதி ஆலோசனைக்கோ இவை மாற்றல்ல. உங்களுக்கு வசதியான ஒன்றிரண்டை எளிமையாகவும் தொடர்ச்சியாகவும் கடைப்பிடியுங்கள்.',
    general: [
      'எளிய தினசரிப் பழக்கங்கள் அனைத்துக் கிரகங்களுக்கும் உதவும்: ஒழுங்கான தூக்கம், சில நிமிடம் பிரார்த்தனை அல்லது அமைதி, நேர்மையான உழைப்பு மற்றும் பெரியோர்களிடம் கருணை.',
      'தானம் மிதமாகவும் தொடர்ச்சியாகவும் ஆடம்பரமின்றியும் செய்யும்போது சிறந்தது; கொடுக்கும் பொருளை விட உண்மையான தேவையிலுள்ளவருக்கு உதவுவதே முக்கியம்.',
      'தீபம் ஏற்றுதல், கோயிலுக்குச் செல்லுதல் அல்லது மந்திர ஜபம் ஆகியவை தனிப்பட்ட பழக்கங்கள்; உங்களுக்கு அர்த்தமுள்ளதாகத் தோன்றுவதைத் தேர்ந்தெடுங்கள்.',
    ],
    cautions: [
      'பயத்தின் காரணமாக சடங்குகள், ரத்தினங்கள் அல்லது "சிறப்பு பூஜைகளுக்கு" அதிகம் செலவிடாதீர்கள்; எந்தப் பரிகாரமும் விளைவை உறுதி செய்ய முடியாது.',
      'சோதனைக் காலமும் தகுதியான ஜோதிடரின் ஆலோசனையும் இல்லாமல் எந்த ரத்தினத்தையும் அணியாதீர்கள்; தவறான கல் சிலருக்குப் பாதிப்பை ஏற்படுத்தலாம்.',
      'உடல்நலம், சட்டம் அல்லது பணம் தொடர்பான விஷயங்களில் முதலில் தகுதியான நிபுணரை அணுகுங்கள்; பரிகாரங்கள் நடைமுறை நடவடிக்கைகளுக்குத் துணையாக மட்டுமே.',
    ],
    disclaimer: 'பரிகாரங்கள் சிந்தனைக்கும் ஆறுதலுக்கும் வழங்கப்படும் பாரம்பரிய நடைமுறைகள்; அவை எந்த விளைவையும் உறுதி செய்யாது; ஜோதிடப் பள்ளிகளுக்கிடையே இவற்றில் கருத்து வேறுபாடுகள் உண்டு.',
  },
};

/** Scores how much a planet may benefit from a supportive practice, with the reasons behind it. */
function assess(chart, shadbala, planet) {
  const pl = chart.planets[planet];
  const reasons = [];
  let score = 0;
  if (pl.dignity === 'debilitated') { score += 3; reasons.push({ code: 'debilitated', sign: pl.sign }); }
  if (pl.combust && !['Sun', 'Moon', 'Rahu', 'Ketu'].includes(planet)) { score += 2; reasons.push({ code: 'combust' }); }
  if (/enemy/i.test(pl.relation || '') && pl.dignity !== 'debilitated') { score += 1; reasons.push({ code: 'enemy' }); }
  if (NATURAL_BENEFICS.includes(planet) && C.DUSTHANA.includes(pl.house)) { score += 1.5; reasons.push({ code: 'dusthana', house: pl.house }); }
  if (['Rahu', 'Ketu'].includes(planet) && [1, 5, 7, 8].includes(pl.house)) { score += 1.5; reasons.push({ code: 'node', house: pl.house }); }
  const ratio = shadbala?.planets?.[planet]?.ratio;
  if (Number.isFinite(ratio) && ratio < 0.9) { score += 1.5; reasons.push({ code: 'lowStrength' }); }
  const strength = planetStrength(chart, shadbala, planet);
  if (strength <= -0.5 && !reasons.some((r) => ['debilitated', 'lowStrength'].includes(r.code))) { score += 1; reasons.push({ code: 'weak' }); }
  return { score, reasons };
}

function buildRemedies({ chart, shadbala, yogas = [], dashaTimeline, asOfJD = null, lang = 'en' }) {
  const L = lang === 'ta' ? 'ta' : 'en';
  const X = TEXT[L];
  const jd = asOfJD ?? nowJD();
  const periods = currentPeriods(dashaTimeline, jd);
  const manglik = yogas.some((y) => /MANGLIK/.test(y.id || ''));

  const candidates = ORDER.map((planet) => {
    const a = assess(chart, shadbala, planet);
    const reasons = [...a.reasons];
    let score = a.score;
    let dasha = false;
    if (periods?.md.lord === planet) { reasons.unshift({ code: 'mahadasha' }); dasha = true; }
    else if (periods?.ad?.lord === planet) { reasons.push({ code: 'antardasha' }); dasha = true; }
    if (planet === 'Mars' && manglik) { score += 1.5; reasons.push({ code: 'manglik' }); }
    return { planet, score, reasons, dasha };
  });

  const eligible = candidates
    .filter((c) => c.score >= 1.5 || (c.dasha && periods?.md.lord === c.planet))
    .sort((a, b) => b.score - a.score || (b.dasha ? 1 : 0) - (a.dasha ? 1 : 0));
  let picked = eligible.slice(0, 5);
  // The running Mahadasha lord is always included, even when other planets score higher.
  const mdCandidate = eligible.find((c) => periods?.md.lord === c.planet);
  if (mdCandidate && !picked.includes(mdCandidate)) picked = [...eligible.slice(0, 4), mdCandidate];

  const items = picked.map((c) => {
    const d = DATA[L][c.planet];
    const day = X.day(c.planet);
    const priority = c.score >= 3 ? 'high' : c.score >= 1.5 ? 'medium' : 'supportive';
    const pName = X.planetName(c.planet);
    return {
      planet: c.planet,
      planetLabel: pName,
      priority,
      priorityText: X.priority[priority],
      reasons: c.reasons.map((r) => {
        if (r.code === 'debilitated') return X.reason.debilitated(pName, X.signName(r.sign));
        if (r.code === 'dusthana' || r.code === 'node') return X.reason[r.code](pName, r.house);
        if (r.code === 'manglik') return X.reason.manglik();
        return X.reason[r.code](pName);
      }),
      deity: d.deity,
      day,
      mantra: d.mantra,
      japa: X.japa,
      fasting: X.fasting(day),
      charity: d.charity,
      lifestyle: d.lifestyle,
      colour: d.colour,
      temple: X.temple(d.temple),
      gemstone: d.gem ? X.gem(d.gem) : null,
    };
  });

  return {
    methodVersion: METHOD_VERSION,
    lang: L,
    summary: X.summary,
    items,
    general: X.general,
    cautions: X.cautions,
    disclaimer: X.disclaimer,
  };
}

module.exports = { buildRemedies, METHOD_VERSION, REMEDY_DATA: DATA };
