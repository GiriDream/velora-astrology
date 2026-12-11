# Velora Astrology — Precision Vedic Astrology & Event Timing Platform

A production-grade, full-stack Vedic Astrology (Parashari Jyotish) web application built with **React (Vite) + Tailwind CSS**, **Node.js + Express**, **MongoDB + Mongoose**, **Sidereal Lahiri Ephemeris**, and an **Anti-Hallucination AI Interpretation Pipeline**.

Unlike generic astrology apps that rely on LLM guesswork, Velora Astrology performs **100% deterministic astronomical and Parashari rule calculations** in the backend—pinpointing **Yoga activation month/year windows**, **Past Event Life Audits**, **5–10 Year Green/Yellow/Red Zones**, and **Double-Transit Marriage & Career timing**.

---

## Key Features

- **Geocoding & DST-Safe Birth Time Resolution:** Auto-resolves Latitude, Longitude, and IANA Timezone (`tzdb`) with automatic detection of spring-forward gaps (`NONEXISTENT_LOCAL_TIME`) and fall-back overlaps (`AMBIGUOUS_LOCAL_TIME`).
- **Divisional Charts & Shadbala Engine:** Computes **D1 (Rasi)**, **D9 (Navamsa)**, and **D10 (Dasamsa)** charts with planetary dignity (`Exalted`, `Moolatrikona`, `Own`, `Debilitated`, `Retrograde`, `Combust`), Nakshatra/Pada, and six-fold **Shadbala** strength in Virupas.
- **North Indian & South Indian Chart Toggle:** Interactive UI switching seamlessly between South Indian fixed-sign grid and North Indian diamond SVG charts across D1, D9, and D10.
- **Vedic Yoga Finder + "When Will It Work?" Timing:** Deterministically scans for *Rajayogas*, *Dhana Yogas*, *Pancha Mahapurusha* (*Ruchaka, Bhadra, Hamsa, Malavya, Sasa*), *Gajakesari*, *Budhaditya*, *Neecha Bhanga*, *Vipareeta*, and Doshas (*Kemadruma, Kaal Sarp, Guru Chandal, Manglik*)—then cross-references 100-year Vimshottari Antardashas and Jupiter/Saturn Gochara to return exact activation month/year ranges.
- **Current Dasha-Bhukti & Real-Time Gochara:** Tracks running Mahadasha / Antardasha / Pratyantardasha alongside live Saturn, Jupiter, Rahu, and Ketu transits, detecting **Sade Sati**, **Ashtama Sani**, **Ardhashtama Sani**, and **Guru Bala**.
- **Best Time Period Finder (5–10 Yr Zones):** Classifies upcoming Bhukti windows into **Peak Favorable (Green)**, **Moderate (Yellow)**, and **Caution (Red)** zones.
- **Past Event Validation ("Life Audit"):** Identifies 3–5 major historical turning points with an interactive **Yes / Partial / No** validation mechanism and live accuracy percentage tracker.
- **Deep-Dive Life Pillars:** Dedicated Marriage (7th house/lord, Kalatrakaraka, D9, **Double Transit** timing) and Career (10th/6th/11th houses, D10, Job vs. Business suitability score) modules.
- **Daily Panchangam & 36-Point Gun Milan:** Tithi, Nakshatra, Yoga, Karana, Sunrise/Sunset, Rahu Kalam, plus Ashtakoota matchmaking with Nadi/Bhakoot/Manglik/Rajju Dosha checks.
- **Anti-Hallucination AI Astrologer Chat:** Injects only pre-computed MongoDB JSON into Gemini or OpenAI (with a keyless deterministic fallback) so the AI never invents placements or dates.

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Frontend** | React 18 (Vite), Tailwind CSS, Lucide Icons |
| **Backend** | Node.js (>= 18.18), Express.js, Zod, Helmet, Pino |
| **Database** | MongoDB, Mongoose |
| **Auth** | JWT Access + Rotating Refresh Tokens, `bcryptjs` |
| **Ephemeris** | Swiss Ephemeris (`swisseph` native) with `astronomy-engine` fallback (Sidereal Lahiri) |
| **AI Layer** | Google Gemini API / OpenAI API / Deterministic Rule-Based Fallback |

---

## System Architecture Summary

```text
React (Vite + Tailwind) ──► Express REST API (JWT + Zod + Rate Limit)
                                   │
         ┌─────────────────────────┼─────────────────────────┐
         ▼                         ▼                         ▼
   Astro Math Engine         MongoDB (Mongoose)       AI Interpreter
   (Sidereal Lahiri)         - User                   - Strict JSON Context
   - D1 / D9 / D10           - KundliProfile          - Gemini / OpenAI
   - Shadbala & Yogas        - PredictionTimeline     - Rule-based fallback
   - 100yr Vimshottari       - AccuracyFeedback
   - Gochara & Matchmaking   - ChatHistory
```

For the full schema design, Yoga rules, and phase-by-phase blueprint, see [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

---

## Environment Variables

Copy `backend/.env.example` to `backend/.env` and `frontend/.env.example` to `frontend/.env`:

### `backend/.env.example`
```env
NODE_ENV=development
PORT=5000
MONGODB_URI=mongodb://127.0.0.1:27017/vedic_astro
CORS_ORIGIN=http://localhost:5173

JWT_ACCESS_SECRET=replace_with_32_char_random_access_secret
JWT_REFRESH_SECRET=replace_with_32_char_random_refresh_secret
JWT_ACCESS_EXPIRES_IN=15m
JWT_REFRESH_EXPIRES_IN=7d

# Ephemeris driver: auto | swisseph | astronomy
EPHEMERIS_DRIVER=auto

# AI Provider: auto | gemini | openai | rule-based
AI_PROVIDER=auto
GEMINI_API_KEY=
GEMINI_MODEL=gemini-2.5-flash
OPENAI_API_KEY=
OPENAI_MODEL=gpt-4o-mini

GEOCODE_USER_AGENT=VedicAstroPro/1.0 (contact@vedicastro.local)
```

### `frontend/.env.example`
```env
VITE_API_BASE_URL=/api
```

---

## Local Setup & Installation

### Prerequisites
- **Node.js** `>= 18.18`
- **MongoDB** running locally (`mongodb://127.0.0.1:27017`) or MongoDB Atlas URI

### 1. Backend Setup
```bash
cd backend
cp .env.example .env
npm install
npm run smoke   # Verifies ephemeris, Yogas, Dasha, Panchangam & Matchmaking
npm test        # Runs Jest unit & API test suites
npm run dev     # Starts API on http://localhost:5000
```

### 2. Frontend Setup
```bash
cd frontend
cp .env.example .env
npm install
npm run dev     # Starts Vite dev server on http://localhost:5173
```

---

## API Endpoints Overview

| Method & Path | Auth | Description |
| :--- | :---: | :--- |
| `GET /api/health` | Public | Health check & active ephemeris driver |
| `POST /api/auth/register` | Public | Create account & issue JWT access/refresh pair |
| `POST /api/auth/login` | Public | Authenticate & issue JWT tokens |
| `POST /api/auth/refresh` | Public | Rotate refresh token & issue new access token |
| `GET /api/auth/me` | JWT | Current authenticated user |
| `GET /api/geocode/search?q=` | Public | Birthplace search with Lat, Lon & IANA Timezone |
| `POST /api/kundli` | JWT | Compute D1/D9/D10, Shadbala, Yogas, Dasha & Predictions |
| `GET /api/kundli` | JWT | List user's saved Kundli profiles |
| `GET /api/kundli/:id` | JWT | Retrieve full Kundli profile |
| `PUT /api/kundli/:id` | JWT | Edit birth details; recalculates the whole chart. If date, time or place changed, Life Audit answers and chat history are reset |
| `DELETE /api/kundli/:id` | JWT | Delete profile & linked predictions/feedback/chats (promotes another chart to primary if needed) |
| `GET /api/predictions/:profileId` | JWT | Current Dasha, Gochara, 10-yr Zones, Past Audit & Pillars |
| `POST /api/feedback` | JWT | Submit Yes / Partial / No accuracy feedback for Past Audit |
| `GET /api/feedback/:profileId` | JWT | Retrieve feedback items & accuracy percentage |
| `GET /api/panchangam` | Public | Daily Panchangam (`date`, `lat`, `lon`, `tz`) |
| `POST /api/matchmaking` | JWT | 36-point Ashtakoota Gun Milan & Dosha check |
| `GET /api/ai/chat/:profileId` | JWT | Retrieve AI Astrologer chat history |
| `POST /api/ai/chat/:profileId` | JWT | Ask context-grounded question against MongoDB JSON |

---

## Roadmap

- [ ] **Ashtakavarga (Bhinna & Sarvashtakavarga):** Bindu-weighted transit scoring alongside Gochara weights.
- [ ] **Prashna (Horary) & Muhurta Finder:** Electional astrology window scanner for business launches and weddings.
- [ ] **PDF Report Export:** Printable multi-page Kundli + 10-Year Zone + Yoga Activation dossier.
- [ ] **Birth Time Rectification (BTR):** Semi-automated Lagna degree refinement powered by Past Life Audit Yes/No history.


## Security

See [SECURITY.md](SECURITY.md) for the security model, deployment checklist, maintenance plan and incident response, and [PRIVACY.md](PRIVACY.md) for the privacy policy draft.


## Troubleshooting: backend slow to connect

The API starts listening immediately and connects to MongoDB in the background. Watch the backend terminal:

- `[server] ... listening ... (up in N ms, database connecting...)` the server itself is ready.
- `[db] Connected to MongoDB in X.Xs` how long the database took. Over ~5 s means the cluster is far away or DNS is slow.
- `[db] Round-trip to MongoDB: ~N ms` over ~120 ms means every request will feel slow: create the Atlas cluster in a region near you (for India: AWS Mumbai `ap-south-1`).
- `[db] Connection attempt N failed ...` followed by a `[hint]` line explains the usual causes (IP not allowed in Atlas Network Access, wrong password, placeholder host, VPN). It keeps retrying by itself.
- `[slow] METHOD /path took N ms` any request slower than 1.5 s.

Until the database is connected, API calls answer `503 DB_CONNECTING` instantly instead of hanging. If connecting to Atlas is slow on your network, try `MONGO_FAMILY=4` in `backend/.env`.
