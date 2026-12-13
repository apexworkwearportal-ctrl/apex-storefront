// Tags for the site's shared cache (Next.js data cache: on disk with `next start`, shared between
// servers on Vercel). Pages that used tagged data are thrown away with it, see lib/site-refresh.js.
//
//   prices    SinaLite supplier prices (one per product + option combination). Cleared by the daily
//             SinaLite check, never by time, so every page and /api/price show the same number.
//   catalog   SinaLite option lists per product (cleared daily with prices).
//   pricing   Markup / sale context per product (product, category and site-wide settings). Cleared
//             whenever an admin changes a product, category or pricing setting.
export const TAGS = {
  prices: "sinalite-prices",
  priceOf: (id) => `sinalite-price-${id}`,
  catalog: "sinalite-catalog",
  catalogOf: (id) => `sinalite-catalog-${id}`,
  pricing: "pricing-context",
  pricingOf: (id) => `pricing-context-${id}`,
};

/**
 * `fn` cached in the shared data cache under `key`, kept until one of `tags` is cleared (never
 * expires by time). Outside a Next.js server (scripts) it just calls `fn`. Errors are not cached.
 */
export async function sharedCache(fn, key, tags, ...args) {
  let cachedFn;
  try {
    const { unstable_cache } = await import("next/cache");
    cachedFn = unstable_cache(fn, key, { tags, revalidate: false });
  } catch {
    return fn(...args);
  }
  try {
    return await cachedFn(...args);
  } catch (e) {
    // Called outside a request (e.g. a CLI script): no cache available.
    if (/incrementalCache|Invariant|outside a request/i.test(String(e?.message))) return fn(...args);
    throw e;
  }
}
