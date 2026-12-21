// Google tag (gtag.js, loaded once by components/GoogleTags.js) ecommerce and funnel events.
// Browser only; no-ops without gtag. In tracking test mode (?tracking_test=1) window.gtag is a
// logger that only shows the events on screen, so nothing here ever reaches Google then.
//   view_item       a print or apparel product page (once per product view)
//   view_cart       the cart page
//   add_to_cart     when an item is added to the cart
//   begin_checkout  when checkout is clicked, before the redirect to payment
//   click_call      any tel: link on the site (one listener, components/TrackingRoot.js)
//   conversion + purchase  on /order/confirmed, only when the SERVER says so (once per checkout,
//                   see lib/ad-conversion.js and docs/conversion-tracking.md)
// Item ids follow the Merchant feed where they can (S&S: one id per colour), so Ads can match them.
import { ssColorOfferId } from "./merchant-fields.js";
import { ATTRIBUTION_MAX_AGE_MS, attributionFromUrl, buildPurchaseEvents, sanitizeAttribution } from "./ad-conversion.js";

/** True when this browser tab is in tracking test mode (set by the boot script in app/layout.js). */
export const isTrackingTest = () => typeof window !== "undefined" && window.__apexTrackingTest === true;

const gtag = (...args) => {
  if (typeof window !== "undefined" && typeof window.gtag === "function") window.gtag(...args);
};
const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

export function itemOf(i) {
  const colorName = (i?.color && typeof i.color === "object" ? i.color.name : i?.colorName) || "";
  const ss = i?.supplier === "ss" || /^ss-\d+$/.test(String(i?.productId || ""));
  return {
    item_id: ss && colorName ? ssColorOfferId(i.productId, colorName) : String(i?.productId || i?.id || ""),
    item_name: String(i?.name || "").slice(0, 100),
    ...(colorName ? { item_variant: colorName } : {}),
    item_category: i?.isApparel ? "Apparel" : "Print",
    price: round2(i?.price),
    quantity: parseInt(i?.quantity, 10) || 1,
  };
}

export function trackAddToCart(item) {
  try {
    const it = itemOf(item);
    gtag("event", "add_to_cart", { currency: "CAD", value: round2(it.price * it.quantity), items: [it] });
  } catch { /* analytics must never break the cart */ }
}

/** Category page: fire view_item_list once on load with the visible products. */
export function trackViewItemList(listName, listId, products = []) {
  try {
    if (!listName) return;
    const items = (products || []).slice(0, 50).map((p, idx) => ({
      item_id: String(p.id || ""),
      item_name: String(p.name || "").slice(0, 100),
      item_category: listName,
      price: round2(p.salePrice || p.price || 0),
      index: idx,
    }));
    gtag("event", "view_item_list", {
      item_list_id: String(listId || listName),
      item_list_name: String(listName),
      items,
    });
  } catch { /* ignore */ }
}

/** Category page: fire select_item when a customer clicks a product card or Customize button. */
export function trackSelectItem(listName, listId, product) {
  try {
    if (!product?.id) return;
    gtag("event", "select_item", {
      item_list_id: String(listId || listName || ""),
      item_list_name: String(listName || ""),
      items: [{
        item_id: String(product.id),
        item_name: String(product.name || "").slice(0, 100),
        item_category: listName || "",
        price: round2(product.price || 0),
      }],
    });
  } catch { /* ignore */ }
}

/** Track click-to-call on tel: links. */
export function trackClickCall(source = "category_page", phone = "+16475701249") {
  try {
    gtag("event", "click_call", { event_category: "engagement", event_label: source, phone_number: phone });
  } catch { /* ignore */ }
}

/** Track Shop-by-type tile jump clicks. */
export function trackSectionJump(categorySlug, sectionSlug, sectionName) {
  try {
    gtag("event", "section_jump", {
      category_slug: String(categorySlug || ""),
      section_slug: String(sectionSlug || ""),
      section_name: String(sectionName || ""),
    });
  } catch { /* ignore */ }
}

const viewed = { key: "", at: 0 };

/** Product page: view_item once per product view (a re-render or a second effect run is ignored). */
export function trackViewItem(product, { isApparel = false, price = null } = {}) {
  try {
    if (!product?.id) return;
    const key = `${isApparel ? "a" : "p"}:${product.id}`;
    if (viewed.key === key && Date.now() - viewed.at < 5000) return;
    viewed.key = key;
    viewed.at = Date.now();
    const p = round2(price ?? product.basePrice ?? product.price ?? product.pricing?.startingPrice ?? 0);
    const it = itemOf({ ...product, productId: product.id, isApparel, price: p, quantity: 1 });
    gtag("event", "view_item", { currency: "CAD", value: p, items: [it] });
  } catch { /* ignore */ }
}

/** Cart page: view_cart with the cart's lines. */
export function trackViewCart(cart = []) {
  try {
    const items = (cart || []).slice(0, 50).map(itemOf);
    gtag("event", "view_cart", { currency: "CAD", value: round2(items.reduce((n, i) => n + i.price * i.quantity, 0)), items });
  } catch { /* ignore */ }
}

/** Checkout clicked (all fields fine), before the redirect to payment. value = products after discounts. */
export function trackBeginCheckout(cart = [], { value = null, coupon = "" } = {}) {
  try {
    const items = (cart || []).slice(0, 50).map(itemOf);
    const v = value ?? items.reduce((n, i) => n + i.price * i.quantity, 0);
    gtag("event", "begin_checkout", { currency: "CAD", value: round2(v), ...(coupon ? { coupon: String(coupon) } : {}), items });
  } catch { /* ignore */ }
}

const ATTR_KEY = "apex_ads_attribution";

/**
 * Saves the ad click / campaign tags of the current address (gclid, gbraid, wbraid, utm_*), with
 * the landing page and time, for 90 days. Runs on every page (components/TrackingRoot.js). A new
 * ad click replaces the old details as a whole (the last click counts).
 */
export function captureAttribution() {
  try {
    if (typeof window === "undefined") return;
    const found = attributionFromUrl(window.location.search, window.location.pathname);
    if (found) window.localStorage.setItem(ATTR_KEY, JSON.stringify(found));
  } catch { /* ignore */ }
}

/** The saved ad-click details (cleaned), or null when none or older than 90 days. */
export function getAttribution() {
  try {
    if (typeof window === "undefined") return null;
    const raw = window.localStorage.getItem(ATTR_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    const at = Date.parse(parsed?.capturedAt || "");
    if (!Number.isFinite(at) || Date.now() - at > ATTRIBUTION_MAX_AGE_MS) {
      window.localStorage.removeItem(ATTR_KEY);
      return null;
    }
    return sanitizeAttribution(parsed);
  } catch {
    return null;
  }
}

/** The events a confirmed checkout sends, without sending them (Admin → Tracking dry run). */
export function previewPurchaseEvents(adConversion, orders, attribution = null) {
  return buildPurchaseEvents({ adConversion, orders, itemOf, attribution });
}

/**
 * Confirmed (paid) checkout on /order/confirmed. Sends only what the server's answer says:
 *   { report: true, sendTo, value, currency, transactionId }  Ads "conversion" + Merchant "purchase"
 *   { report: false, purchase: true, ... }  "purchase" only (no Ads label set); once per browser
 *   { test: true, ... }  tracking test mode: the dry run is shown in the test panel, nothing sent
 * The server marks a reported checkout, so a refresh or another device never reports it again.
 */
export function trackPurchase(checkoutId, orders, adConversion) {
  try {
    if (!checkoutId || !Array.isArray(orders) || !orders.length || !adConversion) return;
    const attribution = getAttribution();
    if (adConversion.test) {
      if (!isTrackingTest()) return; // a dry-run answer is never turned into real events
      const p = adConversion.payload || {};
      gtag("event", "tracking_dry_run", {
        would_report: Boolean(adConversion.wouldReport),
        reasons: adConversion.reasons || [],
        already_reported: adConversion.alreadyReported,
      });
      for (const [name, params] of buildPurchaseEvents({
        adConversion: { ...p, report: Boolean(adConversion.wouldReport), purchase: Boolean(adConversion.wouldSendPurchase) },
        orders, itemOf, attribution,
      })) gtag("event", name, params);
      return;
    }
    let guardKey = null;
    if (!adConversion.report) {
      if (!adConversion.purchase) return;
      guardKey = `apex_ga_purchase_${checkoutId}`;
      if (window.localStorage.getItem(guardKey)) return;
    }
    for (const [name, params] of buildPurchaseEvents({ adConversion, orders, itemOf, attribution })) gtag("event", name, params);
    if (guardKey) window.localStorage.setItem(guardKey, "1");
  } catch { /* ignore */ }
}
