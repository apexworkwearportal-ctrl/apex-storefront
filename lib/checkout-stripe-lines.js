// Stripe Checkout line items for an order (pure, no database), used by /api/checkout and
// /api/checkout/resume. The products line is the subtotal after the discount (as before), then
// shipping, then one line per tax (e.g. "GST 5%", "PST 7% (British Columbia)", "HST 13% (Ontario)").
// The line items always add up to the order's grandTotal to the cent.
import { isTaxBreakdown, taxLineDisplayName, toCents } from "./tax.js";

const line = (name, cents, description) => ({
  price_data: {
    currency: "cad",
    product_data: description ? { name, description } : { name },
    unit_amount: cents,
  },
  quantity: 1,
});

/**
 * order: { items, promoCode, totals: { discountedSubtotal, discount, shipping, tax }, taxBreakdown }
 * opts:  { productsName, shippingName, description }
 * Orders saved before 2026-12-20 have no taxBreakdown: their one tax amount stays one line.
 */
export function stripeLineItemsFor(order, { productsName, shippingName, description } = {}) {
  const t = order.totals || {};
  const lines = [
    line(productsName || "Print Order Subtotal", toCents(t.discountedSubtotal ?? t.subtotal), description),
    line(shippingName || "Shipping", toCents(t.shipping)),
  ];
  const b = order.taxBreakdown;
  if (isTaxBreakdown(b)) {
    for (const l of b.lines) lines.push(line(taxLineDisplayName(l, b), toCents(l.amount)));
  } else {
    lines.push(line("HST/GST Sales Tax", toCents(t.tax)));
  }
  return lines;
}

/** Sum of Stripe line items, in cents. */
export const stripeLineItemsTotalCents = (lines) => lines.reduce((a, l) => a + l.price_data.unit_amount * l.quantity, 0);

/**
 * Stripe Checkout custom_text showing Apex's GST/HST number under the Pay button, or null when no
 * number is set (Admin → Settings → Sales tax). Only the GST/HST number: it applies to every order.
 */
export function stripeCustomTextFor(registration) {
  const n = String(registration?.gstHst || "").trim();
  if (!/^\d{9} RT\d{4}$/.test(n)) return null;
  return { submit: { message: `Apex Workwear GST/HST No. ${n}` } };
}
