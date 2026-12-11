/**
 * config/db.js: MongoDB connection manager via Mongoose.
 *
 * The HTTP server starts listening immediately; the database connects in the background and retries with a
 * short back-off, so the frontend never sees "connection refused" while a (possibly far-away) Atlas cluster
 * is still being reached. Requests that arrive before the database is ready get a quick 503 (see app.js).
 */
const mongoose = require('mongoose');
const env = require('./env');
const { recordDbOp } = require('../middleware/perfMonitor');

let connecting = null;
let commandListenersAttached = false;
let lastMeasuredRttMs = null;

const IGNORED_COMMANDS = new Set(['hello', 'ismaster', 'isMaster', 'ping', 'saslStart', 'saslContinue', 'endSessions', 'buildInfo', 'getLastError']);

const state = () => ({ 0: 'disconnected', 1: 'connected', 2: 'connecting', 3: 'disconnecting' }[mongoose.connection.readyState] || 'unknown');
const isReady = () => mongoose.connection.readyState === 1;

function connectOptions() {
  const opts = {
    serverSelectionTimeoutMS: 15000,
    connectTimeoutMS: 15000,
    socketTimeoutMS: 45000,
    heartbeatFrequencyMS: 10000,
    // Keep warm connections ready in the pool and cap idle churn against remote Atlas clusters.
    minPoolSize: 4,
    maxPoolSize: 15,
    maxIdleTimeMS: 60000,
    // Compress large BSON payloads (Kundli charts & timelines) over high-RTT WAN links.
    compressors: ['zlib'],
    retryReads: true,
    retryWrites: true,
    // Enable driver command monitoring so every MongoDB query round-trip is timed accurately.
    monitorCommands: true,
  };
  if (env.MONGO_FAMILY === 4 || env.MONGO_FAMILY === 6) opts.family = env.MONGO_FAMILY;
  return opts;
}

function attachCommandMonitor() {
  if (commandListenersAttached) return;
  const client = typeof mongoose.connection.getClient === 'function' ? mongoose.connection.getClient() : null;
  if (!client || typeof client.on !== 'function') return;
  commandListenersAttached = true;

  const inflight = new Map();
  client.on('commandStarted', (ev) => {
    if (IGNORED_COMMANDS.has(ev.commandName)) return;
    const col = ev.command?.[ev.commandName] || ev.command?.collection || '';
    const target = typeof col === 'string' && col ? `${ev.commandName} ${col}` : ev.commandName;
    inflight.set(ev.requestId, target);
  });
  client.on('commandSucceeded', (ev) => {
    const label = inflight.get(ev.requestId);
    if (!label) return;
    inflight.delete(ev.requestId);
    recordDbOp(label, Number(ev.duration) || 0);
  });
  client.on('commandFailed', (ev) => {
    const label = inflight.get(ev.requestId);
    if (!label) return;
    inflight.delete(ev.requestId);
    recordDbOp(`${label} [FAILED]`, Number(ev.duration) || 0);
  });
}

function hintFor(err) {
  const m = String(err.message || '');
  if (/ENOTFOUND|querySrv|ETIMEOUT.*srv/i.test(m)) return 'DNS could not resolve the Atlas host. Check the cluster host in MONGODB_URI (no "xxxxx" placeholder), your internet/VPN, or try MONGO_FAMILY=4.';
  if (/ECONNREFUSED/.test(m) && m.includes('27017')) return 'MongoDB is not running on 127.0.0.1:27017. Start it, or run: mongod --dbpath ../.mongo-data --port 27017';
  if (/Authentication failed|bad auth/i.test(m)) return 'Atlas rejected the username or password in MONGODB_URI.';
  if (/Server selection timed out|ReplicaSetNoPrimary|ETIMEDOUT/i.test(m)) return 'Atlas is unreachable. Add your current IP in Atlas > Network Access, and check VPN/firewall (try MONGO_FAMILY=4).';
  return null;
}

/** Resolves once the first connection succeeds. Retries forever in the background. */
function startConnecting(uri) {
  if (connecting) return connecting;
  mongoose.set('strictQuery', true);
  // Defense in depth vs NoSQL injection: any $-operator inside a query filter value is treated as a literal.
  mongoose.set('sanitizeFilter', true);

  const t0 = Date.now();
  connecting = (async () => {
    for (let attempt = 1; ; attempt += 1) {
      try {
        // eslint-disable-next-line no-await-in-loop
        await mongoose.connect(uri, connectOptions());
        attachCommandMonitor();
        const secs = ((Date.now() - t0) / 1000).toFixed(1);
        // eslint-disable-next-line no-console
        console.log(`[db] Connected to MongoDB in ${secs}s${secs > 5 ? ' (slow: see the hint in the README / try an Atlas region near you, e.g. AWS Mumbai)' : ''}`);
        return mongoose.connection;
      } catch (err) {
        const wait = Math.min(2000 * attempt, 10000);
        // eslint-disable-next-line no-console
        console.error(`[db] Connection attempt ${attempt} failed: ${err.message}`);
        const hint = hintFor(err);
        // eslint-disable-next-line no-console
        if (hint) console.error(`[hint] ${hint}`);
        // eslint-disable-next-line no-console
        console.error(`[db] Retrying in ${wait / 1000}s ...`);
        // eslint-disable-next-line no-await-in-loop
        await new Promise((resolve) => { setTimeout(resolve, wait); });
      }
    }
  })();
  return connecting;
}

/** Backwards-compatible blocking connect (scripts and tests). */
async function connectDB(uri) {
  await startConnecting(uri);
  return mongoose.connection;
}

/** Measures one round-trip to MongoDB (ms). Used at startup to explain slow responses. */
async function measureDbLatency() {
  const t0 = process.hrtime.bigint();
  await mongoose.connection.db.command({ ping: 1 });
  lastMeasuredRttMs = Math.round((Number(process.hrtime.bigint() - t0) / 1e6) * 10) / 10;
  return lastMeasuredRttMs;
}

function getDbDiagnostics() {
  return {
    state: state(),
    pool: { minPoolSize: 4, maxPoolSize: 15, compressors: ['zlib'] },
    lastRoundTripMs: lastMeasuredRttMs,
    highLatencyWarning: lastMeasuredRttMs !== null && lastMeasuredRttMs > 120,
  };
}

async function disconnectDB() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}

module.exports = { connectDB, startConnecting, disconnectDB, measureDbLatency, getDbDiagnostics, state, isReady };
