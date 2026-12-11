/**
 * server.js: Production & development HTTP server entrypoint.
 *
 * Order matters for responsiveness: the server starts listening FIRST (so the frontend proxy never gets
 * "connection refused"), the database connects in the background, and CPU-heavy warm-up runs afterwards,
 * gently, so logins and API calls stay quick.
 */
const env = require('./config/env');
const { startConnecting, disconnectDB, measureDbLatency } = require('./config/db');
const app = require('./app');
const { createEphemeris } = require('./astro/ephemeris');
const { warmTransitCache } = require('./astro/transitIntervals');

const bootStart = Date.now();
const eph = createEphemeris({ driver: env.EPHEMERIS_DRIVER });
// eslint-disable-next-line no-console
console.log(`[astro] Ephemeris driver: ${eph.driver}${eph.isFallback ? ' (fallback)' : ' (native)'}`);

const server = app.listen(env.PORT, () => {
  // eslint-disable-next-line no-console
  console.log(`[server] Vedic Astro API listening on http://localhost:${env.PORT} (up in ${Date.now() - bootStart} ms, database connecting...)`);
});

server.on('error', (err) => {
  // eslint-disable-next-line no-console
  console.error(`[startup] Could not start the server: ${err.code === 'EADDRINUSE' ? `port ${env.PORT} is already in use (another backend still running?)` : err.message}`);
  process.exit(1);
});

startConnecting(env.MONGODB_URI).then(async () => {
  try {
    await measureDbLatency(); // first call includes connection warm-up
    const ms = Math.round(await measureDbLatency());
    // eslint-disable-next-line no-console
    console.log(`[db] Round-trip to MongoDB: ~${ms} ms${ms > 120 ? ' (HIGH: every request makes several DB calls. Use an Atlas cluster in a region near you, e.g. AWS Mumbai ap-south-1)' : ''}`);
  } catch {
    /* diagnostic only */
  }

  // Warm the planetary ingress cache gently (yielding between 20-yr blocks) so it never starves requests.
  setTimeout(() => {
    const t0 = Date.now();
    warmTransitCache(eph, 1940, 2120, { pauseMs: 4 })
      .then(() => console.log(`[astro] Transit cache ready (${Math.round((Date.now() - t0) / 100) / 10}s)`)) // eslint-disable-line no-console
      .catch((err) => console.warn('[astro] Transit cache warm-up skipped:', err.message)); // eslint-disable-line no-console
  }, 500);
});

const shutdown = async () => {
  server.close(async () => {
    await disconnectDB();
    process.exit(0);
  });
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
