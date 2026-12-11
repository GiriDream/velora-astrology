/**
 * constants/astro.js
 * ----------------------------------------------------------------------------
 * Single source of truth for every "shastra constant" the engine uses.
 * Nothing in /astro hard-codes a degree, a year length or a house list – it is
 * all here, so a rule change is a one-line diff and every stored prediction can
 * be traced back to an ENGINE_VERSION.
 *
 * Conventions used throughout the engine
 *   - Signs are 0-indexed integers: 0 = Aries … 11 = Pisces
 *   - Houses are 1-indexed integers (whole-sign houses unless stated)
 *   - Longitudes are SIDEREAL (Lahiri) degrees in [0, 360)
 *   - Planets are referenced by the keys of PLANET_IDS
 */

const SIGNS = [
  'Aries', 'Taurus', 'Gemini', 'Cancer', 'Leo', 'Virgo',
  'Libra', 'Scorpio', 'Sagittarius', 'Capricorn', 'Aquarius', 'Pisces',
];

const SIGN_ABBR = ['Ar', 'Ta', 'Ge', 'Cn', 'Le', 'Vi', 'Li', 'Sc', 'Sg', 'Cp', 'Aq', 'Pi'];

/** Rulership (whole-sign). */
const SIGN_LORDS = [
  'Mars', 'Venus', 'Mercury', 'Moon', 'Sun', 'Mercury',
  'Venus', 'Mars', 'Jupiter', 'Saturn', 'Saturn', 'Jupiter',
];

const SIGN_ELEMENT = ['fire', 'earth', 'air', 'water', 'fire', 'earth', 'air', 'water', 'fire', 'earth', 'air', 'water'];
const SIGN_MODALITY = ['movable', 'fixed', 'dual', 'movable', 'fixed', 'dual', 'movable', 'fixed', 'dual', 'movable', 'fixed', 'dual'];
const isOddSign = (sign) => sign % 2 === 0; // Aries, Gemini, … are "odd/vishama"

const PLANET_IDS = {
  Sun: 0, Moon: 1, Mercury: 2, Venus: 3, Mars: 4, Jupiter: 5, Saturn: 6,
  Rahu: 11 /* SE_TRUE_NODE */, Ketu: 11, // Ketu = Rahu + 180°
};
const SEVEN_PLANETS = ['Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn'];
const ALL_BODIES = [...SEVEN_PLANETS, 'Rahu', 'Ketu'];

const NATURAL_BENEFICS = ['Moon', 'Mercury', 'Jupiter', 'Venus'];
const NATURAL_MALEFICS = ['Sun', 'Mars', 'Saturn', 'Rahu', 'Ketu'];

/** Gender used by Ojayugma & Drekkana Bala (Mercury's classification is configurable). */
const PLANET_GENDER = { Sun: 'male', Moon: 'female', Mars: 'male', Mercury: 'female', Jupiter: 'male', Venus: 'female', Saturn: 'eunuch' };

/** Graha Drishti – houses counted from the aspecting planet. */
const ASPECTS = {
  default: [7],
  Mars: [4, 7, 8],
  Jupiter: [5, 7, 9],
  Saturn: [3, 7, 10],
  // BPHS gives the nodes no drishti; South-Indian practice gives them Jupiter-like 5/7/9.
  Rahu: [5, 7, 9],
  Ketu: [5, 7, 9],
};

/** Natural friendship (Naisargika Maitri) – BPHS Ch. 3. */
const NATURAL_FRIENDS = {
  Sun:     { friends: ['Moon', 'Mars', 'Jupiter'], neutral: ['Mercury'],            enemies: ['Venus', 'Saturn'] },
  Moon:    { friends: ['Sun', 'Mercury'],          neutral: ['Mars', 'Jupiter', 'Venus', 'Saturn'], enemies: [] },
  Mars:    { friends: ['Sun', 'Moon', 'Jupiter'],  neutral: ['Venus', 'Saturn'],    enemies: ['Mercury'] },
  Mercury: { friends: ['Sun', 'Venus'],            neutral: ['Mars', 'Jupiter', 'Saturn'], enemies: ['Moon'] },
  Jupiter: { friends: ['Sun', 'Moon', 'Mars'],     neutral: ['Saturn'],             enemies: ['Mercury', 'Venus'] },
  Venus:   { friends: ['Mercury', 'Saturn'],       neutral: ['Mars', 'Jupiter'],     enemies: ['Sun', 'Moon'] },
  Saturn:  { friends: ['Mercury', 'Venus'],        neutral: ['Jupiter'],            enemies: ['Sun', 'Moon', 'Mars'] },
};

/** Exaltation / debilitation points (sign index, exact degree). */
const EXALTATION = {
  Sun: { sign: 0, deg: 10 }, Moon: { sign: 1, deg: 3 }, Mars: { sign: 9, deg: 28 },
  Mercury: { sign: 5, deg: 15 }, Jupiter: { sign: 3, deg: 5 }, Venus: { sign: 11, deg: 27 }, Saturn: { sign: 6, deg: 20 },
  // Node exaltation is disputed (Rahu: Taurus / Gemini, Ketu: Scorpio / Sagittarius).
  Rahu: { sign: 1, deg: 15 }, Ketu: { sign: 7, deg: 15 },
};

/** Moolatrikona ranges (sign, fromDeg inclusive, toDeg exclusive) – BPHS Ch. 4. */
const MOOLATRIKONA = {
  Sun: { sign: 4, from: 0, to: 20 }, Moon: { sign: 1, from: 4, to: 20 }, Mars: { sign: 0, from: 0, to: 12 },
  Mercury: { sign: 5, from: 16, to: 20 }, Jupiter: { sign: 8, from: 0, to: 10 }, Venus: { sign: 6, from: 0, to: 15 }, Saturn: { sign: 10, from: 0, to: 20 },
};

const OWN_SIGNS = {
  Sun: [4], Moon: [3, 1], Mars: [0, 7], Mercury: [2, 5], Jupiter: [8, 11], Venus: [1, 6], Saturn: [9, 10],
  Rahu: [10], Ketu: [9], // co-rulership of Aquarius (Rahu) / Scorpio (Ketu) – optional school; see dignities.js
};

/** Combustion orbs in degrees (BPHS) – retrograde values for Mercury & Venus. */
const COMBUSTION_ORB = {
  Moon: 12, Mars: 17, Mercury: 14, MercuryRetro: 12, Jupiter: 11, Venus: 10, VenusRetro: 8, Saturn: 15,
};

const NAKSHATRA_SPAN = 360 / 27; // 13°20'
const NAKSHATRA_PADA_SPAN = NAKSHATRA_SPAN / 4; // 3°20'

/** Nakshatras with their Vimshottari lords + matchmaking attributes. */
const NAKSHATRAS = [
  { name: 'Ashwini',         lord: 'Ketu',     gana: 'Deva',     yoni: ['Horse', 'M'],    rajju: 'Pada' },
  { name: 'Bharani',         lord: 'Venus',    gana: 'Manushya', yoni: ['Elephant', 'M'], rajju: 'Kati' },
  { name: 'Krittika',        lord: 'Sun',      gana: 'Rakshasa', yoni: ['Sheep', 'F'],    rajju: 'Nabhi' },
  { name: 'Rohini',          lord: 'Moon',     gana: 'Manushya', yoni: ['Serpent', 'M'],  rajju: 'Kantha' },
  { name: 'Mrigashira',      lord: 'Mars',     gana: 'Deva',     yoni: ['Serpent', 'F'],  rajju: 'Siro' },
  { name: 'Ardra',           lord: 'Rahu',     gana: 'Manushya', yoni: ['Dog', 'F'],      rajju: 'Kantha' },
  { name: 'Punarvasu',       lord: 'Jupiter',  gana: 'Deva',     yoni: ['Cat', 'F'],      rajju: 'Nabhi' },
  { name: 'Pushya',          lord: 'Saturn',   gana: 'Deva',     yoni: ['Sheep', 'M'],    rajju: 'Kati' },
  { name: 'Ashlesha',        lord: 'Mercury',  gana: 'Rakshasa', yoni: ['Cat', 'M'],      rajju: 'Pada' },
  { name: 'Magha',           lord: 'Ketu',     gana: 'Rakshasa', yoni: ['Rat', 'M'],      rajju: 'Pada' },
  { name: 'Purva Phalguni',  lord: 'Venus',    gana: 'Manushya', yoni: ['Rat', 'F'],      rajju: 'Kati' },
  { name: 'Uttara Phalguni', lord: 'Sun',      gana: 'Manushya', yoni: ['Cow', 'M'],      rajju: 'Nabhi' },
  { name: 'Hasta',           lord: 'Moon',     gana: 'Deva',     yoni: ['Buffalo', 'F'],  rajju: 'Kantha' },
  { name: 'Chitra',          lord: 'Mars',     gana: 'Rakshasa', yoni: ['Tiger', 'F'],    rajju: 'Siro' },
  { name: 'Swati',           lord: 'Rahu',     gana: 'Deva',     yoni: ['Buffalo', 'M'],  rajju: 'Kantha' },
  { name: 'Vishakha',        lord: 'Jupiter',  gana: 'Rakshasa', yoni: ['Tiger', 'M'],    rajju: 'Nabhi' },
  { name: 'Anuradha',        lord: 'Saturn',   gana: 'Deva',     yoni: ['Deer', 'F'],     rajju: 'Kati' },
  { name: 'Jyeshtha',        lord: 'Mercury',  gana: 'Rakshasa', yoni: ['Deer', 'M'],     rajju: 'Pada' },
  { name: 'Mula',            lord: 'Ketu',     gana: 'Rakshasa', yoni: ['Dog', 'M'],      rajju: 'Pada' },
  { name: 'Purva Ashadha',   lord: 'Venus',    gana: 'Manushya', yoni: ['Monkey', 'F'],   rajju: 'Kati' },
  { name: 'Uttara Ashadha',  lord: 'Sun',      gana: 'Manushya', yoni: ['Mongoose', 'F'], rajju: 'Nabhi' },
  { name: 'Shravana',        lord: 'Moon',     gana: 'Deva',     yoni: ['Monkey', 'M'],   rajju: 'Kantha' },
  { name: 'Dhanishta',       lord: 'Mars',     gana: 'Rakshasa', yoni: ['Lion', 'F'],     rajju: 'Siro' },
  { name: 'Shatabhisha',     lord: 'Rahu',     gana: 'Rakshasa', yoni: ['Horse', 'F'],    rajju: 'Kantha' },
  { name: 'Purva Bhadrapada',lord: 'Jupiter',  gana: 'Manushya', yoni: ['Lion', 'M'],     rajju: 'Nabhi' },
  { name: 'Uttara Bhadrapada',lord: 'Saturn',  gana: 'Rakshasa', yoni: ['Cow', 'F'],      rajju: 'Kati' },
  { name: 'Revati',          lord: 'Mercury',  gana: 'Deva',     yoni: ['Elephant', 'F'], rajju: 'Pada' },
];

/** Vimshottari sequence (same cyclic order as nakshatra lords) and dasha lengths. */
const VIMSHOTTARI_ORDER = ['Ketu', 'Venus', 'Sun', 'Moon', 'Mars', 'Rahu', 'Jupiter', 'Saturn', 'Mercury'];
const DASHA_YEARS = { Ketu: 7, Venus: 20, Sun: 6, Moon: 10, Mars: 7, Rahu: 18, Jupiter: 16, Saturn: 19, Mercury: 17 }; // = 120
const DASHA_TOTAL_YEARS = 120;
const DEFAULT_DASHA_YEAR_DAYS = 365.25; // 365.2425 (tropical) & sidereal-year options are exposed in settings

/** House groups. */
const KENDRA = [1, 4, 7, 10];
const TRIKONA = [1, 5, 9];
const DUSTHANA = [6, 8, 12];
const UPACHAYA = [3, 6, 10, 11];
const MARAKA = [2, 7];
const PANAPARA = [2, 5, 8, 11];
const APOKLIMA = [3, 6, 9, 12];
const DHANA_HOUSES = [2, 5, 9, 11];

/** Mangal Dosha – Mars in these houses from Lagna / Moon / Venus (South-Indian school includes 2nd). */
const MANGLIK_HOUSES = [1, 2, 4, 7, 8, 12];

/** Naisargika Bala (fixed, virupas). */
const NAISARGIKA_BALA = { Sun: 60, Moon: 51.43, Venus: 42.86, Jupiter: 34.29, Mercury: 25.71, Mars: 17.14, Saturn: 8.57 };

/** Minimum Shadbala (virupas) for a planet to deliver its promises – Phaladeepika. */
const REQUIRED_SHADBALA = { Sun: 390, Moon: 360, Mars: 300, Mercury: 300, Jupiter: 390, Venus: 330, Saturn: 300 };

/** Saptavargaja Bala values by dignity inside each of the 7 vargas. */
const SAPTAVARGAJA_POINTS = { moolatrikona: 45, own: 30, greatFriend: 22.5, friend: 15, neutral: 7.5, enemy: 3.75, greatEnemy: 1.875 };

/**
 * Gochara (transit) weights – houses from Janma Rasi (Moon). These are the
 * classical "good / bad houses" tables (e.g. Brihat Samhita gochara, K.N. Rao
 * double-transit practice) turned into a deterministic number.
 */
const JUPITER_TRANSIT_WEIGHTS = { 1: 0.5, 2: 1, 3: -0.25, 4: -0.5, 5: 1, 6: -0.5, 7: 1, 8: -0.75, 9: 1, 10: -0.5, 11: 1, 12: -0.75 };
const SATURN_TRANSIT_WEIGHTS  = { 1: -1, 2: -0.5, 3: 0.5, 4: -0.5, 5: -0.25, 6: 0.5, 7: -0.5, 8: -0.75, 9: 0, 10: -0.5, 11: 0.5, 12: -0.5 };
const NODE_TRANSIT_WEIGHTS    = { 1: -0.25, 2: 0.1, 3: 0.1, 4: -0.1, 5: -0.1, 6: 0.1, 7: -0.25, 8: -0.1, 9: -0.1, 10: 0.1, 11: 0.1, 12: -0.1 };

/** Timeline zone thresholds (composite score in [-1, 1]). */
const ZONE_THRESHOLDS = { green: 0.3, red: -0.25 };
const ZONE_WEIGHTS = { dasha: 0.6, transit: 0.4 };

/** Matchmaking – Ashtakoota */
const KOOTA_MAX = { varna: 1, vashya: 2, tara: 3, yoni: 4, grahaMaitri: 5, gana: 6, bhakoot: 7, nadi: 8 }; // 36
const VARNA_BY_SIGN = [2, 3, 4, 1, 2, 3, 4, 1, 2, 3, 4, 1]; // 1 Brahmin, 2 Kshatriya, 3 Vaishya, 4 Shudra
const VASHYA_BY_SIGN = [0, 0, 1, 2, 3, 1, 1, 4, 1, 0, 1, 2]; // 0 Chatushpada, 1 Manava, 2 Jalachara, 3 Vanachara, 4 Keeta
const GANA_SCORE = { // [boyGana][girlGana]
  Deva:     { Deva: 6, Manushya: 6, Rakshasa: 1 },
  Manushya: { Deva: 5, Manushya: 6, Rakshasa: 0 },
  Rakshasa: { Deva: 1, Manushya: 3, Rakshasa: 6 },
};
const YONI_ENEMIES = [
  ['Cow', 'Tiger'], ['Horse', 'Buffalo'], ['Elephant', 'Lion'], ['Dog', 'Deer'],
  ['Serpent', 'Mongoose'], ['Monkey', 'Sheep'], ['Cat', 'Rat'],
];

/** Bump whenever any constant or rule below changes – stored with every prediction. */
const ENGINE_VERSION = '1.2.0';

module.exports = {
  SIGNS, SIGN_ABBR, SIGN_LORDS, SIGN_ELEMENT, SIGN_MODALITY, isOddSign,
  PLANET_IDS, SEVEN_PLANETS, ALL_BODIES, NATURAL_BENEFICS, NATURAL_MALEFICS, PLANET_GENDER,
  ASPECTS, NATURAL_FRIENDS, EXALTATION, MOOLATRIKONA, OWN_SIGNS, COMBUSTION_ORB,
  NAKSHATRA_SPAN, NAKSHATRA_PADA_SPAN, NAKSHATRAS,
  VIMSHOTTARI_ORDER, DASHA_YEARS, DASHA_TOTAL_YEARS, DEFAULT_DASHA_YEAR_DAYS,
  KENDRA, TRIKONA, DUSTHANA, UPACHAYA, MARAKA, PANAPARA, APOKLIMA, DHANA_HOUSES, MANGLIK_HOUSES,
  NAISARGIKA_BALA, REQUIRED_SHADBALA, SAPTAVARGAJA_POINTS,
  JUPITER_TRANSIT_WEIGHTS, SATURN_TRANSIT_WEIGHTS, NODE_TRANSIT_WEIGHTS,
  ZONE_THRESHOLDS, ZONE_WEIGHTS,
  KOOTA_MAX, VARNA_BY_SIGN, VASHYA_BY_SIGN, GANA_SCORE, YONI_ENEMIES,
  ENGINE_VERSION,
};
