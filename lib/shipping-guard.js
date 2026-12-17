// Guards in front of live eShipper quotes (server only), so the public shipping endpoint can't be
// used as a free quote service or hammer the store's eShipper account:
//   - a per-visitor (IP) limit on shipping lookups;
//   - a short cache of eShipper's answers for the same parcels and address, so asking again (the
//     cart, then checkout) doesn't call eShipper twice.
// Both live in this server's memory: best effort, per server instance.

const mem = globalThis.__apexShippingGuard || (globalThis.__apexShippingGuard = { hits: new Map(), quotes: new Map() });

// The cart asks once by itself when the address is complete (and again when it or the cart
// changes), on top of the "Calculate Shipping Costs" button: room for both. eShipper answers for
// the same parcels and address are cached (below), so repeat lookups don't reach eShipper.
export const SHIPPING_LOOKUPS_PER_WINDOW = 40;
export const SHIPPING_LOOKUP_WINDOW_MS = 5 * 60 * 1000;
const QUOTE_CACHE_MS = 10 * 60 * 1000;
const MAX_ENTRIES = 2000;

const trim = (map) => {
  if (map.size <= MAX_ENTRIES) return;
  const now = Date.now();
  for (const [k, v] of map) if (v.until <= now) map.delete(k);
  while (map.size > MAX_ENTRIES) map.delete(map.keys().next().value);
};

/** The visitor's IP as the host passes it on, or "unknown". */
export function clientIp(req) {
  const fwd = req.headers.get("x-forwarded-for") || "";
  return (fwd.split(",")[0] || req.headers.get("x-real-ip") || "unknown").trim().slice(0, 64) || "unknown";
}

/** True when this visitor may look up shipping now (counts the lookup). */
export function allowShippingLookup(ip, now = Date.now()) {
  const entry = mem.hits.get(ip);
  if (!entry || entry.until <= now) {
    mem.hits.set(ip, { count: 1, until: now + SHIPPING_LOOKUP_WINDOW_MS });
    trim(mem.hits);
    return true;
  }
  entry.count += 1;
  return entry.count <= SHIPPING_LOOKUPS_PER_WINDOW;
}

/** eShipper's quotes for this key from the last few minutes, or null. */
export function cachedQuotes(key, now = Date.now()) {
  const entry = mem.quotes.get(key);
  if (!entry) return null;
  if (entry.until <= now) {
    mem.quotes.delete(key);
    return null;
  }
  return entry.quotes;
}

export function rememberQuotes(key, quotes, now = Date.now()) {
  mem.quotes.set(key, { quotes, until: now + QUOTE_CACHE_MS });
  trim(mem.quotes);
}

/**
 * The same per-visitor limit for other public lookups (Google address suggestions): true when this
 * visitor may make one more `name` request now (counts it). Each name has its own count.
 */
export function allowLookup(name, ip, max, windowMs, now = Date.now()) {
  if (!mem.limits) mem.limits = new Map();
  const key = `${name}|${ip}`;
  const entry = mem.limits.get(key);
  if (!entry || entry.until <= now) {
    mem.limits.set(key, { count: 1, until: now + windowMs });
    trim(mem.limits);
    return true;
  }
  entry.count += 1;
  return entry.count <= max;
}
