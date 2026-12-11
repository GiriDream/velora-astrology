/**
 * app.js — Express application setup (separated from server.js for Supertest)
 */
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');
const rateLimit = require('express-rate-limit');
const pinoHttp = require('pino-http');
const cookieParser = require('cookie-parser');
const mongoSanitize = require('express-mongo-sanitize');
const env = require('./config/env');
const { createEphemeris } = require('./astro/ephemeris');
const { perfMiddleware, getPerfSummary } = require('./middleware/perfMonitor');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');

const authRoutes = require('./routes/auth');
const geocodeRoutes = require('./routes/geocode');
const kundliRoutes = require('./routes/kundli');
const predictionRoutes = require('./routes/predictions');
const feedbackRoutes = require('./routes/feedback');
const panchangamRoutes = require('./routes/panchangam');
const matchmakingRoutes = require('./routes/matchmaking');
const aiRoutes = require('./routes/ai');
const adminRoutes = require('./routes/admin');

const app = express();

// Number of trusted reverse proxies (needed for correct client IP in rate limiting and for req.secure).
app.set('trust proxy', env.TRUST_PROXY);

// --- Enforce HTTPS in production (the proxy/CDN should also redirect HTTP -> HTTPS) ---
// We never build a redirect from the Host header (open-redirect/host-header injection);
// a redirect is issued only to the explicitly configured PUBLIC_API_HOST.
if (env.NODE_ENV === 'production' && env.FORCE_HTTPS === 'true') {
  app.use((req, res, next) => {
    if (req.secure || req.path === '/api/health') return next();
    if (env.PUBLIC_API_HOST) return res.redirect(308, `https://${env.PUBLIC_API_HOST}${req.originalUrl}`);
    return res.status(403).json({ error: 'HTTPS required' });
  });
}

// Request + DB query performance telemetry (path only, never query strings or bodies).
app.use(perfMiddleware);

app.use(compression({ threshold: 1024 }));

app.use(helmet({
  // This is a JSON API: nothing should be rendered, framed or loaded from it.
  contentSecurityPolicy: {
    useDefaults: false,
    directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"], baseUri: ["'none'"], formAction: ["'none'"] },
  },
  hsts: env.NODE_ENV === 'production' ? { maxAge: 31536000, includeSubDomains: true, preload: false } : false,
  referrerPolicy: { policy: 'no-referrer' },
  frameguard: { action: 'deny' },
}));

app.use(cors({
  origin: (origin, cb) => cb(null, !origin || env.CORS_ORIGINS.includes(origin)),
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
  maxAge: 600,
}));

app.use(express.json({ limit: '100kb' }));
app.use(cookieParser());
// Strip any `$`/`.` keys from body, query and params (NoSQL operator injection).
app.use(mongoSanitize());

if (env.NODE_ENV !== 'test') {
  app.use(pinoHttp({
    level: env.NODE_ENV === 'production' ? 'info' : 'warn',
    // Never log credentials, cookies or query strings (birth details / places can appear in them).
    redact: ['req.headers.authorization', 'req.headers.cookie', 'res.headers["set-cookie"]'],
    serializers: {
      req: (req) => ({ id: req.id, method: req.method, url: String(req.url).split('?')[0] }),
    },
  }));
  app.use('/api/', rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 300,
    standardHeaders: true,
    legacyHeaders: false,
  }));
}

// While the database is (re)connecting, answer immediately instead of letting requests hang.
if (env.NODE_ENV !== 'test') {
  // eslint-disable-next-line global-require
  const { isReady } = require('./config/db');
  app.use('/api', (req, res, next) => {
    if (req.path === '/health' || isReady()) return next();
    res.set('Retry-After', '3');
    return res.status(503).json({ error: 'The server is still connecting to the database. Please try again in a few seconds.', code: 'DB_CONNECTING' });
  });
}

app.get('/api/health', (_req, res) => {
  const eph = createEphemeris({ driver: env.EPHEMERIS_DRIVER });
  const db = require('./config/db'); // eslint-disable-line global-require
  res.json({
    status: 'ok',
    service: 'vedic-astro-backend',
    ephemerisDriver: eph.driver,
    database: db.state(),
    dbDiagnostics: db.getDbDiagnostics ? db.getDbDiagnostics() : undefined,
    isFallbackDriver: eph.isFallback,
    performance: env.NODE_ENV !== 'test' ? getPerfSummary() : undefined,
    timestamp: new Date().toISOString(),
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/geocode', geocodeRoutes);
app.use('/api/kundli', kundliRoutes);
app.use('/api/predictions', predictionRoutes);
app.use('/api/horoscope', require('./routes/horoscope'));
app.use('/api/forecast', require('./routes/forecast'));
app.use('/api/transits', require('./routes/transits'));
app.use('/api/report', require('./routes/report'));
app.use('/api/feedback', feedbackRoutes);
app.use('/api/panchangam', panchangamRoutes);
app.use('/api/matchmaking', matchmakingRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/admin', adminRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;
