/**
 * middleware/perfMonitor.js — Request & MongoDB query performance telemetry.
 *
 * Uses AsyncLocalStorage to track DB query counts, DB round-trip duration,
 * cache hit/miss counters, and total request latency per HTTP request.
 * Never logs query strings, bodies, tokens, or PII.
 */
const { AsyncLocalStorage } = require('async_hooks');

const als = new AsyncLocalStorage();

const SLOW_REQUEST_MS = Number(process.env.PERF_SLOW_REQUEST_MS || 1000);
const SLOW_QUERY_MS = Number(process.env.PERF_SLOW_QUERY_MS || 150);
const HISTORY_LIMIT = 200;

const metrics = {
  totalRequests: 0,
  slowRequests: 0,
  totalDbQueries: 0,
  slowDbQueries: 0,
  cacheHits: 0,
  cacheMisses: 0,
  recent: [], // rolling window of { method, path, status, totalMs, dbQueries, dbMs, cacheHits, cacheMisses, ts }
};

function currentStore() {
  return als.getStore() || null;
}

/** Record a completed database command/query duration inside the active request context. */
function recordDbOp(label, durationMs) {
  metrics.totalDbQueries += 1;
  if (durationMs >= SLOW_QUERY_MS) {
    metrics.slowDbQueries += 1;
    if (process.env.NODE_ENV !== 'test') {
      // eslint-disable-next-line no-console
      console.warn(`[db:slow] ${label} took ${Math.round(durationMs)} ms`);
    }
  }
  const store = currentStore();
  if (store) {
    store.dbQueries += 1;
    store.dbMs += durationMs;
  }
}

/** Record a cache lookup outcome (hit or miss) inside the active request context. */
function recordCacheAccess(hit) {
  if (hit) metrics.cacheHits += 1;
  else metrics.cacheMisses += 1;
  const store = currentStore();
  if (store) {
    if (hit) store.cacheHits += 1;
    else store.cacheMisses += 1;
  }
}

/** Normalize dynamic Mongo ObjectIds in route paths for clean aggregation. */
function normalizePath(path) {
  return String(path || '/').replace(/\/[a-f0-9]{24}(?=\/|$)/gi, '/:id');
}

function perfMiddleware(req, res, next) {
  const ctx = {
    t0: process.hrtime.bigint(),
    dbQueries: 0,
    dbMs: 0,
    cacheHits: 0,
    cacheMisses: 0,
  };

  // Inject Server-Timing header right before headers are flushed.
  const origWriteHead = res.writeHead;
  res.writeHead = function writeHeadWithTiming(...args) {
    if (!res.headersSent) {
      const totalMs = Number(process.hrtime.bigint() - ctx.t0) / 1e6;
      const parts = [
        `total;dur=${totalMs.toFixed(1)}`,
        `db;dur=${ctx.dbMs.toFixed(1)}`,
      ];
      res.setHeader('Server-Timing', parts.join(', '));
      res.setHeader('X-DB-Queries', String(ctx.dbQueries));
      res.setHeader('X-Cache-Hits', String(ctx.cacheHits));
    }
    return origWriteHead.apply(this, args);
  };

  res.on('finish', () => {
    const totalMs = Number(process.hrtime.bigint() - ctx.t0) / 1e6;
    metrics.totalRequests += 1;
    if (totalMs >= SLOW_REQUEST_MS) {
      metrics.slowRequests += 1;
      if (process.env.NODE_ENV !== 'test') {
        // eslint-disable-next-line no-console
        console.warn(
          `[slow] ${req.method} ${req.path} took ${Math.round(totalMs)} ms `
          + `(status=${res.statusCode}, db=${ctx.dbQueries} queries / ${Math.round(ctx.dbMs)} ms, `
          + `cache=${ctx.cacheHits}h/${ctx.cacheMisses}m)`
        );
      }
    }
    if (metrics.recent.length >= HISTORY_LIMIT) metrics.recent.shift();
    metrics.recent.push({
      method: req.method,
      path: normalizePath(req.path),
      status: res.statusCode,
      totalMs: Math.round(totalMs * 10) / 10,
      dbQueries: ctx.dbQueries,
      dbMs: Math.round(ctx.dbMs * 10) / 10,
      cacheHits: ctx.cacheHits,
      cacheMisses: ctx.cacheMisses,
      ts: Date.now(),
    });
  });

  return als.run(ctx, next);
}

function getPerfSummary() {
  const byRoute = {};
  for (const r of metrics.recent) {
    const key = `${r.method} ${r.path}`;
    if (!byRoute[key]) byRoute[key] = { count: 0, sumMs: 0, maxMs: 0, sumDbQueries: 0, sumDbMs: 0 };
    const s = byRoute[key];
    s.count += 1;
    s.sumMs += r.totalMs;
    if (r.totalMs > s.maxMs) s.maxMs = r.totalMs;
    s.sumDbQueries += r.dbQueries;
    s.sumDbMs += r.dbMs;
  }
  const routes = Object.fromEntries(
    Object.entries(byRoute).map(([k, s]) => [
      k,
      {
        count: s.count,
        avgMs: Math.round((s.sumMs / s.count) * 10) / 10,
        maxMs: Math.round(s.maxMs * 10) / 10,
        avgDbQueries: Math.round((s.sumDbQueries / s.count) * 100) / 100,
        avgDbMs: Math.round((s.sumDbMs / s.count) * 10) / 10,
      },
    ])
  );
  const cacheTotal = metrics.cacheHits + metrics.cacheMisses;
  return {
    totalRequests: metrics.totalRequests,
    slowRequests: metrics.slowRequests,
    totalDbQueries: metrics.totalDbQueries,
    slowDbQueries: metrics.slowDbQueries,
    cacheHitRate: cacheTotal ? Math.round((metrics.cacheHits / cacheTotal) * 1000) / 10 : 0,
    routes,
  };
}

module.exports = {
  perfMiddleware,
  recordDbOp,
  recordCacheAccess,
  getPerfSummary,
};
