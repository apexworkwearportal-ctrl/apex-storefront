// The offer in an abandoned-checkout reminder (pure: no database, safe in node tests), worked out from
// the promo code staff picked (promoCodes, looked up by /api/admin/orders/send-recovery-email):
//   percentage 15 → "15% OFF" / "15 % DE RABAIS", subject "Take 15% Off Your Pending Order - …"
//   flat 20       → "$20.00 OFF" / "20,00 $ DE RABAIS"
//   free_shipping → what it covers (Custom Apparel / Print Products / the whole order) and its minimum
// plus an optional minimum-order and expiry line. Strings: email.recovery.* (lib/i18n/messages/email.*).
import { emailDate, emailT, isFrenchLocale } from "./email-i18n.js";
import { appliesToOf, isFreeShippingPromo, promoMoney } from "./free-shipping-rules.js";

/** The recovery template a promo goes with: "free_shipping" or "discount". */
export const recoveryTemplateFor = (promo) => (isFreeShippingPromo(promo) ? "free_shipping" : "discount");

/** "discount_10" (older records and callers) is the "discount" template. */
export const normalizeRecoveryTemplate = (id) => (id === "discount_10" ? "discount" : id);

const emailOfOrder = (order) => String(order?.shippingAddress?.ShipEmail || order?.shippingAddress?.email || order?.userEmail || "").trim().toLowerCase();

/**
 * Why a promo can't go in this order's reminder (English, for staff), or null when it can: it must be
 * switched on, started, not expired, not used up, for everyone or for this order's customer, and of
 * the template's kind (template "free_shipping" needs a free-shipping code; "discount" a % or $ code;
 * no template: either).
 */
export function recoveryPromoProblem(promo, { order = null, template = null, now = new Date() } = {}) {
  if (!promo || !promo.code) return "That promo code doesn't exist.";
  const code = String(promo.code).toUpperCase();
  if (promo.isActive === false) return `Promo code ${code} is switched off.`;
  if (promo.startDate && now < new Date(promo.startDate)) return `Promo code ${code} has not started yet.`;
  if (promo.expiryDate) {
    const end = new Date(promo.expiryDate);
    end.setHours(23, 59, 59, 999);
    if (!Number.isNaN(end.getTime()) && now > end) return `Promo code ${code} has expired.`;
  }
  if (typeof promo.maxSiteUses === "number" && promo.maxSiteUses > 0 && (promo.usedCount || 0) >= promo.maxSiteUses) return `Promo code ${code} has been used up.`;
  if (promo.customerUid) {
    const email = emailOfOrder(order);
    const mine = (order?.userId && order.userId !== "guest" && order.userId === promo.customerUid) ||
      (email && String(promo.customerEmail || "").trim().toLowerCase() === email);
    if (!mine) return `Promo code ${code} belongs to another customer.`;
  }
  const t = normalizeRecoveryTemplate(template);
  const isFree = isFreeShippingPromo(promo);
  if (t === "free_shipping" && !isFree) return `Promo code ${code} is not a Free Shipping code.`;
  if (t === "discount" && (isFree || !["percentage", "flat"].includes(promo.discountType) || !(Number(promo.discountValue) > 0))) return `Promo code ${code} is not a % or $ discount code.`;
  return null;
}

/** The promos staff can pick for this order's reminder, as the modal lists them. */
export function recoveryPromoChoices(promos, order, now = new Date()) {
  return (Array.isArray(promos) ? promos : [])
    .filter((p) => !recoveryPromoProblem(p, { order, now }))
    .filter((p) => isFreeShippingPromo(p) || (["percentage", "flat"].includes(p.discountType) && Number(p.discountValue) > 0))
    .map((p) => ({
      id: p.id,
      code: String(p.code).toUpperCase(),
      discountType: p.discountType,
      discountValue: isFreeShippingPromo(p) ? 0 : Number(p.discountValue) || 0,
      minOrderSubtotal: Number(p.minOrderSubtotal) > 0 ? Number(p.minOrderSubtotal) : null,
      freeShippingAppliesTo: isFreeShippingPromo(p) ? appliesToOf(p) : null,
      expiryDate: p.expiryDate || null,
      customerSpecific: Boolean(p.customerUid),
    }))
    .sort((a, b) => a.code.localeCompare(b.code));
}

/** A promo's date ("2027-01-31" or an ISO time) as a Date at midday, so no time zone moves the day. */
function dayOf(value) {
  const s = String(value || "");
  const d = /^\d{4}-\d{2}-\d{2}$/.test(s) ? new Date(`${s}T12:00:00Z`) : new Date(s);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** The discount as text: "15%" / "15 %", "$20.00" / "20,00 $". */
export function discountValueText(promo, lang = "en") {
  const v = Number(promo?.discountValue) || 0;
  if (promo?.discountType === "flat") return promoMoney(v, lang, { cents: true });
  const n = Number.isInteger(v) ? String(v) : String(Math.round(v * 100) / 100);
  return isFrenchLocale(lang) ? `${n.replace(".", ",")} %` : `${n}%`;
}

/**
 * { template, code, value?, off?, subject, scope?, minLine, expiresLine } for the reminder email.
 * value / off: discount codes only; scope: free-shipping codes only. Lines are "" when not needed.
 */
export function recoveryOffer(promo, lang = "en") {
  const t = emailT(lang);
  const code = String(promo?.code || "").toUpperCase();
  const min = Number(promo?.minOrderSubtotal) > 0 ? promoMoney(promo.minOrderSubtotal, lang, { cents: true }) : null;
  const expiry = promo?.expiryDate ? dayOf(promo.expiryDate) : null;
  const expiresLine = expiry ? t("email.recovery.expires", { date: emailDate(expiry, lang) }) : "";
  if (isFreeShippingPromo(promo)) {
    const appliesTo = appliesToOf(promo);
    return {
      template: "free_shipping",
      code,
      appliesTo,
      subject: t("email.recovery.freeShipping.subject"),
      scope: t(`email.recovery.freeShipping.scope.${appliesTo}`),
      minLine: min ? t(`email.recovery.freeShipping.minOrder.${appliesTo}`, { amount: min }) : "",
      expiresLine,
    };
  }
  const value = discountValueText(promo, lang);
  return {
    template: "discount",
    code,
    value,
    off: t("email.recovery.discount.off", { value }),
    subject: t("email.recovery.discount.subject", { value }),
    minLine: min ? t("email.recovery.discount.minOrder", { amount: min }) : "",
    expiresLine,
  };
}
