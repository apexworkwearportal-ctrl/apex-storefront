// Google Search Console (server only): how the site does in Google Search (clicks, impressions,
// click rate, average position, top searches and pages), the sitemap status, and whether single
// pages are in Google (URL Inspection). Signs in with the same Google service-account key as
// Google Merchant (Admin → Settings). The service account's email must be a user of the property
// in Search Console (Settings → Users and permissions): "Restricted" is enough to read; sending or
// removing sitemaps (the only two changes this file can make) needs "Full".
//   https://developers.google.com/webmaster-tools/v1/api_reference_index
import { getAccessToken, MerchantApiError } from "@/lib/google-merchant-api";
import { getGoogleConnection } from "@/lib/merchant-store";

const BASE = "https://www.googleapis.com/webmasters/v3";
const SCOPE = "https://www.googleapis.com/auth/webmasters.readonly";
const WRITE_SCOPE = "https://www.googleapis.com/auth/webmasters"; // sitemaps submit/delete only
const INSPECT_URL = "https://searchconsole.googleapis.com/v1/urlInspection/index:inspect";
const TZ = "America/Los_Angeles"; // Search Console reports days in Pacific time

export class SearchConsoleError extends Error {
  constructor(message, status = 500, reason = "") {
    super(message);
    this.status = status;
    this.reason = reason;
  }
}

function explain(status, body, clientEmail, writing = false) {
  const msg = body?.error?.message || "";
  if (writing && status === 403 && !/has not been used|is disabled|SERVICE_DISABLED|accessNotConfigured/i.test(msg)) {
    return new SearchConsoleError(`Google needs "Full" access for the site to send sitemaps. In Search Console → Settings → Users and permissions, change ${clientEmail || "the service account"} from Restricted to Full.`, 403, "needs_full");
  }
  if (/has not been used|is disabled|SERVICE_DISABLED|accessNotConfigured/i.test(msg)) {
    return new SearchConsoleError("The Search Console API isn't turned on for the Google Cloud project of the key. Enable \"Google Search Console API\" in Google Cloud → APIs & Services → Library.", 403, "api_disabled");
  }
  if (status === 403 || /sufficient permission|not have permission/i.test(msg)) {
    return new SearchConsoleError(`Search Console hasn't given the site's Google account access to this property. In Search Console → Settings → Users and permissions, add ${clientEmail || "the service account's email"} (Restricted is enough).`, 403, "permission");
  }
  if (status === 404) return new SearchConsoleError("Search Console doesn't know this property. Check the property name.", 404, "not_found");
  if (status === 429) {
    return /per day|perday|daily/i.test(msg)
      ? new SearchConsoleError("Google's daily Search Console limit was reached. The rest are checked tomorrow.", 429, "rate_limit_day")
      : new SearchConsoleError("Google's per-minute Search Console limit was reached. Try again in a minute.", 429, "rate_limit");
  }
  if (status === 401) return new SearchConsoleError("Google rejected the sign-in. Re-upload the key in Admin → Settings.", 401, "auth");
  return new SearchConsoleError(msg ? `Search Console: ${msg.slice(0, 200)}` : `Search Console returned an error (${status}).`, status, "other");
}

export async function searchConsoleConnection() {
  return connection();
}

async function connection() {
  const conn = await getGoogleConnection();
  if (!conn?.serviceAccount?.private_key) {
    throw new SearchConsoleError("The site's Google key isn't saved yet. Upload it in Admin → Settings (the same key Google Merchant uses).", 400, "no_key");
  }
  return conn;
}

async function send(conn, url, { method = "GET", body, scope = SCOPE } = {}) {
  let token;
  try {
    token = await getAccessToken(conn.serviceAccount, scope);
  } catch (e) {
    throw e instanceof MerchantApiError ? new SearchConsoleError(e.message, e.status, e.reason) : e;
  }
  let res;
  try {
    res = await fetch(url, {
      method,
      headers: { Authorization: `Bearer ${token}`, Accept: "application/json", ...(body ? { "Content-Type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      cache: "no-store",
      signal: AbortSignal.timeout(30_000),
    });
  } catch {
    throw new SearchConsoleError("Couldn't reach Google Search Console.", 504, "network");
  }
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw explain(res.status, json, conn.clientEmail || conn.serviceAccount?.client_email, scope === WRITE_SCOPE);
  return json;
}

// Reads: GET, plus the searchAnalytics "query" POST (a report request that changes nothing).
async function request(conn, path, body) {
  if (body && !/\/searchAnalytics\/query$/.test(path)) throw new SearchConsoleError("Only read requests are allowed.", 500, "read_only");
  return send(conn, `${BASE}${path}`, { method: body ? "POST" : "GET", body });
}

const site = (property) => `/sites/${encodeURIComponent(property)}`;

/** Properties the service account can read: [{ siteUrl, permissionLevel }]. */
export async function listSearchConsoleSites() {
  const conn = await connection();
  const json = await request(conn, "/sites");
  return {
    clientEmail: conn.clientEmail || conn.serviceAccount.client_email,
    sites: (json.siteEntry || []).filter((s) => s.permissionLevel !== "siteUnverifiedUser").map((s) => ({ siteUrl: s.siteUrl, permissionLevel: s.permissionLevel })),
  };
}

const dayKey = (ms) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(ms));
function shiftDay(key, days) {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

const totals = (rows) => {
  const clicks = rows.reduce((n, r) => n + (r.clicks || 0), 0);
  const impressions = rows.reduce((n, r) => n + (r.impressions || 0), 0);
  // Average position weighted by impressions, as Search Console shows it.
  const posSum = rows.reduce((n, r) => n + (r.position || 0) * (r.impressions || 0), 0);
  return { clicks, impressions, ctr: impressions ? clicks / impressions : 0, position: impressions ? posSum / impressions : null };
};
const pct = (now, before) => (before > 0 ? Math.round(((now - before) / before) * 1000) / 10 : null);
const r1 = (n) => (n === null ? null : Math.round(n * 10) / 10);

/**
 * Search performance for the last `days` days (ending yesterday, Pacific time) and the period before.
 * Includes fresh (not yet final) data, as the Search Console screen does.
 */
export async function searchConsoleSummary(property, { days = 28, now = Date.now() } = {}) {
  const conn = await connection();
  const end = shiftDay(dayKey(now), -1);
  const start = shiftDay(end, -(days - 1));
  const prevEnd = shiftDay(start, -1);
  const prevStart = shiftDay(prevEnd, -(days - 1));
  const query = (startDate, endDate, dimensions, rowLimit = 1000) => request(conn, `${site(property)}/searchAnalytics/query`, {
    startDate, endDate, dimensions, rowLimit, dataState: "all",
  }).then((j) => j.rows || []);

  const [byDate, prevByDate, topQueries, topPages, devices, sitemaps] = await Promise.all([
    query(start, end, ["date"]),
    query(prevStart, prevEnd, ["date"]),
    query(start, end, ["query"], 10),
    query(start, end, ["page"], 10),
    query(start, end, ["device"], 5),
    request(conn, `${site(property)}/sitemaps`).then((j) => j.sitemap || []).catch((e) => ({ error: e.message })),
  ]);

  const cur = totals(byDate);
  const prev = totals(prevByDate);
  const byDay = new Map(byDate.map((r) => [r.keys[0], r]));
  const series = [];
  for (let d = start; d <= end; d = shiftDay(d, 1)) {
    const r = byDay.get(d);
    series.push({ day: d, clicks: r?.clicks || 0, impressions: r?.impressions || 0 });
  }
  const row = (r) => ({ key: r.keys[0], clicks: r.clicks || 0, impressions: r.impressions || 0, ctr: r.ctr || 0, position: r1(r.position ?? null) });

  return {
    property,
    from: start,
    to: end,
    days,
    clicks: cur.clicks,
    impressions: cur.impressions,
    ctr: cur.ctr,
    position: r1(cur.position),
    change: {
      clicks: pct(cur.clicks, prev.clicks),
      impressions: pct(cur.impressions, prev.impressions),
      ctr: prev.ctr > 0 ? pct(cur.ctr, prev.ctr) : null,
      // Lower is better for position: this is places gained (positive = better).
      position: cur.position !== null && prev.position !== null ? r1(prev.position - cur.position) : null,
    },
    series,
    topQueries: topQueries.map(row),
    topPages: topPages.map(row),
    devices: devices.map(row),
    sitemaps: Array.isArray(sitemaps) ? sitemaps.map((s) => ({
      path: s.path,
      lastSubmitted: s.lastSubmitted || null,
      lastDownloaded: s.lastDownloaded || null,
      isPending: Boolean(s.isPending),
      errors: Number(s.errors) || 0,
      warnings: Number(s.warnings) || 0,
      submitted: (s.contents || []).reduce((n, c) => n + (Number(c.submitted) || 0), 0),
    })) : [],
    sitemapError: Array.isArray(sitemaps) ? null : sitemaps.error,
  };
}

// ---------------------------------------------------------------------------------------------
// Product pages in Google
// ---------------------------------------------------------------------------------------------

/** Google's indexing report for one page (read only; Google allows 2,000 a day per property). */
export async function inspectPage(conn, property, url) {
  const json = await send(conn, INSPECT_URL, { method: "POST", body: { inspectionUrl: url, siteUrl: property, languageCode: "en-CA" } });
  const r = json.inspectionResult?.indexStatusResult || {};
  return {
    verdict: r.verdict || "",
    coverage: r.coverageState || "",
    indexing: r.indexingState || "",
    pageFetch: r.pageFetchState || "",
    robots: r.robotsTxtState || "",
    lastCrawl: r.lastCrawlTime || null,
    googleCanonical: r.googleCanonical || "",
    userCanonical: r.userCanonical || "",
    sitemaps: r.sitemap || [],
  };
}

/** Clicks, impressions and position per page over the last `days` days (all addresses Google has). */
export async function clicksByPage(conn, property, { days = 28, now = Date.now() } = {}) {
  const end = shiftDay(dayKey(now), -1);
  const start = shiftDay(end, -(days - 1));
  const rows = [];
  for (let startRow = 0; startRow < 100_000; startRow += 25_000) {
    const j = await request(conn, `${site(property)}/searchAnalytics/query`, { startDate: start, endDate: end, dimensions: ["page"], rowLimit: 25_000, startRow, dataState: "all" });
    rows.push(...(j.rows || []));
    if ((j.rows || []).length < 25_000) break;
  }
  return { from: start, to: end, rows: rows.map((r) => ({ url: r.keys[0], clicks: r.clicks || 0, impressions: r.impressions || 0, position: r.position ?? null })) };
}

/** The sitemaps Google has for the property, with their status. */
export async function listSitemaps(conn, property) {
  const j = await request(conn, `${site(property)}/sitemaps`);
  return (j.sitemap || []).map((s) => ({
    path: s.path,
    lastSubmitted: s.lastSubmitted || null,
    lastDownloaded: s.lastDownloaded || null,
    isPending: Boolean(s.isPending),
    errors: Number(s.errors) || 0,
    warnings: Number(s.warnings) || 0,
    submitted: (s.contents || []).reduce((n, c) => n + (Number(c.submitted) || 0), 0),
  }));
}

/** Hand a sitemap to Google (needs Full access). The caller decides which addresses are allowed. */
export async function submitSitemap(conn, property, sitemapUrl) {
  await send(conn, `${BASE}${site(property)}/sitemaps/${encodeURIComponent(sitemapUrl)}`, { method: "PUT", scope: WRITE_SCOPE });
}

/** Take a sitemap off the property's list (needs Full access). Pages stay in Google. */
export async function removeSitemap(conn, property, sitemapUrl) {
  await send(conn, `${BASE}${site(property)}/sitemaps/${encodeURIComponent(sitemapUrl)}`, { method: "DELETE", scope: WRITE_SCOPE });
}
