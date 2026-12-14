// Live Merchant Center status for the admin dashboard (server only, read-only).
// Combines Google's products (status + issues), last-30-day clicks/impressions, Google's price
// suggestions and data sources, and matches every Google item to a website product: by item ID
// (website feed items) or by its landing-page link (items added by hand or from a spreadsheet).
import { listMerchantDataSources, listMerchantProducts, microsToNumber, searchMerchantReport } from "@/lib/google-merchant-api";
import { getGoogleConnection, listListings, listingKey } from "@/lib/merchant-store";
import { collectMerchantFeed, productIdKeys } from "@/lib/merchant-feed";
import { adminDb } from "@/lib/firebase-admin";

const TTL = 5 * 60 * 1000;
let cache = null; // { at, data }

export function resetMerchantStatusCache() {
  cache = null;
}

const day = (d) => d.toISOString().slice(0, 10);

/** "/products/abc" + colour, from any apexworkwear.ca link. */
function parseLink(link) {
  try {
    const u = new URL(link);
    if (!/(^|\.)apexworkwear\.ca$/i.test(u.hostname) && !/^localhost$/i.test(u.hostname)) return null;
    const m = u.pathname.match(/^\/(products|apparel)\/([^/?#]+)\/?$/);
    if (!m) return null;
    const id = decodeURIComponent(m[2]);
    const source = m[1] === "products" ? "print" : /^ss-\d+$/.test(id) ? "ss" : "apparel";
    return { source, productId: id, color: u.searchParams.get("color") || "", path: `${u.pathname}${u.search}` };
  } catch {
    return null;
  }
}

function overallStatus(destinations) {
  const ds = destinations || [];
  if (ds.some((d) => d.disapprovedCountries?.length)) return "disapproved";
  if (ds.some((d) => d.pendingCountries?.length)) return "pending";
  if (ds.some((d) => d.approvedCountries?.length)) return "approved";
  return "not_listed";
}

const CONTEXT_LABEL = {
  SHOPPING_ADS: "Shopping ads",
  FREE_LISTINGS: "Free listings",
  DISPLAY_ADS: "Display ads",
  LOCAL_INVENTORY_ADS: "Local inventory ads",
  FREE_LOCAL_LISTINGS: "Free local listings",
  YOUTUBE_SHOPPING: "YouTube",
};

/** SKU / saved item ID → website product, for print and Apparel Catalog products (read-only). */
async function productIndex(listings) {
  const index = new Map();
  if (!adminDb) return index;
  for (const [collection, source] of [["products", "print"], ["apparel_products", "apparel"]]) {
    const snap = await adminDb.collection(collection).get();
    snap.forEach((d) => {
      const product = { id: d.id, ...d.data() };
      const listing = listings?.get(listingKey(source, d.id)) || null;
      const entry = { source, productId: d.id, name: product.name || product.sinalite?.name || d.id, sku: product.sku || product.sinalite?.sku || "" };
      for (const key of productIdKeys(product, listing)) if (!index.has(key)) index.set(key, entry);
    });
  }
  return index;
}

async function safe(label, fn, errors) {
  try {
    return await fn();
  } catch (e) {
    errors[label] = e.message || String(e);
    return null;
  }
}

export async function getMerchantStatus({ refresh = false } = {}) {
  // "Refresh" still waits a minute between real look-ups, so it can't be used to hammer Google.
  if (cache && Date.now() - cache.at < (refresh ? Math.min(TTL, 60000) : TTL)) return cache.data;
  const conn = await getGoogleConnection();
  if (conn.status !== "connected" || !conn.merchantId) {
    return { connected: false, reason: conn.status === "unreadable" ? "The saved Google key can't be read. Upload it again in Admin → Settings." : "Not connected." };
  }

  const errors = {};
  const today = new Date();
  const from = new Date(today.getTime() - 29 * 86400000);
  const listingsP = listListings().catch(() => null);
  const [products, perfRows, insightRows, dataSources, feed, listings, skuIndex] = await Promise.all([
    safe("products", () => listMerchantProducts({ conn }), errors),
    safe("performance", () => searchMerchantReport(
      `SELECT offer_id, clicks, impressions FROM product_performance_view WHERE date BETWEEN '${day(from)}' AND '${day(today)}'`, { conn }), errors),
    safe("priceInsights", () => searchMerchantReport(
      "SELECT id, offer_id, price, suggested_price, predicted_impressions_change_fraction, predicted_clicks_change_fraction, predicted_conversions_change_fraction, effectiveness FROM price_insights_product_view", { conn }), errors),
    safe("dataSources", () => listMerchantDataSources({ conn }), errors),
    safe("feed", () => collectMerchantFeed(), errors),
    listingsP,
    safe("productIndex", async () => productIndex(await listingsP), errors),
  ]);

  if (!products) {
    return { connected: true, merchantId: conn.merchantId, error: errors.products, errors, fetchedAt: new Date().toISOString() };
  }

  // Performance: rows can repeat per segment, so add them up per item.
  const perf = new Map();
  for (const r of perfRows || []) {
    const v = r.productPerformanceView || {};
    if (!v.offerId) continue;
    const p = perf.get(v.offerId) || { clicks: 0, impressions: 0 };
    p.clicks += Number(v.clicks || 0);
    p.impressions += Number(v.impressions || 0);
    perf.set(v.offerId, p);
  }
  const insights = new Map();
  for (const r of insightRows || []) {
    const v = r.priceInsightsProductView || {};
    if (!v.offerId) continue;
    insights.set(v.offerId, {
      price: microsToNumber(v.price),
      suggestedPrice: microsToNumber(v.suggestedPrice),
      currency: v.suggestedPrice?.currencyCode || v.price?.currencyCode || "",
      clicksChange: v.predictedClicksChangeFraction ?? null,
      impressionsChange: v.predictedImpressionsChangeFraction ?? null,
      conversionsChange: v.predictedConversionsChangeFraction ?? null,
      effectiveness: v.effectiveness || "",
    });
  }
  const sourceNames = new Map((dataSources || []).map((d) => [d.name, d.displayName || d.dataSourceId || d.name]));
  const feedById = new Map((feed?.items || []).map((i) => [i.id, i]));
  const listingOf = (source, id) => listings?.get(listingKey(source, id)) || null;

  const items = products.map((p) => {
    const a = p.productAttributes || {};
    const st = p.productStatus || {};
    const destinations = (st.destinationStatuses || []).map((d) => ({
      context: CONTEXT_LABEL[d.reportingContext] || d.reportingContext || "",
      state: d.disapprovedCountries?.length ? "disapproved" : d.pendingCountries?.length ? "pending" : d.approvedCountries?.length ? "approved" : "not_listed",
    }));
    const issues = (st.itemLevelIssues || []).map((i) => ({
      severity: i.severity || "",
      description: i.description || i.code || "",
      detail: i.detail || "",
      resolution: i.resolution || "",
      attribute: i.attribute || "",
      documentation: i.documentation || "",
      context: CONTEXT_LABEL[i.reportingContext] || i.reportingContext || "",
    }));
    const price = microsToNumber(a.price);
    const link = parseLink(a.link || "");
    const feedItem = feedById.get(p.offerId);
    const bySku = skuIndex?.get(String(p.offerId || "").trim().toLowerCase());
    const match = feedItem
      ? { source: feedItem.source, productId: feedItem.productId, how: "website feed" }
      : bySku ? { source: bySku.source, productId: bySku.productId, how: "SKU" }
      : link ? { source: link.source, productId: link.productId, how: "page link" } : null;
    const listing = match && match.source !== "ss" ? listingOf(match.source, match.productId) : null;

    // Does the website agree with Google about this item?
    const checks = [];
    if (feedItem) {
      const sitePrice = parseFloat(feedItem.price);
      if (price !== null && Math.abs(sitePrice - price) > 0.009) checks.push(`Website price is ${sitePrice.toFixed(2)}; Google has ${price.toFixed(2)} (updates on the next feed fetch)`);
    } else if (match && match.source !== "ss") {
      if (listing?.price && price !== null && Math.abs(listing.price - price) > 0.009) checks.push(`Google price ${price.toFixed(2)} differs from the price in this product's Google Merchant tab (${listing.price.toFixed(2)})`);
      if (match.how === "page link" && !listing?.offerId) checks.push("Matched by page link only: its item ID isn't this product's SKU. Link it to save the ID.");
      if (link && link.productId !== match.productId) checks.push(`Google's link goes to a different product page (${link.path})`);
    }
    if (!match) checks.push("Link doesn't point to a product page on this website");

    return {
      offerId: p.offerId,
      title: a.title || "",
      link: a.link || "",
      image: a.imageLink || "",
      price,
      currency: a.price?.currencyCode || "",
      availability: a.availability || "",
      feedLabel: p.feedLabel || "",
      dataSource: sourceNames.get(p.dataSource) || p.dataSource || "",
      fromWebsiteFeed: Boolean(feedItem),
      status: overallStatus(st.destinationStatuses),
      demoted: issues.some((i) => i.severity === "DEMOTED"),
      destinations,
      issues,
      clicks: perf.get(p.offerId)?.clicks ?? null,
      impressions: perf.get(p.offerId)?.impressions ?? null,
      insight: insights.get(p.offerId) || null,
      match,
      // Linking saves the item ID (when it isn't the SKU) and Google's price into the product's tab,
      // so the page's structured data states the same price as the listing.
      needsLink: Boolean(match && match.source !== "ss" && !feedItem && (!listing?.price || (match.how === "page link" && !listing?.offerId))),
      linked: Boolean(match && (feedItem || match.how === "SKU" || listing?.offerId === p.offerId)),
      checks,
      expires: st.googleExpirationDate || "",
      updated: st.lastUpdateDate || "",
    };
  });

  const summary = { needsLink: items.filter((i) => i.needsLink).length, linked: items.filter((i) => i.linked).length, total: items.length, approved: 0, pending: 0, disapproved: 0, not_listed: 0, demoted: 0, clicks: 0, impressions: 0, withIssues: 0, priceTips: 0 };
  for (const i of items) {
    summary[i.status] += 1;
    if (i.demoted) summary.demoted += 1;
    if (i.issues.length) summary.withIssues += 1;
    if (i.insight?.suggestedPrice) summary.priceTips += 1;
    summary.clicks += i.clicks || 0;
    summary.impressions += i.impressions || 0;
  }
  // Website feed items Google doesn't have yet (feed not added, or not fetched since).
  const googleIds = new Set(items.map((i) => i.offerId));
  const notInGoogle = (feed?.items || []).filter((i) => !googleIds.has(i.id)).length;

  const data = {
    connected: true,
    merchantId: conn.merchantId,
    fetchedAt: new Date().toISOString(),
    period: { from: day(from), to: day(today) },
    summary: { ...summary, notInGoogle },
    dataSources: (dataSources || []).map((d) => ({ name: d.displayName || d.dataSourceId, type: d.primaryProductDataSource ? "Primary" : d.supplementalProductDataSource ? "Supplemental" : "Other", input: d.input || "", fileName: d.fileInput?.fileName || "" })),
    items,
    errors,
  };
  cache = { at: Date.now(), data };
  return data;
}
