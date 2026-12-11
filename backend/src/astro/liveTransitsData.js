/**
 * astro/liveTransitsData.js — Bilingual (English & Tamil) classical Vedic Gochara,
 * Lagna-house activation, natal conjunction, aspect, Nakshatra & life-domain tables
 * for Jupiter (Guru), Saturn (Shani), Rahu, and Ketu.
 */
const C = require('../constants/astro');
const DT = require('./horoscopeDataTa');
const { ordinal } = require('./text');

const DOMAIN_ORDER = [
  'career',
  'finance',
  'marriage',
  'relationships',
  'health',
  'family',
  'personalLife',
];

const PLANET_TITLES = {
  en: {
    Jupiter: 'Jupiter (Guru)',
    Saturn: 'Saturn (Shani)',
    Rahu: 'Rahu (North Node)',
    Ketu: 'Ketu (South Node)',
  },
  ta: {
    Jupiter: 'குரு பகவான் (Guru)',
    Saturn: 'சனி பகவான் (Shani)',
    Rahu: 'ராகு பகவான் (Rahu)',
    Ketu: 'கேது பகவான் (Ketu)',
  },
};

const DOMAIN_META = {
  en: {
    career: { label: 'Career & Work', houses: [10, 6, 11, 1] },
    finance: { label: 'Finance & Wealth', houses: [2, 11, 5, 9] },
    marriage: { label: 'Marriage & Partnership', houses: [7, 2, 12, 5] },
    relationships: { label: 'Relationships & Social Bonds', houses: [3, 7, 11, 5] },
    health: { label: 'Health & Vitality', houses: [1, 6, 8, 12] },
    family: { label: 'Family & Domestic Life', houses: [4, 2, 5, 9] },
    personalLife: { label: 'Personal Growth & Mindset', houses: [1, 5, 9, 12] },
  },
  ta: {
    career: { label: 'தொழில் மற்றும் பணி', houses: [10, 6, 11, 1] },
    finance: { label: 'நிதி மற்றும் செல்வம்', houses: [2, 11, 5, 9] },
    marriage: { label: 'திருமணம் மற்றும் வாழ்க்கைத் துணை', houses: [7, 2, 12, 5] },
    relationships: { label: 'உறவுகள் மற்றும் நட்பு', houses: [3, 7, 11, 5] },
    health: { label: 'ஆரோக்கியம் மற்றும் உடல்நலம்', houses: [1, 6, 8, 12] },
    family: { label: 'குடும்பம் மற்றும் இல்லறம்', houses: [4, 2, 5, 9] },
    personalLife: { label: 'தனிப்பட்ட வாழ்க்கை & மனநிலை', houses: [1, 5, 9, 12] },
  },
};

const TARA_NAMES = {
  en: ['', 'Janma', 'Sampat', 'Vipat', 'Kshema', 'Pratyak', 'Sadhana', 'Naidhana', 'Mitra', 'Parama Mitra'],
  ta: ['', 'ஜன்ம தாரை', 'சம்பத் தாரை', 'விபத் தாரை', 'க்ஷேம தாரை', 'பிரத்யக் தாரை', 'சாதக தாரை', 'நைதன தாரை', 'மித்ர தாரை', 'பரம மித்ர தாரை'],
};

const TARA_EFFECT = {
  en: {
    1: 'sensitive activation on your birth star; pace changes deliberately',
    2: 'resourceful Sampat Tara supporting income and value growth',
    3: 'Vipat Tara demanding patience and double-checking key commitments',
    4: 'protective Kshema Tara bringing comfort, stability, and healing',
    5: 'Pratyak Tara highlighting friction or slowdowns that require flexibility',
    6: 'productive Sadhana Tara rewarding sustained effort and skill',
    7: 'intense Naidhana Tara calling for prudence in health, travel, and high-stakes choices',
    8: 'supportive Mitra Tara opening helpful alliances and counsel',
    9: 'highly favourable Parama Mitra Tara assisting timely breakthroughs',
  },
  ta: {
    1: 'ஜன்ம நட்சத்திரத்தில் நேரடி தாக்கம்; மாற்றங்களை நிதானத்துடன் அணுகவும்',
    2: 'சம்பத் தாரை — வருமானம் மற்றும் பொருளாதார வளர்ச்சிக்குத் துணைபுரியும்',
    3: 'விபத் தாரை — முக்கிய முடிவுகளில் பொறுமையும் இருமுறை சரிபார்ப்பும் தேவை',
    4: 'க்ஷேம தாரை — மன அமைதி, பாதுகாப்பு மற்றும் சுகம் தரும் நிலை',
    5: 'பிரத்யக் தாரை — சிறு தடைகளை வளைந்துகொடுத்துக் கடக்க வேண்டிய காலம்',
    6: 'சாதக தாரை — தொடர் முயற்சிக்கும் உழைப்புக்கும் வெற்றியைத் தரும்',
    7: 'நைதன தாரை — ஆரோக்கியம், பயணம் மற்றும் பெரிய முடிவுகளில் எச்சரிக்கை அவசியம்',
    8: 'மித்ர தாரை — நண்பர்கள், வழிகாட்டிகள் மூலம் நல்ல ஆதரவு கிடைக்கும்',
    9: 'பரம மித்ர தாரை — தக்க சமயத்தில் சிறப்பான திருப்பங்களும் முன்னேற்றமும் தரும்',
  },
};

const HOUSE_FOCUS = {
  en: {
    1: 'self-identity, vitality, direction, and personal confidence',
    2: 'income flow, savings, speech, values, and immediate family',
    3: 'courage, communication, skills, siblings, and initiative',
    4: 'home, property, mother, peace of mind, and domestic comfort',
    5: 'creativity, intellect, romance, children, and speculative wisdom',
    6: 'daily routine, work competition, debts, service, and health discipline',
    7: 'marriage, life partner, business collaborations, and contracts',
    8: 'deep transformation, shared finances, research, and sudden shifts',
    9: 'fortune, mentorship, higher learning, dharma, and long journeys',
    10: 'career authority, public reputation, promotion, and leadership',
    11: 'income gains, fulfilled ambitions, social networks, and elder siblings',
    12: 'expenses, foreign connections, rest, retreat, and spiritual release',
  },
  ta: {
    1: 'சுய அடையாளம், உடல்நலம், தன்னம்பிக்கை மற்றும் வாழ்க்கைப் பாதை',
    2: 'வருமானம், சேமிப்பு, பேச்சு, குடும்பம் மற்றும் மதிப்பீடுகள்',
    3: 'தைரியம், முயற்சி, சகோதரர்கள், தொடர்பு மற்றும் திறன்கள்',
    4: 'வீடு, சொத்து, தாயார், வாகனம் மற்றும் மன அமைதி',
    5: 'அறிவு, கல்வி, காதல், குழந்தைகள் மற்றும் படைப்பாற்றல்',
    6: 'அன்றாடப் பணி, போட்டி, கடன் மற்றும் உடல்நல ஒழுங்கு',
    7: 'திருமணம், வாழ்க்கைத் துணை, கூட்டாண்மை மற்றும் ஒப்பந்தங்கள்',
    8: 'திடீர் மாற்றங்கள், கூட்டு நிதி, ஆராய்ச்சி மற்றும் ஆயுள் பாதுகாப்பு',
    9: 'பாக்கியம், தந்தை, குருமார்கள், உயர்கல்வி மற்றும் நீண்ட பயணங்கள்',
    10: 'தொழில் வளர்ச்சி, பதவி உயர்வு, தலைமை மற்றும் சமூக அந்தஸ்து',
    11: 'லாபம், ஆசைகள் நிறைவேறுதல், நட்பு வட்டம் மற்றும் வருமான உயர்வு',
    12: 'செலவுகள், வெளிநாட்டுத் தொடர்புகள், ஓய்வு மற்றும் ஆன்மிகம்',
  },
};

const NATAL_CONJUNCTION_EFFECT = {
  en: {
    Sun: { pos: 'boosts visibility, confidence, and leadership recognition', neg: 'can spark ego friction with seniors if overasserted' },
    Moon: { pos: 'activates emotional sensitivity, intuition, and public rapport', neg: 'may bring mood swings or mental restlessness during pressure' },
    Mars: { pos: 'fuels bold action, drive, and technical problem-solving', neg: 'guard against impatience, sharp speech, or heated conflicts' },
    Mercury: { pos: 'sharpens analytical clarity, contracts, learning, and commerce', neg: 'watch nervous overthinking or miscommunication in paperwork' },
    Jupiter: { pos: 'expands wisdom, protection, ethics, and timely mentorship', neg: 'avoid over-optimism or taking excessive financial promises lightly' },
    Venus: { pos: 'enhances harmony, romance, artistic refinement, and material comfort', neg: 'guard against indulgence, overspending, or relationship complacency' },
    Saturn: { pos: 'stabilizes long-term discipline, duty, and structural milestones', neg: 'can temporarily feel heavy or demand patient, methodical work' },
    Rahu: { pos: 'amplifies ambition, innovation, and unconventional breakthroughs', neg: 'avoid impulsive shortcuts or chasing unclear expectations' },
    Ketu: { pos: 'deepens spiritual insight, intuition, and letting go of old baggage', neg: 'may trigger temporary detachment or ambiguity around worldly goals' },
  },
  ta: {
    Sun: { pos: 'தலைமைத்துவம், புகழ் மற்றும் தன்னம்பிக்கையை உயர்த்தும்', neg: 'அதிகாரிகளிடம் ஈகோ மோதல்கள் வராமல் நிதானம் காக்கவும்' },
    Moon: { pos: 'மன உணர்வுகள், உள்ளுணர்வு மற்றும் மக்கள் தொடர்பை வலுப்படுத்தும்', neg: 'சில சமயங்களில் மன அலைச்சல் அல்லது உணர்ச்சி ஏற்ற இறக்கம் தரலாம்' },
    Mars: { pos: 'துணிச்சல், செயல் வேகம் மற்றும் சவால்களை சமாளிக்கும் திறனைத் தரும்', neg: 'அவசரம், கோபம் மற்றும் கடுமையான பேச்சைக் கட்டுப்படுத்த வேண்டும்' },
    Mercury: { pos: 'அறிவாற்றல், வணிகம், ஒப்பந்தங்கள் மற்றும் கற்றலில் தெளிவு தரும்', neg: 'ஆவணப் பணிகள் மற்றும் தகவல்தொடர்பில் மிகுந்த கவனம் தேவை' },
    Jupiter: { pos: 'ஞானம், நல்வாய்ப்பு, வழிகாட்டுதல் மற்றும் பாதுகாப்பு தரும்', neg: 'அதிக நம்பிக்கையால் பெரிய வாக்குறுதிகளை உடனே ஏற்க வேண்டாம்' },
    Venus: { pos: 'அன்பு, இல்லற இனிமை, கலை மற்றும் வசதிகளை மேம்படுத்தும்', neg: 'ஆடம்பரச் செலவுகள் மற்றும் உறவுகளில் அலட்சியத்தைத் தவிர்க்கவும்' },
    Saturn: { pos: 'உறுதியான ஒழுக்கம், நீண்டகால அடித்தளம் மற்றும் பொறுப்பைக் கூட்டும்', neg: 'சில பணிகளில் தாமதம் அல்லது கூடுதல் உழைப்பு தேவைப்படலாம்' },
    Rahu: { pos: 'புதிய முயற்சிகள், நவீன தொழில்நுட்பம் மற்றும் உயர்ந்த லட்சியத்தைத் தரும்', neg: 'அவசர குறுக்குவழிகள் அல்லது தெளிவற்ற திட்டங்களைத் தவிர்க்கவும்' },
    Ketu: { pos: 'ஆன்மிக ஆழம், உள்ளுணர்வு மற்றும் பழைய சுமைகளிலிருந்து விடுதலை தரும்', neg: 'உலகியல் இலக்குகளில் தற்காலிகப் பற்றின்மை அல்லது குழப்பம் வரலாம்' },
  },
};

const PLANET_TONE = {
  en: {
    Jupiter: {
      good: 'Jupiter acts as a natural protector and expander, opening doors through wisdom, mentorship, ethics, and timely grace.',
      mixed: 'Jupiter brings learning and growth opportunities, though results expand gradually alongside sincere effort and realism.',
      bad: 'Jupiter asks for humility and measured spending while quietly strengthening inner wisdom behind the scenes.',
      remedy: 'Honor teachers/elders, offer yellow pulses or turmeric charity on Thursdays, and study uplifting scripture or wisdom.',
    },
    Saturn: {
      good: 'Saturn rewards disciplined execution with durable promotions, debt reduction, property stability, and hard-earned authority.',
      mixed: 'Saturn tests patience and structure; steady daily routines and accountability turn slow pressure into lasting success.',
      bad: 'Saturn trims shortcuts and demands realism, health discipline, and careful budgeting while rebuilding deeper resilience.',
      remedy: 'Maintain integrity toward workers and elders, serve the needy on Saturdays, and keep regular sleep and routine.',
    },
    Rahu: {
      good: 'Rahu accelerates unconventional breakthroughs, foreign links, digital/modern career gains, and bold social reach.',
      mixed: 'Rahu stirs strong ambition and novel opportunities alongside restlessness—stay grounded in facts and ethics.',
      bad: 'Rahu can create illusions, sudden shifts, or anxious overreach; double-check agreements and keep routines anchored.',
      remedy: 'Practice calm breathing, avoid speculative gambles, keep promises transparent, and maintain regular meditation.',
    },
    Ketu: {
      good: 'Ketu refines intuition, technical mastery, spiritual clarity, and peaceful detachment from unnecessary stress.',
      mixed: 'Ketu shifts focus inward and streamlines priorities—excel in research, mastery, and behind-the-scenes work.',
      bad: 'Ketu may bring sudden detachment, domestic distance, or unexplained delays; clarity returns when letting go of ego.',
      remedy: 'Cultivate quiet reflection, support charitable feeding/dogs, and avoid impulsive breakups or abrupt resignations.',
    },
  },
  ta: {
    Jupiter: {
      good: 'குரு பகவான் இயல்பான சுப கிரகமாக ஞானம், நல்வாய்ப்பு, வழிகாட்டுதல் மற்றும் வளர்ச்சியைத் திறந்து விடுகிறார்.',
      mixed: 'குரு வளர்ச்சிக்கான வாய்ப்புகளைத் தருகிறார்; நேர்மையான முயற்சியும் நடைமுறைத் திட்டமும் சேர்ந்து பலன் கூட்டும்.',
      bad: 'குரு அடக்கம், சிக்கனம் மற்றும் ஆன்மிகப் புரிதலை வலியுறுத்தி திரைமறைவில் உங்களைப் பாதுகாப்பார்.',
      remedy: 'குரு மற்றும் பெரியோர்களை மதிக்கவும்; வியாழக்கிழமைகளில் மஞ்சள் தானியம்/தர்மம் செய்து நல்ல நூல்கள் வாசிக்கவும்.',
    },
    Saturn: {
      good: 'சனி பகவான் ஒழுங்கான உழைப்புக்கு நிலையான பதவி உயர்வு, கடன் தீர்வு, சொத்து மற்றும் நீடித்த வெற்றியைத் தருவார்.',
      mixed: 'சனி பொறுமையையும் ஒழுங்கையும் சோதிப்பார்; தினசரி கடமை தவறாத முயற்சி நீண்டகால வெற்றியாக மாறும்.',
      bad: 'சனி குறுக்குவழிகளைத் தவிர்க்கச் சொல்லி உடல்நலம், பட்ஜெட் மற்றும் பொறுப்புகளில் கூடுதல் கவனம் கேட்கிறார்.',
      remedy: 'சனிக்கிழமைகளில் ஏழைகள்/உழைப்பாளர்களுக்கு உதவவும்; நேர்மையும் நேர ஒழுங்கும் கடைப்பிடிக்கவும்.',
    },
    Rahu: {
      good: 'ராகு புதிய தொழில்நுட்பம், வெளிநாட்டுத் தொடர்புகள், திடீர் முன்னேற்றம் மற்றும் பெரிய லட்சியங்களை நிறைவேற்றுவார்.',
      mixed: 'ராகு உயர்ந்த ஆசைகளையும் புதிய வாய்ப்புகளையும் தருவார்; மாயையில் சிக்காமல் நிதானமாக செயல்படவும்.',
      bad: 'ராகு மனக் குழப்பம், திடீர் மாற்றம் அல்லது அவசர முடிவுகளைத் தூண்டலாம்; ஒப்பந்தங்களை இருமுறை சரிபார்க்கவும்.',
      remedy: 'தியானம், மூச்சுப்பயிற்சி செய்யவும்; அவசர முதலீடுகள் மற்றும் தெளிவற்ற வாக்குறுதிகளைத் தவிர்க்கவும்.',
    },
    Ketu: {
      good: 'கேது ஆழ்ந்த உள்ளுணர்வு, நுட்பமான அறிவு, ஆராய்ச்சித் திறன் மற்றும் தேவையற்ற மன அழுத்தத்திலிருந்து விடுதலை தருவார்.',
      mixed: 'கேது கவனத்தை உள்முகமாகத் திருப்பி முன்னுரிமைகளைச் சீரமைப்பார்; ஆழ்ந்த கவனம் தேவைப்படும் பணிகளில் சிறப்பீர்கள்.',
      bad: 'கேது தற்காலிகப் பற்றின்மை, குடும்ப இடைவெளி அல்லது தாமதம் தரலாம்; பொறுமையுடன் இருந்தால் தெளிவு பிறக்கும்.',
      remedy: 'அமைதியான தியானம், அன்னதானம்/பிராணிகளுக்கு உணவளித்தல் மற்றும் அவசர முடிவுகளைத் தவிர்த்தல் நன்று.',
    },
  },
};

function labelSign(sign, lang) {
  return lang === 'ta' ? DT.SIGN_NAMES[sign] : C.SIGNS[sign];
}

function labelSignLoc(sign, lang) {
  return lang === 'ta' ? DT.SIGN_LOC[sign] : C.SIGNS[sign];
}

function labelPlanet(planet, lang) {
  return lang === 'ta' ? DT.PLANET_NAMES[planet] : planet;
}

function labelNak(index, lang) {
  if (index == null || index < 0 || index > 26) return '';
  return lang === 'ta' ? DT.NAK_NAMES[index] : C.NAKSHATRAS[index].name;
}

function houseOrdinalsText(house, lang) {
  return lang === 'ta' ? `${house}-ஆம் வீடு` : `${ordinal(house)} house`;
}

module.exports = {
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
};
