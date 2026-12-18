// Checkout's "has the price changed?" checks (pure maths, no database: tests import this file).
//
// The cart keeps each line's price per piece, rounded to 4 decimals (that is what checkout sends
// back after a price update). For big lines, 4 decimals × quantity can land a cent or two away
// from the server's line total (e.g. 212 polos: 84.6958 × 212 = 17,955.5096 vs 17,955.52), so a
// plain "totals differ by more than a cent" check said "price updated" on every try and the line
// could never be checked out. The customer is always charged the server's total; these checks
// only decide whether the cart must be refreshed first.

const toCents = (n) => Math.round(n * 100);
export const round4 = (n) => Math.round(n * 10000) / 10000;

/**
 * True when the cart's line no longer matches today's price.
 *   cartPrice: the price per piece in the cart; cartQty: its quantity;
 *   serverPrice / serverTotal / serverQty: today's price per piece, line total and quantity.
 * A different quantity is always a change. Otherwise the line changed when the totals are more
 * than 1 cent apart AND the cart's price per piece is not just today's price rounded to
 * 4 decimals (the rounding the cart was given). A real change of a cent or more on the line,
 * beyond that rounding, is still caught.
 */
export function linePriceChanged({ cartPrice, cartQty, serverPrice, serverTotal, serverQty }) {
  const was = parseFloat(cartPrice);
  const qty = parseInt(cartQty, 10) || 0;
  if (qty !== serverQty) return true;
  if (!Number.isFinite(was)) return true;
  const centsApart = Math.abs(toCents(was * qty) - toCents(serverTotal));
  if (centsApart <= 1) return false;
  if (round4(was) !== round4(serverPrice)) return true;
  // Same 4-decimal price: the gap can only be that rounding, at most half of 0.0001 a piece
  // (0.005 cents × qty) plus a cent for rounding each total. Anything bigger is a real change.
  return centsApart > Math.ceil(qty * 0.005) + 1;
}

/**
 * Promo discount check at checkout: the discount the cart showed (sent with the promo) against
 * the one worked out on the server. True when they agree to within a cent.
 */
export function promoDiscountMatches(shown, server) {
  const s = parseFloat(shown);
  if (!Number.isFinite(s)) return false;
  return Math.abs(toCents(s) - toCents(Number(server) || 0)) <= 1;
}
