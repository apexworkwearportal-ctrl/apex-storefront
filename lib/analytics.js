// Google tag (gtag.js, loaded in app/[lang]/layout.js) ecommerce events. Browser only; no-ops without gtag.
//   add_to_cart  when an item is added to the cart
//   purchase     once per checkout on the success page, after the server confirms payment
// Item ids follow the Merchant feed where they can (S&S: one id per colour), so Ads can match them.
import { ssColorOfferId } from "./merchant-fields.js";

const gtag = (...args) => {
  if (typeof window !== "undefined" && typeof window.gtag === "function") window.gtag(...args);
};
const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

function itemOf(i) {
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

const ATTR_KEY = "apex_ads_attribution";
const ATTR_PARAMS = ["gclid", "gbraid", "wbraid", "utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content"];

/** Capture gclid & UTM query parameters into localStorage so they survive through checkout. */
export function captureAttribution() {
  try {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const found = {};
    for (const k of ATTR_PARAMS) {
      const v = params.get(k);
      if (v) found[k] = v;
    }
    if (!Object.keys(found).length) return;
    const existing = getAttribution() || {};
    const merged = { ...existing, ...found, landingPath: window.location.pathname, capturedAt: new Date().toISOString() };
    window.localStorage.setItem(ATTR_KEY, JSON.stringify(merged));
  } catch { /* ignore */ }
}

export function getAttribution() {
  try {
    if (typeof window === "undefined") return null;
    const raw = window.localStorage.getItem(ATTR_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

/**
 * Purchase for a confirmed (paid) checkout. orders = the confirmed order documents (one, or the
 * print / apparel parts of a split checkout). Sent once per checkout (remembered in localStorage).
 */
export function trackPurchase(checkoutId, orders) {
  try {
    if (!checkoutId || !Array.isArray(orders) || !orders.length) return;
    const key = `apex_ga_purchase_${checkoutId}`;
    if (window.localStorage.getItem(key)) return;
    // Split checkouts carry the whole charge in parentTotals; otherwise sum the parts.
    const t = orders[0].parentTotals || null;
    const sum = (k) => (t ? Number(t[k]) || 0 : orders.reduce((n, o) => n + (Number(o.totals?.[k]) || 0), 0));
    const discount = sum("discount");
    const items = orders.flatMap((o) => (o.items || []).map(itemOf));
    const attr = getAttribution();
    gtag("event", "purchase", {
      transaction_id: String(orders[0].orderCode || checkoutId),
      currency: "CAD",
      // Product revenue after discounts (tax and shipping are sent separately).
      value: round2(Math.max(0, sum("subtotal") - discount)),
      tax: round2(sum("tax")),
      shipping: round2(sum("shipping")),
      ...(orders[0].promoCode?.code ? { coupon: String(orders[0].promoCode.code) } : {}),
      ...(attr?.gclid ? { gclid: attr.gclid } : {}),
      ...(attr?.utm_source ? { utm_source: attr.utm_source } : {}),
      ...(attr?.utm_medium ? { utm_medium: attr.utm_medium } : {}),
      ...(attr?.utm_campaign ? { utm_campaign: attr.utm_campaign } : {}),
      items,
    });
    window.localStorage.setItem(key, "1");
  } catch { /* ignore */ }
}
