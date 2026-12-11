const request = require('supertest');
const app = require('../src/app');
const { computeNatalKundli } = require('../src/astro');
const {
  ANTI_HALLUCINATION_SYSTEM_PROMPT,
  buildAstroContext,
  generateStructuredInterpretation,
  answerAstroQuestion,
} = require('../src/services/aiInterpreter');

describe('Anti-Hallucination AI Pipeline & Express API', () => {
  test('AI context & rule-based interpreter strictly cite computed JSON facts', async () => {
    const computed = computeNatalKundli({
      name: 'Priya',
      gender: 'female',
      dateLocal: '1994-04-12',
      timeLocal: '11:20',
      placeName: 'Chennai, India',
      lat: 13.0827,
      lon: 80.2707,
      tzIdentifier: 'Asia/Kolkata',
    });

    const profileStub = {
      birthInput: { name: 'Priya', gender: 'female', placeName: 'Chennai, India' },
      d1: computed.chart,
      d9: computed.chart.divisional.D9,
      d10: computed.chart.divisional.D10,
      shadbala: computed.shadbala,
      yogas: computed.yogas,
    };

    const ctx = buildAstroContext(profileStub, computed.predictions);
    expect(ctx.native.lagna.signName).toBe(computed.chart.lagna.signName);
    expect(ANTI_HALLUCINATION_SYSTEM_PROMPT).toContain('ASTRO_CONTEXT');

    const report = await generateStructuredInterpretation(profileStub, computed.predictions);
    expect(Object.keys(report.structured)).toEqual([
      'currentDasha',
      'gochara',
      'activeAndUpcomingYogas',
      'bestTimeWindows',
      'marriage',
      'career',
    ]);
    expect(report.structured.currentDasha).toContain(computed.predictions.currentDasha.mahadasha.lord);
    expect(report.structured.currentDasha).toContain(computed.predictions.currentDasha.antardasha.lord);

    const qa = await answerAstroQuestion({
      profile: profileStub,
      timeline: computed.predictions,
      question: 'When are my best career and marriage windows?',
    });
    expect(qa.answer).toContain(computed.chart.houses[9].signName);
    expect(qa.answer).toContain(computed.chart.houses[6].signName);
    expect(qa.groundedFactsUsed.length).toBeGreaterThan(0);
  });

  test('GET /api/health returns 200 with ephemeris status', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(['swisseph', 'astronomy']).toContain(res.body.ephemerisDriver);
  });

  test('GET /api/geocode/search returns Chennai with Asia/Kolkata', async () => {
    const res = await request(app).get('/api/geocode/search?q=Chennai');
    expect(res.status).toBe(200);
    expect(res.body.results[0].tzIdentifier).toBe('Asia/Kolkata');
  });

  test('GET /api/panchangam returns daily Panchangam JSON', async () => {
    const res = await request(app).get('/api/panchangam?date=2026-12-01&lat=13.0827&lon=80.2707&tz=Asia/Kolkata');
    expect(res.status).toBe(200);
    expect(res.body.panchangam.tithi.name).toBeTruthy();
    expect(res.body.panchangam.muhurtas.rahuKalam.range).toBeTruthy();
  });

  test('Protected routes enforce JWT auth (401 without token)', async () => {
    const res = await request(app).get('/api/kundli');
    expect(res.status).toBe(401);
  });

  test('POST /api/auth/register validates input payload (400 on weak password)', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: 'A',
      email: 'not-an-email',
      password: '123',
    });
    expect(res.status).toBe(400);
  });
});
