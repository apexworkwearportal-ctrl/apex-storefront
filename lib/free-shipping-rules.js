// Free Shipping promo codes (promoCodes.discountType "free_shipping"): the pure rules, shared by the
// promo check (lib/promo-validation.js), checkout (/api/checkout), the cart, the admin promos API
// and the site banner (components/Header.js). No database here: safe in the browser and in node tests.
//
// A free-shipping promo has:
//   freeShippingAppliesTo: "apparel" | "print" | "all"   which products ship free
//   minOrderSubtotal: number | null                        the products it covers must reach this
//   discountValue 0, scope "site", never tied to one customer (it is the code shown on the banner).
// Only one can be active at a time (activeFreeShippingConflict); it fills the banner on top of the nav.

export const FREE_SHIPPING = "free_shipping";
export const FREE_SHIPPING_SCOPES = ["apparel", "print", "all"];

export const isFreeShippingPromo = (promo) => promo?.discountType === FREE_SHIPPING;

/** "apparel" | "print" | "all", or null when the value is not one of them. */
export function normalizeAppliesTo(value) {
  const v = String(value || "").trim().toLowerCase();
  return FREE_SHIPPING_SCOPES.includes(v) ? v : null;
}

/** What a promo covers; older or hand-made records without the field cover everything. */
export const appliesToOf = (promo) => normalizeAppliesTo(promo?.freeShippingAppliesTo) || "all";

const APPAREL_KINDS = new Set(["ss", "apparel"]);
const PRINT_KINDS = new Set(["print", "roll-label", "custom"]);

/**
 * "apparel" or "print" for one cart / order item. At checkout the server's priceKind decides
 * (lib/checkout-pricing.js: ss / apparel = apparel; print / roll-label / custom = print); in the
 * cart (no priceKind) the item's own apparel flags are used.
 */
export function itemShipKind(item) {
  const kind = String(item?.priceKind || "");
  if (APPAREL_KINDS.has(kind)) return "apparel";
  if (PRINT_KINDS.has(kind)) return "print";
  const isApparel = item?.isApparel === true || item?.isApparel === "true" ||
    /^ss-\d+$/.test(String(item?.productId ?? "")) ||
    String(item?.category || "").toLowerCase() === "apparel" || String(item?.categoryId || "").toLowerCase() === "apparel";
  return isApparel ? "apparel" : "print";
}

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const itemTotal = (i) => {
  const line = i?.lineTotal ?? i?.serverTotal;
  if (line !== undefined && line !== null && line !== "" && Number.isFinite(Number(line))) return Math.max(0, Number(line));
  return (parseFloat(i?.price || 0) || 0) * (parseInt(i?.quantity) || 1);
};

/** True when an item is covered by a promo that applies to `appliesTo`. */
export const itemCovered = (item, appliesTo) => appliesTo === "all" || itemShipKind(item) === appliesTo;

/**
 * Which items a free-shipping promo covers:
 * { eligibleItems, eligibleSubtotal, allEligible, anyEligible, kinds: { apparel, print } }.
 */
export function freeShippingEligibility({ items = [], appliesTo = "all" } = {}) {
  const list = Array.isArray(items) ? items : [];
  const scope = normalizeAppliesTo(appliesTo) || "all";
  const eligibleItems = list.filter((i) => itemCovered(i, scope));
  const kinds = { apparel: list.some((i) => itemShipKind(i) === "apparel"), print: list.some((i) => itemShipKind(i) === "print") };
  return {
    eligibleItems,
    eligibleSubtotal: round2(eligibleItems.reduce((a, i) => a + itemTotal(i), 0)),
    allEligible: list.length > 0 && eligibleItems.length === list.length,
    anyEligible: eligibleItems.length > 0,
    kinds,
  };
}

/**
 * How much of the chosen shipping rate a free-shipping promo takes off (dollars, to the cent), and the
 * apparel part of the shipping still charged (saved as shippingApparelSurcharge; the order splitter
 * gives it to the apparel part of a split order).
 *   rate: { price, classType?, apparelSurcharge? } (the rate checkout worked out again)
 * Rules:
 *   - every item covered ("all", or the cart holds only covered items): the whole rate;
 *   - nothing covered: nothing;
 *   - SinaLite print + apparel (one SinaLite rate, the apparel part is rate.apparelSurcharge, the
 *     apparel's by-address shipping, any amount; lib/shipping-rules.js):
 *     apparel → the apparel part; print → the rest;
 *   - any other mix (one in-house / eShipper rate for apparel + in-house print): the covered items'
 *     share of the products subtotal.
 * Returns { waived, apparelSurcharge }.
 */
export function freeShippingWaived({ rate, items = [], appliesTo = "all" } = {}) {
  const price = Math.max(0, round2(parseFloat(rate?.price) || 0));
  const surcharge = Math.min(Math.max(0, round2(parseFloat(rate?.apparelSurcharge) || 0)), price);
  const scope = normalizeAppliesTo(appliesTo) || "all";
  const e = freeShippingEligibility({ items, appliesTo: scope });
  if (price <= 0) return { waived: 0, apparelSurcharge: 0 };
  if (scope === "all" || e.allEligible) return { waived: price, apparelSurcharge: 0 };
  if (!e.anyEligible) return { waived: 0, apparelSurcharge: surcharge };
  if (rate?.classType === "sinalite" || surcharge > 0) {
    return scope === "apparel"
      ? { waived: surcharge, apparelSurcharge: 0 }
      : { waived: round2(price - surcharge), apparelSurcharge: surcharge };
  }
  const total = (Array.isArray(items) ? items : []).reduce((a, i) => a + itemTotal(i), 0);
  const share = total > 0 ? e.eligibleSubtotal / total : 0;
  return { waived: Math.min(price, round2(price * share)), apparelSurcharge: 0 };
}

/** End of a promo's expiry day, as lib/promo-validation.js counts it (server time). */
function expiryEnd(expiryDate) {
  const end = new Date(expiryDate);
  if (Number.isNaN(end.getTime())) return null;
  end.setHours(23, 59, 59, 999);
  return end;
}

/** True when the promo can be used today: switched on, started, not past its expiry day. */
export function promoLiveNow(promo, now = new Date()) {
  if (!promo || promo.isActive === false || promo.active === false) return false;
  if (promo.startDate && now < new Date(promo.startDate)) return false;
  const end = promo.expiryDate ? expiryEnd(promo.expiryDate) : null;
  if (end && now > end) return false;
  return true;
}

/**
 * Only one free-shipping code may be switched on. `next` is the promo as it would be saved
 * ({ id?, discountType, isActive }); `promos` the saved ones. Returns the other active free-shipping
 * promo (the one to turn off first) or null when saving is fine.
 */
export function activeFreeShippingConflict(promos, next) {
  if (!isFreeShippingPromo(next) || next.isActive === false) return null;
  return (Array.isArray(promos) ? promos : []).find((p) =>
    p && isFreeShippingPromo(p) && p.isActive !== false && String(p.id ?? "") !== String(next.id ?? "")) || null;
}

/** The message the admin API gives for a second active free-shipping code (409). */
export const freeShippingConflictMessage = (other) =>
  `Only one Free Shipping code can be active at a time. Turn off ${other?.code || "the other one"} first.`;

/**
 * The public summary of the active free-shipping promo (settings/freeShippingPromo, read by the
 * banner): no counts, no customers, nothing private.
 */
export function freeShippingSummary(promo, now = new Date()) {
  if (!promo || !isFreeShippingPromo(promo) || promo.isActive === false) {
    return { active: false, code: null, appliesTo: null, minOrder: null, startDate: null, expiryDate: null, updatedAt: now.toISOString() };
  }
  const min = parseFloat(promo.minOrderSubtotal);
  return {
    active: true,
    code: String(promo.code || "").toUpperCase(),
    appliesTo: appliesToOf(promo),
    minOrder: Number.isFinite(min) && min > 0 ? round2(min) : null,
    startDate: promo.startDate || null,
    expiryDate: promo.expiryDate || null,
    updatedAt: now.toISOString(),
  };
}

/** The summary as the banner gets it: { code, appliesTo, minOrder } while live today, else null. */
export function bannerPromoFrom(summary, now = new Date()) {
  if (!summary || summary.active !== true || !summary.code) return null;
  if (!promoLiveNow({ isActive: true, startDate: summary.startDate, expiryDate: summary.expiryDate }, now)) return null;
  return { code: String(summary.code), appliesTo: normalizeAppliesTo(summary.appliesTo) || "all", minOrder: Number(summary.minOrder) > 0 ? Number(summary.minOrder) : null };
}

const isFr = (lang) => /^fr/i.test(String(lang || ""));

/**
 * Money for marketing text: English "$150" / "$149.99", French "150 $" / "149,99 $" (whole dollars
 * without cents unless `cents` is true).
 */
export function promoMoney(n, lang = "en", { cents = false } = {}) {
  const v = Math.max(0, Number(n) || 0);
  const whole = Math.round(v * 100) % 100 === 0;
  const fixed = cents || !whole ? v.toFixed(2) : String(Math.round(v));
  const [int, dec] = fixed.split(".");
  if (isFr(lang)) {
    const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, "\u00a0");
    return `${grouped}${dec ? `,${dec}` : ""}\u00a0$`;
  }
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `$${grouped}${dec ? `.${dec}` : ""}`;
}

/**
 * The banner line on top of the nav for the active promo ({ code, appliesTo, minOrder }), with the
 * header's t(): nav.announcements.freeShipping ("… on {scope} orders over {min} | Use code {code}")
 * or freeShippingNoMin when there is no minimum. null when there is no promo.
 */
export function freeShippingBannerText(t, promo, lang = "en") {
  if (!promo || !promo.code || typeof t !== "function") return null;
  const scope = t(`nav.announcements.freeShippingScope.${normalizeAppliesTo(promo.appliesTo) || "all"}`);
  const min = Number(promo.minOrder) > 0 ? promoMoney(promo.minOrder, lang) : null;
  return min
    ? t("nav.announcements.freeShipping", { scope, min, code: promo.code })
    : t("nav.announcements.freeShippingNoMin", { scope, code: promo.code });
}

/** The announcements the header rotates: the free-shipping one only while a promo is live. */
export const headerAnnouncements = (keys, hasFreeShipping) =>
  (Array.isArray(keys) ? keys : []).filter((k) => k !== "freeShipping" || hasFreeShipping);
