// A simple in-memory rate limiter (fixed window per key).
// Good enough to stop one visitor from hammering a route, but each server instance (each Vercel
// function instance) keeps its own counts and loses them on a cold start. A shared limiter such as
// Vercel KV / Upstash Redis (@upstash/ratelimit) is better when traffic grows.

/** limiter.hit(key, cost = 1) → { ok, remaining, retryAfterSec } (cost: e.g. bytes for a byte budget). */
export function createRateLimiter({ limit, windowMs, now = () => Date.now(), maxKeys = 10000 }) {
  const hits = new Map(); // key → { count, resetAt }
  return {
    hit(key, cost = 1) {
      const t = now();
      const k = String(key || "unknown");
      let e = hits.get(k);
      if (!e || e.resetAt <= t) {
        if (hits.size >= maxKeys) {
          for (const [kk, v] of hits) if (v.resetAt <= t) hits.delete(kk);
          if (hits.size >= maxKeys) hits.delete(hits.keys().next().value);
        }
        e = { count: 0, resetAt: t + windowMs };
        hits.set(k, e);
      }
      e.count += Math.max(0, Number(cost) || 0);
      const ok = e.count <= limit;
      return { ok, remaining: Math.max(0, limit - e.count), retryAfterSec: ok ? 0 : Math.ceil((e.resetAt - t) / 1000) };
    },
    reset() { hits.clear(); },
  };
}

/**
 * The visitor's IP. On Vercel, x-real-ip / x-forwarded-for are set by the platform (a client can't
 * choose them); elsewhere they may be missing ("unknown" then shares one bucket).
 */
export function clientIp(request) {
  const h = request?.headers;
  const real = (h?.get?.("x-real-ip") || "").trim();
  const fwd = ((h?.get?.("x-forwarded-for") || "").split(",")[0] || "").trim();
  return (real || fwd || "unknown").slice(0, 64);
}
