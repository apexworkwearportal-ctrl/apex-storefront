// Product pages in Google: the pure parts (no database, no Google), used by lib/search-index.js
// and tested in tests/search-index.test.mjs.

export const SITE = "https://www.apexworkwear.ca"; // the live host (same as SITE_URL in lib/apparel-seo.js)

/** The site's own sitemaps (also listed in public/robots.txt). Only these can be sent to Google. */
export const OUR_SITEMAPS = [`${SITE}/sitemap.xml`, `${SITE}/apparel/sitemap.xml`];

/**
 * Plain-language group for Google's answer.
 *   on_google   in Google Search
 *   unknown     Google hasn't come across the page yet
 *   discovered  Google knows the address but hasn't read the page yet
 *   crawled     Google read the page but chose not to show it (yet)
 *   excluded    left out for another reason (noindex, duplicate, redirect, not found, blocked...)
 */
export function statusOf(result) {
  const c = String(result?.coverage || "").toLowerCase();
  if (result?.verdict === "PASS" || /indexed/.test(c) && !/not indexed/.test(c)) return "on_google";
  if (/unknown to google/.test(c)) return "unknown";
  if (/discovered/.test(c)) return "discovered";
  if (/crawled/.test(c)) return "crawled";
  return "excluded";
}

/** Does the Search Console property include the live www pages? */
export function propertyCoversSite(property) {
  const p = String(property || "").toLowerCase();
  return p === "sc-domain:apexworkwear.ca" || p.startsWith(`${SITE}/`);
}

/** What is kept of one Google answer (small, so the saved record stays well under Firestore's 1 MB). */
export function slimCheck(path, result, checkedAt) {
  const own = `${SITE}${path}`;
  return {
    path,
    status: statusOf(result),
    coverage: String(result.coverage || "").slice(0, 120),
    lastCrawl: result.lastCrawl || null,
    checkedAt,
    googleCanonical: result.googleCanonical && result.googleCanonical !== own ? String(result.googleCanonical).slice(0, 200) : "",
    inSitemap: (result.sitemaps || []).length > 0,
  };
}

/** Order to check pages in: never checked first, then the oldest checks. */
export function checkOrder(pages, checks) {
  const at = new Map(checks.map((c) => [c.path, c.checkedAt || ""]));
  return [...pages].sort((a, b) => {
    const x = at.get(a.path), y = at.get(b.path);
    if (!x !== !y) return x ? 1 : -1;
    return String(x || "").localeCompare(String(y || ""));
  });
}

/** "https://apexworkwear.ca/apparel/ss-32/?color=x" → "/apparel/ss-32" (other hosts → null). */
export function pathOfUrl(url) {
  try {
    const u = new URL(url);
    if (!/^(www\.)?apexworkwear\.ca$/i.test(u.hostname)) return null;
    const p = u.pathname.replace(/\/{2,}/g, "/");
    return p.length > 1 ? p.replace(/\/$/, "") : p;
  } catch {
    return null;
  }
}

/** Clicks per page path, adding up the www / non-www and ?colour addresses of the same page. */
export function clicksPerPath(rows) {
  const by = new Map();
  for (const r of rows) {
    const p = pathOfUrl(r.url);
    if (!p) continue;
    const t = by.get(p) || { clicks: 0, impressions: 0, posSum: 0 };
    t.clicks += r.clicks;
    t.impressions += r.impressions;
    t.posSum += (r.position || 0) * r.impressions;
    by.set(p, t);
  }
  const out = new Map();
  for (const [p, t] of by) out.set(p, { clicks: t.clicks, impressions: t.impressions, position: t.impressions ? Math.round((t.posSum / t.impressions) * 10) / 10 : null });
  return out;
}

/** Combine pages, saved checks and clicks into the admin view. */
export function buildIndexView({ pages, checks, clicks, sitemaps }) {
  const byPath = new Map(checks.map((c) => [c.path, c]));
  const rows = pages.map((p) => {
    const c = byPath.get(p.path);
    const k = clicks.get(p.path) || { clicks: 0, impressions: 0, position: null };
    return {
      path: p.path, name: p.name, kind: p.kind,
      status: c ? c.status || statusOf(c) : "unchecked",
      coverage: c?.coverage || "", lastCrawl: c?.lastCrawl || null, checkedAt: c?.checkedAt || null,
      googleCanonical: c?.googleCanonical || "", inSitemap: c ? Boolean(c.inSitemap ?? (c.sitemaps || []).length) : false,
      clicks: k.clicks, impressions: k.impressions, position: k.position,
      // Shown in Google (Shopping / Merchant free listings) although the page itself isn't indexed.
      viaShopping: Boolean(c && statusOf(c) !== "on_google" && k.impressions > 0),
    };
  });
  const count = (s) => rows.filter((r) => r.status === s).length;
  const counts = {
    total: rows.length,
    on_google: count("on_google"),
    unchecked: count("unchecked"),
    unknown: count("unknown"),
    discovered: count("discovered"),
    crawled: count("crawled"),
    excluded: count("excluded"),
  };
  counts.not_on_google = counts.total - counts.on_google - counts.unchecked;
  counts.via_shopping = rows.filter((r) => r.viaShopping).length;
  const ours = new Set(OUR_SITEMAPS);
  const known = sitemaps || [];
  return {
    counts,
    clicks: rows.reduce((n, r) => n + r.clicks, 0),
    impressions: rows.reduce((n, r) => n + r.impressions, 0),
    rows,
    sitemaps: {
      ours: OUR_SITEMAPS.map((url) => ({ url, google: known.find((s) => s.path === url) || null })),
      others: known.filter((s) => !ours.has(s.path)),
    },
  };
}
