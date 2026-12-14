// Google tag (gtag.js, loaded in app/layout.js) ecommerce events. Browser only; no-ops without gtag.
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
    gtag("event", "purchase", {
      transaction_id: String(orders[0].orderCode || checkoutId),
      currency: "CAD",
      // Product revenue after discounts (tax and shipping are sent separately).
      value: round2(Math.max(0, sum("subtotal") - discount)),
      tax: round2(sum("tax")),
      shipping: round2(sum("shipping")),
      ...(orders[0].promoCode?.code ? { coupon: String(orders[0].promoCode.code) } : {}),
      items,
    });
    window.localStorage.setItem(key, "1");
  } catch { /* ignore */ }
}
