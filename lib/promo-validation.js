// Server-side promo code rules, shared by /api/promo/validate (the cart's "Apply" button)
// and /api/checkout (which must never trust a discount amount sent by the browser).
//
// Customer-specific codes (promo.customerUid set) only work for that signed-in account.
// The caller passes `uid` from a VERIFIED Firebase ID token (see getVerifiedUid), never
// from the request body.
import { adminAuth } from "@/lib/firebase-admin";
import { FREE_SHIPPING, appliesToOf, freeShippingEligibility, isFreeShippingPromo } from "@/lib/free-shipping-rules";

// code / params: stable error code for the Quebec French site (errors.<code> in
// lib/i18n/messages). The English `error` text is unchanged.
const fail = (error, status = 400, code = undefined, params = undefined) =>
  ({ valid: false, error, status, ...(code ? { code } : {}), ...(params ? { params } : {}) });
const FREE_SHIPPING_SCOPE_TEXT = {
  apparel: "This free shipping code is only valid on Custom Apparel orders.",
  print: "This free shipping code is only valid on Print Product orders.",
  all: "This free shipping code needs at least one product in your cart.",
};
const lineTotal = (i) => (parseFloat(i.price || 0) || 0) * (parseInt(i.quantity) || 1);

/** uid from "Authorization: Bearer <Firebase ID token>", or null when absent/invalid. */
export async function getVerifiedUid(req) {
  const header = req?.headers?.get("authorization") || "";
  const m = header.match(/^Bearer\s+(.+)$/i);
  if (!m || !adminAuth) return null;
  try {
    return (await adminAuth.verifyIdToken(m[1])).uid || null;
  } catch {
    return null;
  }
}

/** True when the promo is locked to one customer account. */
export const isCustomerSpecific = (promo) => Boolean(promo && promo.customerUid);

/**
 * @param db      Firestore Admin instance
 * @param code    promo code typed by the customer
 * @param items   cart items: { productId, price, quantity, categoryId?, category?, isApparel? }
 * @param subtotal cart subtotal (for minimum-order checks)
 * @param email   customer email (used for per-customer usage counts on public codes)
 * @param uid     VERIFIED uid of the signed-in customer, or null for guests
 * @returns { valid: true, promo, discountAmount, eligibleSubtotal, freeShipping?, freeShippingAppliesTo? }
 *          | { valid: false, error, status, code, params? }
 * A free_shipping code returns discountAmount 0 and freeShipping: true (also on promo); items may
 * carry priceKind (checkout) so apparel vs print is the server's call.
 */
export async function validatePromo({ db, code, items = [], subtotal = 0, email = "", uid = null }) {
  if (!code || typeof code !== "string" || !code.trim()) return fail("Please enter a promo code.", 400, "promo_empty");
  if (!db) return fail("Database service unavailable.", 500, "promo_unavailable");
  if (!Array.isArray(items)) items = [];

  const cleanCode = code.trim().toUpperCase();
  const snap = await db.collection("promoCodes").where("code", "==", cleanCode).limit(1).get();
  if (snap.empty) return fail(`Promo code "${cleanCode}" is invalid.`, 404, "promo_invalid", { code: cleanCode });

  const promoDoc = snap.docs[0];
  const promo = { id: promoDoc.id, ...promoDoc.data() };

  // 0. Customer-specific codes: only the account it was issued to may use it.
  if (isCustomerSpecific(promo)) {
    if (!uid) return fail("This code is linked to a customer account. Please sign in to the account it was sent to.", 401, "promo_sign_in");
    if (uid !== promo.customerUid) return fail(`Promo code "${cleanCode}" is invalid.`, 404, "promo_invalid", { code: cleanCode });
  }

  // 1. Active
  if (promo.isActive === false) return fail("This promo code is currently inactive.", 400, "promo_inactive");

  // 2. Expiry (end of the expiry day)
  if (promo.expiryDate) {
    const expiry = new Date(promo.expiryDate);
    expiry.setHours(23, 59, 59, 999);
    if (new Date() > expiry) return fail("This promo code has expired.", 400, "promo_expired");
  }

  // 3. Start date
  if (promo.startDate && new Date() < new Date(promo.startDate)) return fail("This promo code is not active yet.", 400, "promo_not_started");

  // 4. Site-wide usage limit
  if (typeof promo.maxSiteUses === "number" && promo.maxSiteUses > 0 && (promo.usedCount || 0) >= promo.maxSiteUses) {
    return fail("This promo code has reached its maximum total usage limit.", 400, "promo_max_uses");
  }

  // 5. Per-customer usage limit
  const normalizedEmail = String(email || "").trim().toLowerCase();
  if (promo.usageType === "one_per_customer" || (promo.usageType === "multiple_per_customer" && promo.perCustomerLimit)) {
    if (normalizedEmail || uid) {
      let usageCount = 0;
      if (normalizedEmail) {
        const byEmail = await db.collection("promoUsages")
          .where("promoCodeId", "==", promo.id)
          .where("customerEmail", "==", normalizedEmail)
          .get();
        usageCount = byEmail.size;
      }
      if (uid && usageCount === 0) {
        const byUser = await db.collection("promoUsages")
          .where("promoCodeId", "==", promo.id)
          .where("userId", "==", uid)
          .get();
        usageCount = byUser.size;
      }
      if (promo.usageType === "one_per_customer" && usageCount >= 1) {
        return fail("You have already used this promo code (limit 1 per customer).", 400, "promo_already_used");
      }
      if (promo.usageType === "multiple_per_customer" && promo.perCustomerLimit && usageCount >= promo.perCustomerLimit) {
        return fail(`You have reached the maximum limit of ${promo.perCustomerLimit} use(s) for this promo code.`, 400, "promo_customer_limit", { limit: promo.perCustomerLimit });
      }
    }
  }

  // 6. Minimum order subtotal
  const cartSubtotal = parseFloat(subtotal) || items.reduce((a, i) => a + lineTotal(i), 0);

  // Free Shipping codes (lib/free-shipping-rules.js): no discount on the products. The code is valid
  // when the cart holds products it covers (Custom Apparel, Print Products or all) and those
  // products reach its minimum; checkout works out the shipping it takes off.
  if (isFreeShippingPromo(promo)) {
    const appliesTo = appliesToOf(promo);
    const e = freeShippingEligibility({ items, appliesTo });
    if (!e.anyEligible) return fail(FREE_SHIPPING_SCOPE_TEXT[appliesTo], 400, "promo_free_shipping_scope", { code: cleanCode });
    const covered = appliesTo === "all" ? Math.max(cartSubtotal, e.eligibleSubtotal) : e.eligibleSubtotal;
    const minSub = parseFloat(promo.minOrderSubtotal) || 0;
    if (minSub > 0 && covered < minSub) {
      return appliesTo === "all"
        ? fail(`Minimum order subtotal of $${minSub.toFixed(2)} CAD is required to use this code.`, 400, "promo_minimum", { amount: `$${minSub.toFixed(2)}` })
        : fail(`Free shipping with this code needs $${minSub.toFixed(2)} CAD or more of eligible products in your cart.`, 400, "promo_free_shipping_minimum", { amount: `$${minSub.toFixed(2)}` });
    }
    return {
      valid: true,
      discountAmount: 0,
      eligibleSubtotal: e.eligibleSubtotal,
      freeShipping: true,
      freeShippingAppliesTo: appliesTo,
      promo: {
        id: promo.id,
        code: promo.code,
        description: promo.description || "",
        discountType: FREE_SHIPPING,
        discountValue: 0,
        scope: "site",
        discountAmount: 0,
        eligibleSubtotal: e.eligibleSubtotal,
        usageType: promo.usageType || "one_per_customer",
        customerSpecific: isCustomerSpecific(promo),
        freeShipping: true,
        freeShippingAppliesTo: appliesTo,
        minOrderSubtotal: minSub > 0 ? minSub : null,
      },
    };
  }

  if (promo.minOrderSubtotal && parseFloat(promo.minOrderSubtotal) > 0) {
    const minSub = parseFloat(promo.minOrderSubtotal);
    if (cartSubtotal < minSub) return fail(`Minimum order subtotal of $${minSub.toFixed(2)} CAD is required to use this code.`, 400, "promo_minimum", { amount: `$${minSub.toFixed(2)}` });
  }

  // 7. Scope: which items qualify
  let eligibleItems = [];
  let eligibleSubtotal = 0;
  const scope = promo.scope || "site";

  if (scope === "site") {
    eligibleItems = items;
    eligibleSubtotal = items.reduce((a, i) => a + lineTotal(i), 0);
  } else if (scope === "category") {
    const allowed = (promo.applicableCategoryIds || []).map((c) => String(c).toLowerCase().trim());
    const productCategoryMap = {};
    for (const pid of items.filter((i) => !i.categoryId).map((i) => String(i.productId))) {
      try {
        const pDoc = await db.collection("products").doc(pid).get();
        if (pDoc.exists) {
          const p = pDoc.data();
          productCategoryMap[pid] = String(p.categoryId || p.category || "");
        } else {
          const aDoc = await db.collection("apparel_products").doc(pid).get();
          if (aDoc.exists) {
            const a = aDoc.data();
            productCategoryMap[pid] = String(a.categoryId || a.category || "");
          }
        }
      } catch (e) {
        console.warn("Could not lookup product category:", pid, e.message);
      }
    }
    for (const item of items) {
      const catId = String(item.categoryId || productCategoryMap[String(item.productId)] || "").toLowerCase().trim();
      const catName = String(item.category || "").toLowerCase().trim();
      const match = (catId && allowed.includes(catId)) ||
        (catName && allowed.includes(catName)) ||
        (Boolean(item.isApparel) && allowed.some((c) => c === "apparel" || c.includes("apparel")));
      if (match) {
        eligibleItems.push(item);
        eligibleSubtotal += lineTotal(item);
      }
    }
    if (!eligibleItems.length || eligibleSubtotal <= 0) return fail("This promo code is only valid for items in specific categories.", 400, "promo_categories_only");
  } else if (scope === "product") {
    const allowed = (promo.applicableProductIds || []).map(String);
    for (const item of items) {
      if (allowed.includes(String(item.productId))) {
        eligibleItems.push(item);
        eligibleSubtotal += lineTotal(item);
      }
    }
    if (!eligibleItems.length || eligibleSubtotal <= 0) return fail("This promo code is only valid for specific products.", 400, "promo_products_only");
  }

  // 8. Discount
  const discountVal = parseFloat(promo.discountValue) || 0;
  let discountAmount = promo.discountType === "percentage"
    ? (eligibleSubtotal * Math.min(100, Math.max(0, discountVal))) / 100
    : Math.min(discountVal, eligibleSubtotal);
  discountAmount = Math.round(discountAmount * 100) / 100;
  if (discountAmount <= 0) return fail("Discount calculation resulted in $0.00.", 400, "promo_zero_discount");

  return {
    valid: true,
    discountAmount,
    eligibleSubtotal: Math.round(eligibleSubtotal * 100) / 100,
    promo: {
      id: promo.id,
      code: promo.code,
      description: promo.description || "",
      discountType: promo.discountType,
      discountValue: discountVal,
      scope: promo.scope,
      discountAmount,
      eligibleSubtotal: Math.round(eligibleSubtotal * 100) / 100,
      usageType: promo.usageType || "one_per_customer",
      customerSpecific: isCustomerSpecific(promo),
    },
  };
}
