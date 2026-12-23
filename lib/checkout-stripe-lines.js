// Stripe Checkout line items for an order (pure, no database), used by /api/checkout and
// /api/checkout/resume. The products line is the subtotal after the discount (as before), then
// shipping, then one line per tax (e.g. "GST 5%", "PST 7% (British Columbia)", "HST 13% (Ontario)").
// The line items always add up to the order's grandTotal to the cent.
//
// lang "fr-CA" (orders placed on the Quebec French site, order.locale): French line names, tax
// names (TPS, TVQ, TVH, TVP, TVD) and custom text. Every lang defaults to "en" (unchanged).
import { isTaxBreakdown, taxLineDisplayName, toCents } from "./tax.js";

const isFrench = (lang) => /^fr/i.test(String(lang || ""));

const line = (name, cents, description) => ({
  price_data: {
    currency: "cad",
    product_data: description ? { name, description } : { name },
    unit_amount: cents,
  },
  quantity: 1,
});

/**
 * The names Stripe shows for the products and shipping lines, and the products description.
 *   { lang, promoCode, isPickup, serviceName, items, discount, resume }
 * discount: the discount as text ("12.50"), shown in the description when given.
 * freeShippingCode: a Free Shipping promo code that took shipping off ("Shipping: X (Free – CODE)").
 * resume: the wording /api/checkout/resume has always used ("Print Order (CODE Applied)",
 *         "Shipping: <method or Standard>", no discount in the description).
 */
export function stripeLineNames({ lang = "en", promoCode = "", isPickup = false, serviceName = "", items = [], discount = null, resume = false, freeShippingCode = "" } = {}) {
  const fr = isFrench(lang);
  const list = (Array.isArray(items) ? items : []).map((i) => `${i.name} (x${i.quantity})`).join(", ");
  const disc = discount !== null && discount !== undefined && discount !== "" ? (fr ? ` [Rabais : -$${discount}]` : ` [Discount: -$${discount}]`) : "";
  let productsName;
  if (fr) {
    productsName = promoCode ? `Commande d'impression (code ${promoCode} appliqué)` : "Sous-total de la commande d'impression";
  } else if (resume) {
    productsName = promoCode ? `Print Order (${promoCode} Applied)` : "Print Order Subtotal";
  } else {
    productsName = promoCode ? `Print Order Subtotal (${promoCode} Applied)` : "Print Order Subtotal";
  }
  let shippingName;
  if (resume) {
    const method = serviceName || "Standard"; // same word in French
    shippingName = fr ? `Livraison : ${method}` : `Shipping: ${method}`;
  } else if (isPickup) {
    shippingName = fr ? "Mode de réception : ramassage en magasin (gratuit)" : "Fulfillment: Store Pickup (Free)";
  } else {
    shippingName = fr ? `Livraison : ${serviceName}` : `Shipping: ${serviceName}`;
  }
  // A Free Shipping code took (some of) the shipping off: the line says so. A $0 line is fine for
  // Stripe Checkout (pickup orders have always sent one).
  if (freeShippingCode && !isPickup) shippingName += fr ? ` (gratuite – ${freeShippingCode})` : ` (Free – ${freeShippingCode})`;
  return { productsName, shippingName, description: list + disc };
}

/**
 * order: { items, promoCode, totals: { discountedSubtotal, discount, shipping, tax }, taxBreakdown }
 * opts:  { productsName, shippingName, description, lang }
 * Orders saved before 2026-12-20 have no taxBreakdown: their one tax amount stays one line.
 */
export function stripeLineItemsFor(order, { productsName, shippingName, description, lang = "en" } = {}) {
  const fr = isFrench(lang);
  const t = order.totals || {};
  const lines = [
    line(productsName || (fr ? "Sous-total de la commande d'impression" : "Print Order Subtotal"), toCents(t.discountedSubtotal ?? t.subtotal), description),
    line(shippingName || (fr ? "Livraison" : "Shipping"), toCents(t.shipping)),
  ];
  const b = order.taxBreakdown;
  if (isTaxBreakdown(b)) {
    for (const l of b.lines) lines.push(line(taxLineDisplayName(l, b, lang), toCents(l.amount)));
  } else {
    lines.push(line(fr ? "Taxe de vente TPS/TVH" : "HST/GST Sales Tax", toCents(t.tax)));
  }
  return lines;
}

/** Sum of Stripe line items, in cents. */
export const stripeLineItemsTotalCents = (lines) => lines.reduce((a, l) => a + l.price_data.unit_amount * l.quantity, 0);

/**
 * Stripe Checkout custom_text showing Apex's GST/HST number under the Pay button, or null when no
 * number is set (Admin → Settings → Sales tax). Only the GST/HST number: it applies to every order.
 * lang "fr-CA": "No de TPS/TVH d'Apex Workwear : …".
 */
export function stripeCustomTextFor(registration, lang = "en") {
  const n = String(registration?.gstHst || "").trim();
  if (!/^\d{9} RT\d{4}$/.test(n)) return null;
  if (isFrench(lang)) return { submit: { message: `No de TPS/TVH d'Apex Workwear : ${n}` } };
  return { submit: { message: `Apex Workwear GST/HST No. ${n}` } };
}

/** Stripe Checkout's page language for an order locale: "fr-CA" for French, else "en". */
export const stripeLocaleFor = (lang) => (isFrench(lang) ? "fr-CA" : "en");
