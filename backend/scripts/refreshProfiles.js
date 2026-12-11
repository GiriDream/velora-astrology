/**
 * scripts/refreshProfiles.js — Recompute stored Kundli profiles & timelines
 * using the latest deterministic Yoga, Dasha, and Prediction engine.
 */
const env = require('../src/config/env');
const { connectDB, disconnectDB } = require('../src/config/db');
const KundliProfile = require('../src/models/KundliProfile');
const PredictionTimeline = require('../src/models/PredictionTimeline');
const { computeNatalKundli } = require('../src/astro');
const { generateStructuredInterpretation } = require('../src/services/aiInterpreter');

async function run() {
  await connectDB(env.MONGODB_URI);
  const profiles = await KundliProfile.find();
  for (const p of profiles) {
    const birth = p.birthInput.toObject ? p.birthInput.toObject() : p.birthInput;
    const computed = computeNatalKundli(birth);
    p.engineVersion = computed.engineVersion;
    p.d1 = computed.chart;
    p.d9 = computed.chart.divisional.D9;
    p.d10 = computed.chart.divisional.D10;
    p.shadbala = computed.shadbala;
    p.yogas = computed.yogas;
    p.dashaTimeline = computed.dashaTimeline;
    await p.save();

    const ai = await generateStructuredInterpretation(p.toObject(), computed.predictions);
    await PredictionTimeline.findOneAndUpdate(
      { profileId: p._id },
      {
        $set: {
          engineVersion: computed.engineVersion,
          generatedAt: new Date(),
          currentDasha: computed.predictions.currentDasha,
          currentGochara: computed.predictions.currentGochara,
          futureTimeline: computed.predictions.futureTimeline,
          pastAudit: computed.predictions.pastAudit,
          lifePillars: computed.predictions.lifePillars,
          aiInterpretation: ai,
        },
      },
      { upsert: true }
    );
    console.log('Refreshed:', birth.name);
    console.log('Yogas:', p.yogas.map((y) => `${y.name} [${y.strength}]`));
    console.log('Current Dasha:', computed.predictions.currentDasha.label);
    console.log('Insights:', computed.predictions.currentDasha.insights);
  }
  await disconnectDB();
}

run().catch((e) => {
  console.error(e);
  process.exit(1);
});
