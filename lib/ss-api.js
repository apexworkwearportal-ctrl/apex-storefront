// S&S Activewear Canada API client (server only).
//
// Docs: https://api-ca.ssactivewear.com/V2/Default.aspx
//   Auth: HTTP Basic, username = account number, password = API key.
//   Limit: 60 requests per minute (header X-Rate-Limit-Remaining).
//   Images: relative paths such as "Images/Color/17130_f_fm.jpg", served from
//   https://cdn.ssactivewear.com/ ("_fm" medium, "_fl" large, "_fs" small);
//   www.ssactivewear.com/Images/... redirects there.
//
// Credentials: saved in Admin → Settings (encrypted; lib/ss-store.js getSsCredentials), with the
// SS_ACCOUNT_NUMBER / SS_API_KEY environment variables as a fallback. Optional SS_API_BASE.
//
// Catalog reads are cached in memory. Orders are placed only by placeSsOrder(), which is
// called only from the admin "Order blanks from S&S" button (see app/api/admin/orders/submit-ss).

const DEFAULT_BASE = "https://api-ca.ssactivewear.com/v2";
const IMAGE_BASE = "https://cdn.ssactivewear.com/";
const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;

const memory = globalThis.__apexSsCache || (globalThis.__apexSsCache = {
  entries: new Map(), // key -> { value, at }
  inflight: new Map(),
});

const CREDENTIALS_TTL_MS = 60 * 1000;

/** Current API settings: { account, apiKey, base, configured, source }. */
export async function ssConfig() {
  const base = (process.env.SS_API_BASE || DEFAULT_BASE).trim().replace(/\/+$/, "");
  const hit = memory.credentials;
  let creds = hit && Date.now() - hit.at < CREDENTIALS_TTL_MS ? hit.value : null;
  if (!creds) {
    const { getSsCredentials } = await import("@/lib/ss-store");
    creds = await getSsCredentials();
    memory.credentials = { value: creds, at: Date.now() };
  }
  return { account: creds.account, apiKey: creds.apiKey, base, configured: Boolean(creds.account && creds.apiKey), source: creds.source };
}

/** Forget cached keys and catalogue data (after the keys change: prices are per account). */
export function resetSsApiCache() {
  memory.credentials = null;
  memory.entries.clear();
}

export class SsApiError extends Error {
  constructor(message, status = 502, details = null) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

async function authHeader() {
  const { account, apiKey, configured } = await ssConfig();
  if (!configured) {
    throw new SsApiError("S&S API is not set up. Add the S&S account number and API key in Admin → Settings.", 503);
  }
  return `Basic ${Buffer.from(`${account}:${apiKey}`).toString("base64")}`;
}

async function ssRequest(path, { method = "GET", query = null, body = null } = {}) {
  const { base } = await ssConfig();
  const url = new URL(`${base}/${path.replace(/^\/+/, "")}`);
  for (const [k, v] of Object.entries(query || {})) {
    if (v !== undefined && v !== null && v !== "") url.searchParams.set(k, String(v));
  }
  if (!url.searchParams.has("mediatype")) url.searchParams.set("mediatype", "json");

  const res = await fetch(url, {
    method,
    headers: {
      Authorization: await authHeader(),
      Accept: "application/json",
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
  });

  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = null; }

  if (res.status === 404 && method === "GET") return [];
  if (!res.ok) {
    const msg = data?.errors?.map((e) => e.message).filter(Boolean).join(" ") || data?.message || `S&S API request failed (${res.status}).`;
    if (res.status === 401 || res.status === 403) throw new SsApiError("S&S rejected the account number / API key.", 502);
    if (res.status === 429) throw new SsApiError("S&S rate limit reached (60 requests a minute). Try again in a minute.", 429);
    throw new SsApiError(msg, res.status >= 500 ? 502 : res.status, data?.errors || null);
  }
  return data;
}

async function cached(key, ttl, fn) {
  const hit = memory.entries.get(key);
  if (hit && Date.now() - hit.at < ttl) return hit.value;
  if (memory.inflight.has(key)) return memory.inflight.get(key);
  const p = fn()
    .then((value) => { memory.entries.set(key, { value, at: Date.now() }); return value; })
    .finally(() => memory.inflight.delete(key));
  memory.inflight.set(key, p);
  return p;
}

/** Full image URL for an S&S relative image path. size: "fl" (large) | "fm" | "fs". */
export function ssImageUrl(path, size = "fl") {
  if (!path) return "";
  if (/^https?:\/\//i.test(path)) return path;
  const withSize = String(path).replace(/_f[lms](\.\w+)$/i, `_${size}$1`);
  return `${IMAGE_BASE}${withSize.replace(/^\/+/, "")}`;
}

/** Every style (cached for a day). */
export function getSsStyles() {
  return cached("styles", DAY_MS, async () => {
    const list = await ssRequest("styles/");
    return Array.isArray(list) ? list : [];
  });
}

export function getSsCategories() {
  return cached("categories", DAY_MS, async () => {
    const list = await ssRequest("categories/");
    return Array.isArray(list) ? list : [];
  });
}

export function getSsBrands() {
  return cached("brands", DAY_MS, async () => {
    const list = await ssRequest("Brands/");
    return Array.isArray(list) ? list : [];
  });
}

/** All SKUs (colour × size, with prices and images) for one style. Cached for an hour. */
export function getSsStyleProducts(styleId) {
  const id = parseInt(styleId, 10);
  if (!Number.isFinite(id)) throw new SsApiError("Invalid style.", 400);
  return cached(`products:${id}`, HOUR_MS, async () => {
    const list = await ssRequest("products/", { query: { styleid: id } });
    return Array.isArray(list) ? list : [];
  });
}

/**
 * Price summary for several styles in ONE request (fields trimmed), for the browse grid.
 * Returns { [styleID]: { minCost, maxCost, colors, sizes } }.
 */
export async function getSsStylePriceSummaries(styleIds) {
  const ids = [...new Set(styleIds.map((x) => parseInt(x, 10)).filter(Number.isFinite))];
  const out = {};
  const missing = [];
  for (const id of ids) {
    const hit = memory.entries.get(`summary:${id}`);
    if (hit && Date.now() - hit.at < HOUR_MS) out[id] = hit.value;
    else missing.push(id);
  }
  if (missing.length) {
    const rows = await ssRequest("products/", {
      query: { styleid: missing.join(","), fields: "styleID,customerPrice,colorName,sizeName" },
    });
    const acc = {};
    for (const r of Array.isArray(rows) ? rows : []) {
      const a = (acc[r.styleID] ||= { minCost: Infinity, maxCost: 0, colors: new Set(), sizes: new Set() });
      const cost = Number(r.customerPrice);
      if (Number.isFinite(cost) && cost > 0) {
        a.minCost = Math.min(a.minCost, cost);
        a.maxCost = Math.max(a.maxCost, cost);
      }
      if (r.colorName) a.colors.add(r.colorName);
      if (r.sizeName) a.sizes.add(r.sizeName);
    }
    for (const id of missing) {
      const a = acc[id];
      const value = a
        ? { minCost: a.minCost === Infinity ? null : a.minCost, maxCost: a.maxCost || null, colors: a.colors.size, sizes: a.sizes.size }
        : { minCost: null, maxCost: null, colors: 0, sizes: 0 };
      memory.entries.set(`summary:${id}`, { value, at: Date.now() });
      out[id] = value;
    }
  }
  return out;
}

/** Sizing chart rows for a style. */
export function getSsSpecs(styleId) {
  const id = parseInt(styleId, 10);
  return cached(`specs:${id}`, DAY_MS, async () => {
    // The specs endpoint filters on `style` (it ignores `styleid` and returns every style's specs).
    const list = await ssRequest("specs/", { query: { style: id } });
    return Array.isArray(list) ? list.filter((s) => Number(s.styleID) === id) : [];
  });
}

/**
 * Place an order with S&S. `testOrder: true` makes S&S create and immediately cancel it.
 * Only called from the admin order submission route.
 */
export async function placeSsOrder(body) {
  const result = await ssRequest("orders/", { method: "POST", body });
  return Array.isArray(result) ? result : result ? [result] : [];
}
