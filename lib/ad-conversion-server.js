// Server side of the Google Ads purchase conversion (rules in lib/ad-conversion.js).
// Used by GET /api/checkout/confirm. A checkout is marked in adConversions/{checkoutId} with
// create(), which fails if the doc exists, so it is reported exactly once (refreshes, the back
// button, another browser). Nothing is ever added to the order documents for this.
import { adminAuth, adminDb } from "@/lib/firebase-admin";
import { getVerifiedUid } from "@/lib/promo-validation";
import { cleanAreas } from "@/lib/admin-areas";
import { isLocalMachine } from "@/lib/local-preview";
import { adsConfig, decideAdConversion, isLocalHostname } from "@/lib/ad-conversion";
import { stripePaymentTimeMs } from "@/lib/order-finalize";

export const AD_CONVERSIONS = "adConversions";
const SAFE_ID = /^[A-Za-z0-9_-]{1,160}$/;

/**
 * True when this account is an admin (custom claim or users/{uid}.role) or limited staff; false
 * for a customer; null when it could not be checked (Auth or Firestore error), which blocks the
 * report, so a staff test purchase is never reported because of a passing error.
 */
async function isStaffUid(uid) {
  if (!uid || uid === "guest") return false;
  if (adminAuth) {
    try {
      const user = await adminAuth.getUser(uid);
      const claims = user?.customClaims || {};
      if (claims.admin === true || cleanAreas(claims.staff).length > 0) return true;
    } catch (e) {
      // A deleted account has no claims: go on to the users document. Anything else: unknown.
      if (e?.code !== "auth/user-not-found") {
        console.warn("[ad-conversion] staff check failed:", e.message);
        return null;
      }
    }
  }
  if (adminDb) {
    try {
      const snap = await adminDb.collection("users").doc(uid).get();
      if (snap.exists && snap.data()?.role === "admin") return true;
    } catch (e) {
      console.warn("[ad-conversion] staff check failed:", e.message);
      return null;
    }
  }
  return false;
}

/**
 * The order was placed by staff, or the confirmation page was opened by a signed-in staff account:
 * true; nobody staff: false; could not be checked: null.
 */
async function staffInvolved(req, orders) {
  const ids = new Set((orders || []).map((o) => o?.userId).filter((u) => u && u !== "guest"));
  let viewer = null;
  try {
    viewer = await getVerifiedUid(req);
  } catch (e) {
    console.warn("[ad-conversion] sign-in check failed:", e.message);
    return null;
  }
  if (viewer) ids.add(viewer);
  let unknown = false;
  for (const uid of ids) {
    const s = await isStaffUid(uid);
    if (s === true) return true;
    if (s === null) unknown = true;
  }
  return unknown ? null : false;
}

/**
 * When Stripe took the payment (ms), for the 24 hour limit: the order's own paidAt is when it was
 * saved, which can be days later. undefined when there is no Stripe session to ask (the decision
 * then uses the order's times; test / stand-in orders are blocked anyway); null when Stripe could
 * not tell (blocks the report).
 */
async function paymentTimeOf(orders) {
  const sessionId = (orders || []).map((o) => o?.stripeSessionId).find((x) => typeof x === "string" && x.startsWith("cs_"));
  if (!sessionId) return undefined;
  try {
    return await stripePaymentTimeMs(sessionId);
  } catch (e) {
    console.warn("[ad-conversion] Stripe payment time not read:", e.message);
    return null;
  }
}

function localRequest(req) {
  let host = "";
  try {
    host = req.nextUrl?.hostname || new URL(req.url).hostname;
  } catch { /* no host */ }
  return isLocalHostname(host) || isLocalMachine();
}

/**
 * The browser's instructions for a confirmed checkout.
 *  Live:      { report, sendTo?, value, currency, transactionId, purchase }; when report is true
 *             the checkout is now marked in adConversions and will never be reported again.
 *  Test mode: { test: true, wouldReport, reasons, payload, alreadyReported }; nothing is written.
 */
export async function adConversionForCheckout(req, orders, { testMode = false, source = "confirm" } = {}) {
  const config = adsConfig(process.env);
  const staff = await staffInvolved(req, orders);
  let base = { orders, config, localRequest: localRequest(req), staff };
  // Stripe's payment time, asked only when nothing else already rules the checkout out.
  if (decideAdConversion(base).purchase) base = { ...base, paymentTimeMs: await paymentTimeOf(orders) };

  if (testMode) {
    const probe = decideAdConversion(base);
    let alreadyReported = null;
    if (adminDb && probe.checkoutId && SAFE_ID.test(probe.checkoutId)) {
      try {
        alreadyReported = (await adminDb.collection(AD_CONVERSIONS).doc(probe.checkoutId).get()).exists;
      } catch (e) {
        console.warn("[ad-conversion] dry-run read failed:", e.message);
      }
    }
    const d = decideAdConversion({ ...base, alreadyReported });
    return {
      test: true,
      wouldReport: d.wouldReport,
      wouldSendPurchase: d.purchase,
      reasons: d.reasons.map((r) => r.message),
      reasonCodes: d.reasons.map((r) => r.code),
      alreadyReported,
      payload: d.payload,
      note: "Dry run: nothing was saved and nothing was sent to Google.",
    };
  }

  const d = decideAdConversion(base);
  const p = d.payload || {};
  const answer = { report: false, purchase: false, value: p.value ?? 0, currency: p.currency || "CAD", transactionId: p.transactionId || "" };
  if (!d.purchase) return answer; // not paid, too old, a test, staff: nothing at all
  if (!d.wouldReport) {
    // Only the label is missing: no Ads conversion and no mark (so it can be reported once the
    // label is set, within 24h). The Merchant Center purchase event may still go (browser-guarded).
    return { ...answer, purchase: true };
  }
  if (!adminDb || !d.checkoutId || !SAFE_ID.test(d.checkoutId)) return answer;

  const first = orders[0] || {};
  try {
    await adminDb.collection(AD_CONVERSIONS).doc(d.checkoutId).create({
      orderCode: String(first.orderCode || ""),
      value: p.value,
      currency: p.currency,
      createdAt: new Date().toISOString(),
      hadGclid: Boolean(first.adAttribution?.gclid),
      hadAdClick: Boolean(first.adAttribution?.gclid || first.adAttribution?.gbraid || first.adAttribution?.wbraid),
      source: String(source).slice(0, 40),
    });
  } catch (e) {
    // ALREADY_EXISTS (code 6): reported before. Any other failure: report nothing rather than risk
    // a second conversion.
    if (e?.code !== 6 && !/already exists/i.test(String(e?.message))) console.error("[ad-conversion] could not mark:", e.message);
    return answer;
  }
  return { ...answer, report: true, purchase: true, sendTo: p.sendTo };
}
