/**
 * utils/cache.js — Bounded LRU+TTL in-memory cache with in-flight request coalescing.
 *
 * Prevents duplicate concurrent DB queries or heavy astrology calculations for the
 * same key, and serves repeat reads in <1 ms instead of paying a remote Atlas RTT.
 */
const env = require('../config/env');
const { recordCacheAccess } = require('../middleware/perfMonitor');

class TtlCache {
  constructor({ defaultTtlMs = 300_000, maxEntries = 500 } = {}) {
    this.defaultTtlMs = defaultTtlMs;
    this.maxEntries = maxEntries;
    this.store = new Map();
    this.inflight = new Map();
  }

  isEnabled() {
    return env.NODE_ENV !== 'test' || process.env.ASTRO_CACHE_TEST === '1';
  }

  get(key) {
    if (!this.isEnabled()) return undefined;
    const entry = this.store.get(key);
    if (!entry) {
      recordCacheAccess(false);
      return undefined;
    }
    if (entry.exp <= Date.now()) {
      this.store.delete(key);
      recordCacheAccess(false);
      return undefined;
    }
    // Touch for LRU ordering
    this.store.delete(key);
    this.store.set(key, entry);
    recordCacheAccess(true);
    return entry.val;
  }

  set(key, val, ttlMs = this.defaultTtlMs) {
    if (!this.isEnabled() || ttlMs <= 0) return val;
    if (this.store.has(key)) this.store.delete(key);
    while (this.store.size >= this.maxEntries) {
      const oldest = this.store.keys().next().value;
      if (oldest === undefined) break;
      this.store.delete(oldest);
    }
    this.store.set(key, { val, exp: Date.now() + ttlMs });
    return val;
  }

  del(key) {
    this.store.delete(key);
  }

  delPrefix(prefix) {
    for (const k of this.store.keys()) {
      if (k.startsWith(prefix)) this.store.delete(k);
    }
  }

  clear() {
    this.store.clear();
    this.inflight.clear();
  }

  /**
   * Returns cached value or invokes `loader()`, coalescing concurrent calls
   * for the same key into a single shared Promise.
   */
  async getOrLoad(key, loader, ttlMs = this.defaultTtlMs) {
    const cached = this.get(key);
    if (cached !== undefined) return cached;

    if (this.isEnabled() && this.inflight.has(key)) {
      return this.inflight.get(key);
    }

    const p = Promise.resolve()
      .then(loader)
      .then((val) => {
        if (val !== null && val !== undefined) {
          this.set(key, val, ttlMs);
        }
        return val;
      })
      .finally(() => {
        this.inflight.delete(key);
      });

    if (this.isEnabled()) this.inflight.set(key, p);
    return p;
  }
}

module.exports = { TtlCache };
