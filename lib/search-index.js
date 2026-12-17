// Product pages in Google (server only): which product pages Google has (URL Inspection), their
// clicks from Google, and the sitemaps that tell Google about them. Used by Admin → Google Search
// and the daily job /api/cron/search-index.
//
// Google allows 2,000 page checks a day per property, so pages are checked in batches: never-checked
// pages first, then the ones checked longest ago. Results are saved (lib/search-console-store.js).
// Google has no "add this product page now" API (its Indexing API is only for job ads and
// livestreams); product pages get in through the sitemaps and links, which Google reads on its own.
import { adminDb } from "@/lib/firebase-admin";
import { SITE_URL } from "@/lib/apparel-seo";
import { isShownPrintProduct } from "@/lib/print-visibility";
import { listSsProducts } from "@/lib/ss-store";
import { clicksByPage, inspectPage, listSitemaps, searchConsoleConnection } from "@/lib/search-console";
import { claimIndexLease, getIndexChecks, indexLeaseActive, releaseIndexLease, saveIndexChecks } from "@/lib/search-console-store";
import { buildIndexView, checkOrder, clicksPerPath, OUR_SITEMAPS, propertyCoversSite, slimCheck } from "@/lib/search-index-view";

export { OUR_SITEMAPS };

export const DAILY_CHECK_LIMIT = 400; // the daily job; Google's limit is 2,000 a day
export const BUTTON_CHECK_LIMIT = 150; // one press of "Check now"

const clip = (s, n = 120) => String(s || "").replace(/\s+/g, " ").trim().slice(0, n);

/** Every product page the site shows (the same pages as the sitemaps): [{ path, name, kind }]. */
export async function listProductPages() {
  const out = [];
  const seen = new Set();
  const add = (p) => { if (!seen.has(p.path)) { seen.add(p.path); out.push(p); } };
  if (adminDb) {
    const snap = await adminDb.collection("products").get();
    snap.forEach((d) => {
      const p = d.data();
      if (isShownPrintProduct(p)) add({ path: `/products/${d.id}`, name: clip(p.name || p.sinalite?.name || d.id), kind: "print" });
    });
  }
  for (const p of await listSsProducts()) {
    if (p.isVisible === false) continue;
    add({ path: `/apparel/${p.id}`, name: clip(p.title || p.name || [p.brandName, p.styleName].filter(Boolean).join(" ") || p.id), kind: "apparel" });
  }
  if (adminDb) {
    const snap = await adminDb.collection("apparel_products").get();
    snap.forEach((d) => {
      const p = d.data();
      if (p.isVisible !== false) add({ path: `/apparel/${d.id}`, name: clip(p.name || p.title || d.id), kind: "apparel" });
    });
  }
  return out;
}

/** Is a check running anywhere (this or another server instance)? */
export const indexCheckRunning = () => indexLeaseActive().catch(() => false);

const notCovered = () => Object.assign(new Error(`This Search Console property doesn't include ${SITE_URL}. Choose the domain property (sc-domain:apexworkwear.ca) or the https://www.apexworkwear.ca/ one.`), { status: 400 });

/**
 * Check up to `limit` product pages with Google and save the answers. Stops early near `budgetMs`
 * (server functions are cut off at 300 s) or when Google's limit is reached, keeping what finished.
 */
export async function checkIndexBatch(property, { limit = BUTTON_CHECK_LIMIT, budgetMs = 200_000, concurrency = 10 } = {}) {
  if (!property) throw Object.assign(new Error("Choose your Search Console property first."), { status: 400 });
  if (!propertyCoversSite(property)) throw notCovered();
  if (!(await claimIndexLease(budgetMs + 60_000))) throw Object.assign(new Error("A check is already running. Give it a minute."), { status: 409 });
  const deadline = Date.now() + budgetMs;
  try {
    const [pages, saved, conn] = await Promise.all([listProductPages(), getIndexChecks(property), searchConsoleConnection()]);
    const todo = checkOrder(pages, saved.pages).slice(0, limit);
    const results = [];
    let next = 0, stopped = "", failed = 0, lastError = "";
    await Promise.all(Array.from({ length: Math.min(concurrency, todo.length) }, async () => {
      while (next < todo.length && !stopped) {
        if (Date.now() > deadline) { stopped = "time"; break; }
        const page = todo[next++];
        try {
          const r = await inspectPage(conn, property, `${SITE_URL}${page.path}`);
          results.push(slimCheck(page.path, r, new Date().toISOString()));
        } catch (e) {
          if (e.reason === "rate_limit_day") { stopped = "limit"; lastError = e.message; break; }
          if (e.reason === "rate_limit") { stopped = "minute"; lastError = e.message; break; }
          if (["permission", "api_disabled", "auth", "no_key"].includes(e.reason)) { stopped = "error"; lastError = e.message; break; }
          failed++;
          lastError = e.message;
        }
      }
    }));
    if (results.length) await saveIndexChecks(property, results, pages.map((p) => p.path));
    const done = new Set([...saved.pages.map((p) => p.path), ...results.map((r) => r.path)]);
    return {
      checked: results.length,
      failed,
      stopped,
      error: stopped && stopped !== "time" ? lastError : results.length ? "" : lastError,
      notChecked: pages.filter((p) => !done.has(p.path)).length,
      total: pages.length,
    };
  } finally {
    await releaseIndexLease().catch((e) => console.warn("[search-index] couldn't release the check lease:", e.message));
  }
}

/** Everything the admin page needs about product pages in Google. */
export async function productIndexReport(property) {
  if (!propertyCoversSite(property)) throw notCovered();
  const conn = await searchConsoleConnection();
  const [pages, saved, clicks, sitemaps] = await Promise.all([
    listProductPages(),
    getIndexChecks(property),
    clicksByPage(conn, property).catch((e) => ({ error: e.message, rows: [] })),
    listSitemaps(conn, property).catch((e) => ({ error: e.message })),
  ]);
  const view = buildIndexView({ pages, checks: saved.pages, clicks: clicksPerPath(clicks.rows), sitemaps: Array.isArray(sitemaps) ? sitemaps : [] });
  return {
    ...view,
    clicksFrom: clicks.from || null,
    clicksTo: clicks.to || null,
    clicksError: clicks.error || null,
    sitemapError: Array.isArray(sitemaps) ? null : sitemaps.error,
    lastCheck: saved.updatedAt,
  };
}
