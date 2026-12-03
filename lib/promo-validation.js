// Server-side promo code rules, shared by /api/promo/validate (the cart's "Apply" button)
// and /api/checkout (which must never trust a discount amount sent by the browser).
//
// Customer-specific codes (promo.customerUid set) only work for that signed-in account.
// The caller passes `uid` from a VERIFIED Firebase ID token (see getVerifiedUid), never
// from the request body.
import { adminAuth } from "@/lib/firebase-admin";

const fail = (error, status = 400) => ({ valid: false, error, status });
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
 * @returns { valid: true, promo, discountAmount, eligibleSubtotal } | { valid: false, error, status }
 */
export async function validatePromo({ db, code, items = [], subtotal = 0, email = "", uid = null }) {
  if (!code || typeof code !== "string" || !code.trim()) return fail("Please enter a promo code.");
  if (!db) return fail("Database service unavailable.", 500);
  if (!Array.isArray(items)) items = [];

  const cleanCode = code.trim().toUpperCase();
  const snap = await db.collection("promoCodes").where("code", "==", cleanCode).limit(1).get();
  if (snap.empty) return fail(`Promo code "${cleanCode}" is invalid.`, 404);

  const promoDoc = snap.docs[0];
  const promo = { id: promoDoc.id, ...promoDoc.data() };

  // 0. Customer-specific codes: only the account it was issued to may use it.
  if (isCustomerSpecific(promo)) {
    if (!uid) return fail("This code is linked to a customer account. Please sign in to the account it was sent to.", 401);
    if (uid !== promo.customerUid) return fail(`Promo code "${cleanCode}" is invalid.`, 404);
  }

  // 1. Active
  if (promo.isActive === false) return fail("This promo code is currently inactive.");

  // 2. Expiry (end of the expiry day)
  if (promo.expiryDate) {
    const expiry = new Date(promo.expiryDate);
    expiry.setHours(23, 59, 59, 999);
    if (new Date() > expiry) return fail("This promo code has expired.");
  }

  // 3. Start date
  if (promo.startDate && new Date() < new Date(promo.startDate)) return fail("This promo code is not active yet.");

  // 4. Site-wide usage limit
  if (typeof promo.maxSiteUses === "number" && promo.maxSiteUses > 0 && (promo.usedCount || 0) >= promo.maxSiteUses) {
    return fail("This promo code has reached its maximum total usage limit.");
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
        return fail("You have already used this promo code (limit 1 per customer).");
      }
      if (promo.usageType === "multiple_per_customer" && promo.perCustomerLimit && usageCount >= promo.perCustomerLimit) {
        return fail(`You have reached the maximum limit of ${promo.perCustomerLimit} use(s) for this promo code.`);
      }
    }
  }

  // 6. Minimum order subtotal
  const cartSubtotal = parseFloat(subtotal) || items.reduce((a, i) => a + lineTotal(i), 0);
  if (promo.minOrderSubtotal && parseFloat(promo.minOrderSubtotal) > 0) {
    const minSub = parseFloat(promo.minOrderSubtotal);
    if (cartSubtotal < minSub) return fail(`Minimum order subtotal of $${minSub.toFixed(2)} CAD is required to use this code.`);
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
    if (!eligibleItems.length || eligibleSubtotal <= 0) return fail("This promo code is only valid for items in specific categories.");
  } else if (scope === "product") {
    const allowed = (promo.applicableProductIds || []).map(String);
    for (const item of items) {
      if (allowed.includes(String(item.productId))) {
        eligibleItems.push(item);
        eligibleSubtotal += lineTotal(item);
      }
    }
    if (!eligibleItems.length || eligibleSubtotal <= 0) return fail("This promo code is only valid for specific products.");
  }

  // 8. Discount
  const discountVal = parseFloat(promo.discountValue) || 0;
  let discountAmount = promo.discountType === "percentage"
    ? (eligibleSubtotal * Math.min(100, Math.max(0, discountVal))) / 100
    : Math.min(discountVal, eligibleSubtotal);
  discountAmount = Math.round(discountAmount * 100) / 100;
  if (discountAmount <= 0) return fail("Discount calculation resulted in $0.00.");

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
