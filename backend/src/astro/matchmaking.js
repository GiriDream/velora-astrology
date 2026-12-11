/**
 * astro/matchmaking.js — Ashtakoota Gun Milan (36 Points) & Dosha Analysis
 * ----------------------------------------------------------------------------
 * Compares two natal charts deterministically using BPHS / Muhurta Chintamani
 * Ashtakoota rules + South-Indian Rajju & Manglik symmetry checks.
 */
const C = require('../constants/astro');
const { detectYogas } = require('./yogas');

// Standard 5x5 Vashya compatibility matrix (rows/cols: 0 Chatushpada, 1 Manava, 2 Jalachara, 3 Vanachara, 4 Keeta)
const VASHYA_MATRIX = [
  [2, 1, 1, 0.5, 0.5],
  [1, 2, 1, 0, 1],
  [1, 1, 2, 0.5, 1],
  [0.5, 0, 0.5, 2, 0],
  [0.5, 1, 1, 0, 2],
];

// Classical serpent-pattern Nadi index (0 = Aadi, 1 = Madhya, 2 = Antya) for 27 nakshatras
const NADI_NAMES = ['Aadi (Vata)', 'Madhya (Pitta)', 'Antya (Kapha)'];
function nadiOfNakshatra(nakIdx) {
  const block = Math.floor(nakIdx / 3);
  const pos = nakIdx % 3;
  return block % 2 === 0 ? pos : 2 - pos;
}

function relationBetween(lordA, lordB) {
  if (lordA === lordB) return 'same';
  const t = C.NATURAL_FRIENDS[lordA];
  if (!t) return 'neutral';
  if (t.friends.includes(lordB)) return 'friend';
  if (t.enemies.includes(lordB)) return 'enemy';
  return 'neutral';
}

function grahaMaitriScore(lordA, lordB) {
  if (lordA === lordB) return 5;
  const ab = relationBetween(lordA, lordB);
  const ba = relationBetween(lordB, lordA);
  if (ab === 'friend' && ba === 'friend') return 5;
  if ((ab === 'friend' && ba === 'neutral') || (ab === 'neutral' && ba === 'friend')) return 4;
  if (ab === 'neutral' && ba === 'neutral') return 3;
  if ((ab === 'friend' && ba === 'enemy') || (ab === 'enemy' && ba === 'friend')) return 1;
  if ((ab === 'neutral' && ba === 'enemy') || (ab === 'enemy' && ba === 'neutral')) return 0.5;
  return 0;
}

function yoniScore(yoniA, yoniB) {
  if (yoniA === yoniB) return 4;
  const isEnemy = C.YONI_ENEMIES.some(([a, b]) => (a === yoniA && b === yoniB) || (a === yoniB && b === yoniA));
  if (isEnemy) return 0;
  return 2;
}

/**
 * Compute full 36-point Ashtakoota + Manglik + Rajju compatibility between two charts.
 * `partnerA` = groom/person A chart, `partnerB` = bride/person B chart.
 */
function computeMatchmaking(chartA, chartB) {
  const signA = chartA.rasi.sign;
  const signB = chartB.rasi.sign;
  const lordA = C.SIGN_LORDS[signA];
  const lordB = C.SIGN_LORDS[signB];
  const nakA = chartA.nakshatra;
  const nakB = chartB.nakshatra;
  const metaA = C.NAKSHATRAS[nakA.index];
  const metaB = C.NAKSHATRAS[nakB.index];

  // 1. Varna (1)
  const varnaA = C.VARNA_BY_SIGN[signA];
  const varnaB = C.VARNA_BY_SIGN[signB];
  const varnaPts = varnaA <= varnaB ? 1 : 0;

  // 2. Vashya (2)
  const vashyaPts = VASHYA_MATRIX[C.VASHYA_BY_SIGN[signA]][C.VASHYA_BY_SIGN[signB]];

  // 3. Tara (3)
  const t1 = (((nakA.index - nakB.index + 27) % 27) % 9) + 1;
  const t2 = (((nakB.index - nakA.index + 27) % 27) % 9) + 1;
  const badTaras = [3, 5, 7];
  const taraPts = (!badTaras.includes(t1) ? 1.5 : 0) + (!badTaras.includes(t2) ? 1.5 : 0);

  // 4. Yoni (4)
  const yoniPts = yoniScore(metaA.yoni[0], metaB.yoni[0]);

  // 5. Graha Maitri (5)
  const maitriPts = grahaMaitriScore(lordA, lordB);

  // 6. Gana (6)
  const ganaPts = C.GANA_SCORE[metaA.gana][metaB.gana];

  // 7. Bhakoot (7)
  const dist = ((signA - signB + 12) % 12) + 1;
  const badBhakoot = [2, 12, 5, 9, 6, 8].includes(dist);
  const bhakootCancelled = badBhakoot && (lordA === lordB || maitriPts >= 4);
  const bhakootPts = !badBhakoot || bhakootCancelled ? 7 : 0;

  // 8. Nadi (8)
  const nadiA = nadiOfNakshatra(nakA.index);
  const nadiB = nadiOfNakshatra(nakB.index);
  const sameNadi = nadiA === nadiB;
  const nadiCancelled = sameNadi && ((signA === signB && nakA.index !== nakB.index) || (nakA.index === nakB.index && nakA.pada !== nakB.pada));
  const nadiPts = !sameNadi ? 8 : (nadiCancelled ? 4 : 0);

  const kootas = [
    { name: 'Varna', max: C.KOOTA_MAX.varna, score: varnaPts, detail: `Work & spiritual ego alignment` },
    { name: 'Vashya', max: C.KOOTA_MAX.vashya, score: vashyaPts, detail: `Mutual attraction & influence` },
    { name: 'Tara', max: C.KOOTA_MAX.tara, score: taraPts, detail: `Destiny & wellbeing rhythm (${nakA.name} / ${nakB.name})` },
    { name: 'Yoni', max: C.KOOTA_MAX.yoni, score: yoniPts, detail: `Physical & instinctual harmony (${metaA.yoni[0]} / ${metaB.yoni[0]})` },
    { name: 'Graha Maitri', max: C.KOOTA_MAX.grahaMaitri, score: maitriPts, detail: `Mental friendship (${lordA} & ${lordB})` },
    { name: 'Gana', max: C.KOOTA_MAX.gana, score: ganaPts, detail: `Temperament (${metaA.gana} / ${metaB.gana})` },
    { name: 'Bhakoot', max: C.KOOTA_MAX.bhakoot, score: bhakootPts, detail: badBhakoot ? (bhakootCancelled ? 'Bhakoot Dosha cancelled by Rasi lord friendship' : `Inauspicious ${dist}/12 Moon axis`) : 'Prosperity & family harmony' },
    { name: 'Nadi', max: C.KOOTA_MAX.nadi, score: nadiPts, detail: sameNadi ? (nadiCancelled ? `Same Nadi (${NADI_NAMES[nadiA]}) partially mitigated` : `Nadi Dosha — both ${NADI_NAMES[nadiA]}`) : `${NADI_NAMES[nadiA]} & ${NADI_NAMES[nadiB]}` },
  ];

  const totalScore = kootas.reduce((acc, k) => acc + k.score, 0);

  // Manglik & Rajju Dosha checks
  const yogasA = detectYogas(chartA);
  const yogasB = detectYogas(chartB);
  const mA = yogasA.find((y) => y.id === 'MANGLIK_DOSHA');
  const mB = yogasB.find((y) => y.id === 'MANGLIK_DOSHA');
  const activeManglikA = !!(mA && !mA.cancelled);
  const activeManglikB = !!(mB && !mB.cancelled);
  const manglikBalanced = activeManglikA === activeManglikB;

  const sameRajju = metaA.rajju === metaB.rajju;

  const doshas = [];
  if (sameNadi && !nadiCancelled) doshas.push({ name: 'Nadi Dosha', severity: 'high', description: `Both partners share ${NADI_NAMES[nadiA]} Nadi.` });
  if (badBhakoot && !bhakootCancelled) doshas.push({ name: 'Bhakoot Dosha', severity: 'moderate', description: 'Moon signs form a 2/12, 5/9, or 6/8 axis without planetary friendship.' });
  if (!manglikBalanced) doshas.push({ name: 'Manglik Mismatch', severity: 'high', description: `One chart has active Manglik Dosha (${activeManglikA ? 'Partner A' : 'Partner B'}) while the other does not.` });
  if (sameRajju) doshas.push({ name: 'Rajju Porutham Alert', severity: 'moderate', description: `Both share ${metaA.rajju} Rajju (South-Indian check).` });

  const verdict = totalScore >= 26 && doshas.filter((d) => d.severity === 'high').length === 0
    ? 'Excellent Match'
    : totalScore >= 18 && doshas.filter((d) => d.severity === 'high').length === 0
      ? 'Good / Compatible Match'
      : totalScore >= 18
        ? 'Moderate Match (Dosha Review Advised)'
        : 'Challenging Match';

  return {
    totalScore,
    maxScore: 36,
    percentage: Math.round((totalScore / 36) * 100),
    verdict,
    kootas,
    manglikComparison: {
      partnerAManglik: activeManglikA,
      partnerBManglik: activeManglikB,
      balanced: manglikBalanced,
    },
    rajju: {
      partnerA: metaA.rajju,
      partnerB: metaB.rajju,
      compatible: !sameRajju,
    },
    doshas,
  };
}

module.exports = { computeMatchmaking };
