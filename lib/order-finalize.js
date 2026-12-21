// Turning a paid checkout (pendingOrders/{id}) into real orders. Used by both the success page
// call (/api/checkout/confirm) and the Stripe webhook, so a mixed cart is always split the same
// way, whichever arrives first, and never processed twice.
import { adminDb } from "@/lib/firebase-admin";
import { printFilesOf } from "@/lib/artwork";
import { FieldValue } from "firebase-admin/firestore";
import { placeOrder } from "@/lib/sinalite";
import { sendOrderConfirmationEmail } from "@/lib/emails";
import { splitOrderIfNeeded } from "@/lib/order-splitter";
import { getStripeConfig } from "@/lib/stripe";
import { orderCodeCandidates } from "@/lib/apparel-orders";
import { normalizeCountryCode, normalizeStateCode, formatPostalCode, getSinaliteBillingInfo } from "@/lib/location-data";
import { schedulePaidOrderUploads } from "@/lib/upload-promote-server";

export async function recordPromoUsage(order) {
  if (!order.promoCode || !order.promoCode.code || !adminDb) return;
  try {
    const promoCode = String(order.promoCode.code).trim().toUpperCase();
    const promoId = order.promoCode.id;
    const customerEmail = (order.shippingAddress?.ShipEmail || order.shippingAddress?.email || order.userEmail || "").trim().toLowerCase();
    const userId = order.userId && order.userId !== "guest" ? order.userId : null;

    // Check if usage already recorded for this orderId to avoid duplicate counting
    const existing = await adminDb.collection("promoUsages")
      .where("orderId", "==", order.id)
      .limit(1)
      .get();

    if (existing.empty) {
      await adminDb.collection("promoUsages").add({
        promoCodeId: promoId || null,
        promoCode: promoCode,
        orderId: order.id,
        userId: userId,
        customerEmail: customerEmail,
        discountAmount: parseFloat(order.promoCode.discountAmount || 0),
        usedAt: new Date()
      });

      // Increment usedCount on promoCode document
      if (promoId) {
        await adminDb.collection("promoCodes").doc(promoId).update({
          usedCount: FieldValue.increment(1),
          updatedAt: new Date().toISOString()
        });
      } else {
        const pQuery = await adminDb.collection("promoCodes").where("code", "==", promoCode).limit(1).get();
        if (!pQuery.empty) {
          await pQuery.docs[0].ref.update({
            usedCount: FieldValue.increment(1),
            updatedAt: new Date().toISOString()
          });
        }
      }
      console.log(`✓ Recorded promo usage for ${promoCode} on order ${order.id}`);
    }
  } catch (err) {
    console.warn("Could not record promo usage:", err.message);
  }
}

export function formatSinaliteOrderPayload(ord) {
  // 1. Format Items
  const items = (ord.items || [])
    .filter(item => !item.isCustom && !isNaN(parseInt(item.productId)))
    .map(item => {
      let optionsObj = {};
      if (item.selectedOptionMap && typeof item.selectedOptionMap === "object") {
        Object.entries(item.selectedOptionMap).forEach(([gName, val]) => {
          optionsObj[gName] = String(val);
        });
      } else if (item.options && typeof item.options === "object" && !Array.isArray(item.options)) {
        optionsObj = { ...item.options };
      }

      // Only real artwork: never the product photo (orders can be placed without artwork).
      const files = printFilesOf(item);

      return {
        productId: parseInt(item.productId),
        options: optionsObj,
        files: files
      };
    });

  // 2. Format Shipping Info (Provided dynamically by Customer)
  const addr = ord.shippingAddress || {};
  const fullName = addr.ShipName || addr.fullName || addr.name || "Customer";
  const nameParts = fullName.trim().split(" ");
  const shipFName = addr.ShipFName || nameParts[0] || "Customer";
  const shipLName = addr.ShipLName || nameParts.slice(1).join(" ") || "Customer";

  const shipCountry = normalizeCountryCode(addr.ShipCountry || addr.country || "CA");
  const shipState = normalizeStateCode(addr.ShipState || addr.state || "ON", shipCountry);
  const shipZip = formatPostalCode(addr.ShipZip || addr.zip || "L4W 4K1", shipCountry);

  let shipMethod = ord.shippingMethod || addr.ShipMethod || "UPS Standard";
  if (!shipMethod || shipMethod.includes("Courier") || shipMethod.includes("Standard Express")) {
    shipMethod = "UPS Standard";
  }

  const shippingInfo = {
    ShipFName: shipFName,
    ShipLName: shipLName,
    ShipEmail: addr.ShipEmail || addr.email || ord.userEmail || "support@apexworkwear.ca",
    ShipAddr: addr.ShipAddr || addr.ShipAddress1 || addr.address || "1515 Britannia Rd E Unit 15",
    ShipAddr2: addr.ShipAddr2 || addr.apartment || "",
    ShipCity: addr.ShipCity || addr.city || "Mississauga",
    ShipState: shipState,
    ShipZip: shipZip,
    ShipCountry: shipCountry,
    ShipPhone: addr.ShipPhone || addr.phone || "4165550199",
    ShipMethod: shipMethod
  };

  // 3. Format Billing Info (Hardcoded Store Admin / Company Billing Info for SinaLite Invoices)
  const billingInfo = getSinaliteBillingInfo(ord.adminBillingInfo || null);

  const notes = ord.notes || `Order ${ord.id}`;

  return { items, shippingInfo, billingInfo, notes };
}

/**
 * The order code for a checkout: AWM- + the last 7 characters of its id (also the S&S PO number).
 * If another checkout already has that code, a longer tail of the id is used, so it stays unique.
 */
export async function assignOrderCode(checkoutId) {
  const candidates = orderCodeCandidates(checkoutId);
  if (!adminDb) return candidates[0] || null;
  for (const code of candidates) {
    const taken = await adminDb.collection("orders").where("orderCode", "==", code).limit(5).get();
    const others = taken.docs.filter((d) => String(d.data().parentOrderId || d.id).replace(/-(SINALITE|CUSTOM|APPAREL|PRINT)$/i, "") !== checkoutId);
    if (others.length === 0) return code;
  }
  return candidates[candidates.length - 1] || null;
}

// Order ids a checkout can end up under: whole, or split into parts (older splits used -PRINT).
const PART_SUFFIXES = ["", "-SINALITE", "-CUSTOM", "-APPAREL", "-PRINT"];
const STUCK_MS = 5 * 60 * 1000;

export async function findFinalizedOrders(checkoutId) {
  if (!adminDb || !checkoutId) return [];
  const snaps = await Promise.all(PART_SUFFIXES.map((s) => adminDb.collection("orders").doc(`${checkoutId}${s}`).get()));
  return snaps.filter((s) => s.exists).map((s) => ({ id: s.id, ...s.data() }));
}

/**
 * True only when Stripe says this Checkout Session is paid and belongs to this pending order.
 * The success page link can be opened by anyone who knows the order id, so it is never
 * taken as proof of payment on its own.
 */
export async function isStripeSessionPaid(pendingId, sessionId, pending) {
  if (!pendingId || !sessionId) return false;
  if (pending?.stripeSessionId && pending.stripeSessionId !== sessionId) return false;
  const { stripe } = await getStripeConfig();
  if (!stripe) return false;
  const session = await stripe.checkout.sessions.retrieve(sessionId);
  return Boolean(session && session.payment_status === "paid" && session.metadata?.pendingOrderId === pendingId);
}

/**
 * When Stripe took the payment for a Checkout session, in ms (the charge time, else the payment's
 * creation time), or null when it can't be told (read only; used by the Google Ads conversion's
 * 24 hour limit, lib/ad-conversion-server.js). Throws when Stripe can't be reached.
 */
export async function stripePaymentTimeMs(sessionId) {
  if (!sessionId) return null;
  const { stripe } = await getStripeConfig();
  if (!stripe) return null;
  const session = await stripe.checkout.sessions.retrieve(sessionId, { expand: ["payment_intent.latest_charge"] });
  if (!session || session.payment_status !== "paid") return null;
  const pi = session.payment_intent && typeof session.payment_intent === "object" ? session.payment_intent : null;
  const charge = pi && pi.latest_charge && typeof pi.latest_charge === "object" ? pi.latest_charge : null;
  const seconds = (charge && Number(charge.created)) || (pi && Number(pi.created)) || null;
  return Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : null;
}

/**
 * Turns a paid pending checkout into orders: split into print / in-house print / apparel parts
 * when the cart was mixed, optionally auto-submitted to SinaLite, emails sent, promo recorded.
 * Safe to call more than once (webhook + success page): only one call does the work, and a
 * part that is already saved is never written or submitted again.
 * Returns { orders, alreadyHandled }.
 */
export async function finalizePaidCheckout(pendingId, { stripeSessionId = null, source = "confirm" } = {}) {
  if (!adminDb) throw new Error("Firestore Admin is not initialized");
  const pendingRef = adminDb.collection("pendingOrders").doc(pendingId);

  // Claim it, so the webhook and the success page don't both process it.
  const pending = await adminDb.runTransaction(async (tx) => {
    const snap = await tx.get(pendingRef);
    if (!snap.exists) return null;
    const data = snap.data();
    const at = data.finalizingAt?.toMillis ? data.finalizingAt.toMillis() : (data.finalizingAt ? new Date(data.finalizingAt).getTime() : 0);
    if (at && Date.now() - at < STUCK_MS) return null; // someone else is on it
    tx.update(pendingRef, { finalizingAt: new Date(), finalizingBy: source });
    return data;
  });
  if (!pending) return { orders: await findFinalizedOrders(pendingId), alreadyHandled: true };

  const { finalizingAt: _a, finalizingBy: _b, ...pendingData } = pending;
  const now = new Date();
  let orderCode = null;
  try {
    orderCode = await assignOrderCode(pendingId);
  } catch (codeErr) {
    console.warn("Could not assign order code:", codeErr.message);
  }
  const baseOrder = {
    ...pendingData,
    id: pendingId,
    orderCode,
    paymentStatus: "paid",
    stripeSessionId: stripeSessionId || pendingData.stripeSessionId || null,
    confirmedAt: now,
    paidAt: now,
  };

  // baseOrder carries everything saved at checkout, including totals and the per-province
  // taxBreakdown. A split gives each part its share of every tax line (taxBreakdown) and keeps the
  // whole order's breakdown beside it (parentTaxBreakdown), as with totals / parentTotals.
  const parts = splitOrderIfNeeded(baseOrder);

  let autoSubmitSinalite = false;
  try {
    const fulSnap = await adminDb.collection("settings").doc("fulfillment").get();
    if (fulSnap.exists) autoSubmitSinalite = !!fulSnap.data().autoSubmitSinalite;
  } catch (fErr) {
    console.warn("Could not load fulfillment settings:", fErr.message);
  }

  const saved = [];
  for (const ord of parts) {
    const ref = adminDb.collection("orders").doc(ord.id);
    const existing = await ref.get();
    if (existing.exists) { // saved by an earlier, interrupted run: keep it as it is
      saved.push({ id: existing.id, ...existing.data() });
      continue;
    }

    let sinaliteOrderId = null;
    if (ord.fulfillmentType === "sinalite" && autoSubmitSinalite) {
      try {
        const { items, shippingInfo, billingInfo, notes } = formatSinaliteOrderPayload(ord);
        // Items ordered without artwork: hold the order for the admin instead of sending it to print.
        const waitingForArtwork = items.some((i) => i.files.length === 0);
        if (waitingForArtwork) console.log(`Order ${ord.id} is waiting for artwork: not auto-submitted.`);
        if (items.length > 0 && !waitingForArtwork) {
          const sinaliteRes = await placeOrder(items, shippingInfo, billingInfo, notes);
          if (sinaliteRes && (sinaliteRes.orderId || sinaliteRes.order_id || sinaliteRes.id)) {
            sinaliteOrderId = String(sinaliteRes.orderId || sinaliteRes.order_id || sinaliteRes.id);
          }
        }
      } catch (err) {
        console.error("SinaLite automatic order placement failed:", err.message);
      }
    }

    const finalizedDoc = {
      ...ord,
      status: ord.fulfillmentType === "sinalite"
        ? (sinaliteOrderId ? "submitted" : "pending_submission")
        : "pending_apparel_fulfillment",
      sinaliteOrderId,
      autoSubmitEnabled: autoSubmitSinalite,
    };

    await ref.set(finalizedDoc);
    saved.push(finalizedDoc);

    try {
      await sendOrderConfirmationEmail(finalizedDoc);
    } catch (emailErr) {
      console.error("Email sending failed during confirmation:", emailErr.message);
    }
  }

  try {
    await pendingRef.delete();
  } catch (delErr) {
    console.warn("Could not delete pending order ref:", delErr.message);
  }

  await recordPromoUsage(baseOrder);
  // Paid: keep its uploaded files for good (B2 pending/ → orders/). Runs after the reply, never throws.
  schedulePaidOrderUploads(baseOrder, { source });
  return { orders: saved, alreadyHandled: false };
}
