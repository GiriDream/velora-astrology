# Architecture & Technical Blueprint — Velora Astrology System

This document captures the end-to-end engineering blueprint for **Velora Astrology**, designed around **80%+ validated accuracy** via deterministic Sidereal (Lahiri) math, Yoga activation timing, Past Event Life Audits, and Anti-Hallucination AI interpretation.

---

## 1. System Architecture & Folder Structure

```text
vedic-astro/
├── README.md
├── docs/
│   └── ARCHITECTURE.md
├── backend/
│   ├── .env.example
│   ├── package.json
│   ├── scripts/
│   │   └── smoke.js                 # Deterministic engine smoke test (no DB)
│   ├── tests/
│   │   ├── time.test.js             # IANA tzdb & DST edge-case tests
│   │   ├── astroEngine.test.js      # D1/D9/D10, Shadbala, Yogas, Dasha, Matchmaking
│   │   └── aiAndApi.test.js         # Anti-hallucination AI & Express Supertest routes
│   └── src/
│       ├── app.js                   # Express app (CORS, Helmet, RateLimit, Routes)
│       ├── server.js                # MongoDB connect + HTTP lifecycle
│       ├── config/
│       │   ├── env.js               # Zod-validated environment variables
│       │   └── db.js                # Mongoose connection manager
│       ├── constants/
│       │   └── astro.js             # Single source of truth for Parashari constants
│       ├── astro/
│       │   ├── index.js             # Orchestrator: computeNatalKundli & computePredictionBundle
│       │   ├── time.js              # Luxon wall-clock -> UT Julian Day + DST warnings
│       │   ├── ephemeris.js         # Driver abstraction: swisseph (native) | astronomy-engine
│       │   ├── chart.js             # D1, D9, D10, dignities, combustion, drishti helpers
│       │   ├── dasha.js             # 100-yr Vimshottari MD / AD / PD timeline
│       │   ├── shadbala.js          # Six-fold planetary strength in Virupas
│       │   ├── sun.js               # Sunrise, sunset & solar noon solver
│       │   ├── yogas.js             # Deterministic Yoga scanner + Dasha/Transit activation timing
│       │   ├── transit.js           # Live & historical Gochara + Sade Sati + Double Transit
│       │   ├── timeline.js          # Current Dasha analyzer, 10-yr Zones, Past Life Audit
│       │   ├── lifePillars.js       # Marriage (D9 + Double Transit) & Career (D10 + Job/Biz)
│       │   ├── panchangam.js        # Tithi, Nakshatra, Yoga, Karana, Rahu Kalam
│       │   └── matchmaking.js       # 36-point Ashtakoota Gun Milan + Dosha checks
│       ├── models/
│       │   ├── User.js
│       │   ├── KundliProfile.js
│       │   ├── PredictionTimeline.js
│       │   ├── ChatHistory.js
│       │   └── AccuracyFeedback.js
│       ├── middleware/
│       │   ├── auth.js              # JWT access & rotating refresh token guard
│       │   ├── validate.js          # Zod schema validation middleware
│       │   └── errorHandler.js
│       ├── services/
│       │   ├── geocoding.js         # Gazetteer + OpenStreetMap Nominatim + TZ resolution
│       │   └── aiInterpreter.js     # Anti-hallucination Gemini / OpenAI / rule-based engine
│       └── routes/
│           ├── auth.js
│           ├── geocode.js
│           ├── kundli.js
│           ├── predictions.js
│           ├── feedback.js
│           ├── panchangam.js
│           ├── matchmaking.js
│           └── ai.js
└── frontend/
    ├── .env.example
    ├── index.html
    ├── package.json
    ├── vite.config.js
    ├── tailwind.config.js
    └── src/
        ├── main.jsx
        ├── index.css
        ├── App.jsx
        ├── api/
        │   └── client.js            # Fetch wrapper with silent JWT refresh rotation
        └── components/
            ├── AuthScreen.jsx
            ├── BirthDetailsForm.jsx
            ├── VedicChart.jsx       # South Indian 4x4 Grid & North Indian Diamond SVG toggle
            ├── YogasPanel.jsx
            ├── TimelineZonesPanel.jsx
            ├── PastAuditPanel.jsx
            ├── LifePillarsPanel.jsx
            ├── PanchangamPanel.jsx
            ├── MatchmakingPanel.jsx
            └── AiChatPanel.jsx
```

---

## 2. Database Schema Design (MongoDB / Mongoose)

1. **`User` (`backend/src/models/User.js`)**: Stores `name`, `email` (unique), `passwordHash` (`bcryptjs`, cost 12), `gender`, `primaryProfileId`, and `refreshTokens[]` (SHA-256 hashed refresh tokens with `expiresAt` for rotation & reuse detection).
2. **`KundliProfile` (`backend/src/models/KundliProfile.js`)**: Stores `userId`, `birthInput` (`dateLocal`, `timeLocal`, `placeName`, `lat`, `lon`, `tzIdentifier`), `resolvedInstant` (`jdUT`, `utcISO`, `offsetMinutes`, `isInDST`, `warnings`), `engineVersion`, `ephemerisDriver`, `ayanamsaDegrees`, `d1`, `d9`, `d10`, `shadbala`, `yogas[]` (each containing `activationWindows[]` with `dashaLabel`, `rangeLabel`, `transitSupport`, `confidence`), and `dashaTimeline` (100-year Vimshottari array).
3. **`PredictionTimeline` (`backend/src/models/PredictionTimeline.js`)**: Caches `currentDasha`, `currentGochara`, `futureTimeline` (5–10 year Green/Yellow/Red zones), `pastAudit` (3–5 turning points), `lifePillars` (Marriage & Career), and `aiInterpretation` (6 structured sections). Auto-refreshes when stale (> 12 hours).
4. **`ChatHistory` (`backend/src/models/ChatHistory.js`)**: Per-user, per-profile chat thread capped at 60 recent turns, tracking `provider` and `groundedFactsUsed[]`.
5. **`AccuracyFeedback` (`backend/src/models/AccuracyFeedback.js`)**: Unique index on `(userId, profileId, eventId)` storing `verdict` (`yes` | `partial` | `no`), `rangeLabel`, `category`, `astroBasis`, and optional `note` to compute validated accuracy (`(yes + 0.5 * partial) / total * 100`).

---

## 3. Ephemeris Driver & Swiss Ephemeris Notes

- **Sidereal Configuration**: `ephemeris.js` initializes Swiss Ephemeris with `SEFLG_SWIEPH | SEFLG_SPEED | SEFLG_SIDEREAL` and `swe_set_sid_mode(SE_SIDM_LAHIRI, 0, 0)` with True Node (`SE_TRUE_NODE`) and Whole-Sign houses (`W`).
- **Pure-JS Fallback (`astronomy-engine`)**: If native `swisseph` C++ build tools are unavailable in a host/CI environment, `createEphemeris({ driver: 'auto' })` falls back cleanly to `astronomy-engine` + the Chitrapaksha/Lahiri precession model (`23.8531° + 0.013967°/yr` from J2000), accurate to ~1 arc-minute. Set `EPHEMERIS_DRIVER=swisseph` in production after installing Python + C++ build tools (`build-essential` on Linux, VS Build Tools on Windows).

---

## 4. Anti-Hallucination AI System Prompt

Located in `backend/src/services/aiInterpreter.js` (`ANTI_HALLUCINATION_SYSTEM_PROMPT`):

- **Strict Grounding**: The LLM receives a compact `<ASTRO_CONTEXT>` JSON extracted strictly from MongoDB (`d1`, `d9`, `d10`, `shadbala`, `yogas` + `activationWindows`, `currentDasha`, `currentGochara`, `futureTimelineSummary`, `lifePillars`).
- **Contract**: Forbids recalculating, extrapolating, or inventing signs, houses, degrees, Yogas, or dates outside `<ASTRO_CONTEXT>`. Temperature is locked at `0.2`.
- **Structured Output**: Produces exactly 6 keys (`currentDasha`, `gochara`, `activeAndUpcomingYogas`, `bestTimeWindows`, `marriage`, `career`) or grounded chat answers. When `GEMINI_API_KEY` and `OPENAI_API_KEY` are omitted, a deterministic Rule-Based Synthesizer fulfills the exact same contract locally.

---

## 5. Phase-by-Phase Execution Plan & Security / Timezone Best Practices

- **Phase 1 — MVP Core & Math Engine**: Wall-clock + IANA `tzdb` resolution (`luxon` flagging `NONEXISTENT_LOCAL_TIME` & `AMBIGUOUS_LOCAL_TIME`), Sidereal Lahiri Ephemeris driver, D1/D9/D10 charts, Shadbala, 100-yr Vimshottari Dasha, and JWT auth with rotating refresh tokens.
- **Phase 2 — Yogas, Timeline & Predictions**: Deterministic Yoga detector (`Rajayoga`, `Dhana`, `Pancha Mahapurusha`, `Gajakesari`, `Budhaditya`, `Neecha Bhanga`, `Vipareeta`, `Kemadruma`, `Kaal Sarp`, `Guru Chandal`, `Manglik`), Dasha + Gochara activation timing, Green/Yellow/Red 10-yr zone scoring (`0.6 * dasha + 0.4 * transit`), Past Event Life Audit + Yes/No Accuracy Feedback, and Double Transit Marriage & Career pillars.
- **Phase 3 — Panchangam, Matchmaking & Anti-Hallucination AI Chat**: Daily Panchangam (Tithi, Nakshatra, Yoga, Karana, Rahu Kalam), 36-point Ashtakoota Gun Milan, Context-Aware AI Chat, and responsive React + Tailwind dashboard with North/South Indian chart toggle.

### Security & Timezone Safeguards
1. Never trust client-supplied UTC offsets — always compute UTC from `(dateLocal, timeLocal, tzIdentifier)` via `luxon`.
2. Hash passwords with `bcryptjs` (12 rounds) and store only SHA-256 hashes of JWT refresh tokens, revoking the token family on replay detection.
3. Validate all inputs with `zod`, enable `helmet`, strict `cors`, and `express-rate-limit` on `/api/`.

## Love vs Arranged Marriage Tendency (`astro/marriageType.js`)

Rule-based, deterministic and fully explainable (no AI, no randomness). It scores classical Parashari indicators
(5th-7th lord link, Venus-Mars / Venus-Rahu / Moon-Venus, Rahu on the 5th/7th axis, 11th lord, Mars on 5th/7th,
navamsa 5th-7th link for *love*; Jupiter on the 7th / 7th lord, 7th lord with 2nd/4th/9th lords or in those houses,
Saturn on the 7th, benefics, strong Jupiter, navamsa family links for *arranged*), then converts the totals to
percentages with an equal prior and a 5..95 clamp. It is exposed as `lifePillars.marriage.marriageType`
and shown in the Marriage tab. It is a tendency indicator, not a guarantee; astrological schools differ and
no method can be 100% accurate. Changing the rules requires bumping `methodVersion` and `ENGINE_VERSION`.

## Full Horoscope Reading (`astro/horoscopeReading.js`, `GET /api/horoscope/:profileId`)

Deterministic, explainable, no AI call. One pass over the stored chart produces, in this order:

1. **Houses (12):** sign, lord, lord's condition and placement, occupants (placement-specific predictions from `horoscopeData.js`), aspects, and a strength score.
2. **Planets (9):** house, dignity, nakshatra + pada, star-lord (where the planet's results are delivered), Navamsa sign / vargottama, and the houses it rules, merged into one reading per planet.
3. **Life areas (9):** each area weights its houses, adds natural significators, the nakshatra of the key lord and the yogas touching it, then ranks positive and challenging factors (de-duplicated per planet) and adds the effect of the running Mahadasha/Antardasha.
4. **Overall prediction:** assembled from the ranked areas, yogas, shared star-lords (focal houses) and dasha timing, so it is one unified reading rather than separate blocks.

The wording tables live in `astro/horoscopeData.js` (plain data, reviewable by an astrologer). Changing rules or weights means bumping `METHOD_VERSION`.
Note: the chart builder now exposes `angles.ascendant`; previously Saturn's Dig Bala was `NaN` for every chart.

## Tamil reading, Remedies, Forecast and PDF report

- **Language packs** (`astro/horoscopeText.js`, `astro/horoscopeDataTa.js`): the reading engine decides *what* to say; a pack decides *how* to say it (`lang=en|ta`). Scores and structure are language-independent (tested). Tamil wording is plain data and should be reviewed by a Tamil-speaking astrologer.
- **Remedies** (`astro/remedies.js`): traditional, optional practices for weak/afflicted planets and the running Mahadasha lord (mantra, deity, day, charity, conduct, colour, Navagraha temple). No gemstones for Saturn or the nodes, no guarantees, strong cautions.
- **Forecast** (`astro/forecast.js`, `GET /api/forecast/:profileId?range=day|month&date=&lang=`): Chandra Bala (Moon's house from the birth Moon), Tara Bala (9-fold nakshatra cycle), weekday lord strength, Gochara (Jupiter/Saturn/Sade Sati) and the running dasha. The Moon is read at 06:00 local time; the Panchangam block uses the birth place.
- **PDF report** (`report/pdfReport.js`, `GET /api/report/:profileId?lang=`): reading, houses, planets, remedies and the month's calendar. Bundled Noto Sans + Noto Sans Tamil fonts (`backend/assets/fonts`, SIL OFL) are drawn per script run so Tamil conjuncts render correctly.
