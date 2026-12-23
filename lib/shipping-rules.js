// Shipping rules shared by the shipping quote (/api/shipping), checkout and the order splitter.

// Local in-house print + apparel carts (no SinaLite items, local address; lib/shipping-rates.js):
// the shipping class rate is for the print, and a small apparel part adds a flat amount to every
// rate offered. Shown to the customer as part of the one shipping price.
// SinaLite print + apparel carts do NOT use this: their apparel is priced by address (below).
export const MIXED_CART_APPAREL_SURCHARGE = 10;
export const MIXED_CART_APPAREL_FREE_FROM = 150; // apparel subtotal at or above this: no surcharge

const lineTotal = (items) => items.reduce((acc, i) => acc + (parseFloat(i.price) || 0) * (parseInt(i.quantity) || 1), 0);

/** Surcharge (dollars) for a cart, given its print items and apparel items. */
export function mixedCartApparelSurcharge(printItems, apparelItems) {
  if (!printItems?.length || !apparelItems?.length) return 0;
  return lineTotal(apparelItems) < MIXED_CART_APPAREL_FREE_FROM ? MIXED_CART_APPAREL_SURCHARGE : 0;
}

// ── SinaLite print + apparel carts: the apparel's shipping, by delivery address ──────────────────
// SinaLite's own rates are quoted for the print exactly as SinaLite sends them. The apparel ships
// from the store separately, so one amount for it is added to every SinaLite rate (one combined
// price per option for the customer; rate.apparelSurcharge carries the apparel part):
//   - address in the local delivery area (lib/shipping-zones.js isLocalDelivery): a flat amount;
//   - anywhere else: eShipper's cheapest live price for the apparel parcels, plus the usual markup;
//   - eShipper can't price it (not set up, error, no usable rate, too many boxes, too slow): a flat
//     fallback amount, so checkout is never blocked.
// No apparel ships free automatically: only a Free Shipping promo code waives it
// (lib/free-shipping-rules.js).
export const SINALITE_CART_APPAREL_LOCAL_FLAT = 10;
export const SINALITE_CART_APPAREL_FALLBACK_FLAT = 25;
/** How long the apparel's eShipper quote may take in a SinaLite cart before the fallback is used. */
export const SINALITE_CART_APPAREL_QUOTE_TIMEOUT_MS = 15_000;
/** How the apparel was priced (saved on the order as shippingApparel.source; admin only). */
export const APPAREL_SHIPPING_SOURCES = ["local_flat", "eshipper", "fallback_flat"];

const round2 = (n) => Math.round(n * 100) / 100;

/** The rate with the lowest price (a tie goes to the earlier one); null for none. */
export function cheapestOption(rates) {
  let best = null;
  for (const r of Array.isArray(rates) ? rates : []) {
    const p = Number(r?.price);
    if (!Number.isFinite(p)) continue;
    if (!best || p < Number(best.price)) best = r;
  }
  return best;
}

/**
 * SinaLite's rates with the apparel's shipping added. Every SinaLite field (serviceName, classType,
 * classId, deliveryDays, ...) is kept exactly as it was: only price (SinaLite price + apparel) is
 * changed, and apparelSurcharge / apparelShipping / apparelQuoteToken are added.
 *   apparel: { source, price, serviceName?, classId?, deliveryDays?, boxes?, token? }
 * No apparel (or no amount): the rates unchanged.
 */
export function combineSinaliteWithApparel(sinaliteRates, apparel) {
  const rates = Array.isArray(sinaliteRates) ? sinaliteRates : [];
  const amount = round2(Number(apparel?.price) || 0);
  if (!apparel || !(amount > 0)) return rates;
  const apparelShipping = {
    source: APPAREL_SHIPPING_SOURCES.includes(apparel.source) ? apparel.source : "fallback_flat",
    serviceName: apparel.serviceName ? String(apparel.serviceName) : null,
    classId: apparel.classId ? String(apparel.classId) : null,
    deliveryDays: apparel.deliveryDays ? String(apparel.deliveryDays) : null,
    boxes: Number.isFinite(Number(apparel.boxes)) ? Number(apparel.boxes) : null,
  };
  return rates.map((r) => ({
    ...r,
    price: round2((parseFloat(r.price) || 0) + amount),
    apparelSurcharge: amount,
    apparelShipping,
    ...(apparel.token ? { apparelQuoteToken: apparel.token } : {}),
  }));
}

/**
 * Admin wording for how a SinaLite cart's apparel shipping was priced (order.shippingApparel), e.g.
 * "eShipper live rate: Purolator Ground, 2 days". Staff only, never shown to customers. "" for none.
 */
export function apparelShippingAdminNote(shippingApparel) {
  const a = shippingApparel && typeof shippingApparel === "object" ? shippingApparel : null;
  if (!a) return "";
  if (a.source === "local_flat") return "local delivery area, flat rate (ship with Huuneh / local courier)";
  if (a.source === "fallback_flat") return "flat rate, no live eShipper price was available (ship with eShipper)";
  if (a.source === "eshipper") {
    const what = [a.serviceName, a.deliveryDays].filter(Boolean).join(", ");
    return `eShipper live rate${what ? `: ${what}` : ""}`;
  }
  return "";
}
