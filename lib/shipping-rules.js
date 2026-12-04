// Shipping rules shared by the shipping quote (/api/shipping), checkout and the order splitter.

// A cart with print AND apparel is quoted print shipping only (see /api/shipping). When the
// apparel part is small, it still costs us to ship it, so a flat amount is built into every
// shipping rate offered. Shown to the customer as part of the one shipping price.
export const MIXED_CART_APPAREL_SURCHARGE = 10;
export const MIXED_CART_APPAREL_FREE_FROM = 150; // apparel subtotal at or above this: no surcharge

const lineTotal = (items) => items.reduce((acc, i) => acc + (parseFloat(i.price) || 0) * (parseInt(i.quantity) || 1), 0);

/** Surcharge (dollars) for a cart, given its print items and apparel items. */
export function mixedCartApparelSurcharge(printItems, apparelItems) {
  if (!printItems?.length || !apparelItems?.length) return 0;
  return lineTotal(apparelItems) < MIXED_CART_APPAREL_FREE_FROM ? MIXED_CART_APPAREL_SURCHARGE : 0;
}
