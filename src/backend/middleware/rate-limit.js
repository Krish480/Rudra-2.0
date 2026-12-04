/**
 * Process-Local Rate Limiter — Rudra 2.0
 *
 * IMPORTANT LIMITATIONS:
 * - This is a process-local, in-memory rate limiter.
 * - In a multi-process/multi-instance deployment (e.g., behind a load balancer
 *   with multiple Node.js workers), each process maintains its own independent
 *   state. An attacker distributing requests across processes will NOT be
 *   rate-limited effectively.
 * - For production-grade distributed rate limiting, use an external store
 *   (Redis, Memcached, or a managed rate-limiting service at the
 *   infrastructure/CDN layer).
 * - This limiter provides defense-in-depth at the application level only.
 *
 * Design:
 * - Sliding-window counter using a Map with bounded capacity.
 * - Stale entries are lazily evicted on each check.
 * - If the Map exceeds MAX_KEYS, the oldest entries are evicted to prevent
 *   unbounded memory growth (an attacker cannot exhaust memory by rotating IPs).
 * - Concurrency-safe for single-threaded Node.js (no race conditions since
 *   JS is single-threaded within a process).
 */

const MAX_KEYS = 10000; // Maximum tracked keys across all limiter instances

/**
 * Creates a rate limiter instance with configurable window and max attempts.
 *
 * @param {object} options
 * @param {number} options.windowMs   — Time window in milliseconds
 * @param {number} options.maxAttempts — Maximum requests allowed within the window
 * @returns {{ check: (key: string) => { allowed: boolean, retryAfterMs: number } }}
 */
export function createRateLimiter({ windowMs, maxAttempts }) {
  /** @type {Map<string, { count: number, firstRequestMs: number }>} */
  const store = new Map();

  /**
   * Evict stale entries and enforce bounded memory.
   */
  function evictStale() {
    const now = Date.now();
    for (const [key, entry] of store) {
      if (now - entry.firstRequestMs >= windowMs) {
        store.delete(key);
      }
    }

    // If still over capacity after evicting stale entries, remove oldest entries
    if (store.size > MAX_KEYS) {
      const excess = store.size - MAX_KEYS;
      const iterator = store.keys();
      for (let i = 0; i < excess; i++) {
        const key = iterator.next().value;
        store.delete(key);
      }
    }
  }

  /**
   * Check whether a request identified by `key` is within the rate limit.
   *
   * @param {string} key — Identifier for the requester (e.g., IP or userId)
   * @returns {{ allowed: boolean, retryAfterMs: number }}
   */
  function check(key) {
    const now = Date.now();

    // Lazy eviction on every check
    evictStale();

    const entry = store.get(key);

    if (!entry) {
      store.set(key, { count: 1, firstRequestMs: now });
      return { allowed: true, retryAfterMs: 0 };
    }

    const elapsed = now - entry.firstRequestMs;

    // Window expired — reset
    if (elapsed >= windowMs) {
      store.set(key, { count: 1, firstRequestMs: now });
      return { allowed: true, retryAfterMs: 0 };
    }

    // Within window
    if (entry.count < maxAttempts) {
      entry.count += 1;
      return { allowed: true, retryAfterMs: 0 };
    }

    // Over limit
    const retryAfterMs = windowMs - elapsed;
    return { allowed: false, retryAfterMs };
  }

  return { check };
}

/**
 * Standard 429 response helper.
 * Does NOT reveal internal counters, account existence, or timing details.
 */
export function rateLimitResponse(retryAfterMs) {
  const retryAfterSeconds = Math.ceil(retryAfterMs / 1000);
  return new Response(
    JSON.stringify({ message: "Too many requests. Please try again later." }),
    {
      status: 429,
      headers: {
        "Content-Type": "application/json",
        "Retry-After": String(retryAfterSeconds),
      },
    }
  );
}
