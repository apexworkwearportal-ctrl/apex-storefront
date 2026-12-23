// The "your order was delivered" email, sent automatically when eShipper's tracking says a parcel
// arrived (lib/eshipper-tracking.js). Server only. Once per delivery: only orders that have just
// moved to Delivered get it, and a split mixed cart (one parcel, several order parts) gets one email.
// Test orders (paid with the mock checkout) and orders without a customer email get none.
// On this computer (next dev or the local preview) nothing is sent: the result says so.
import { FieldValue } from "firebase-admin/firestore";
import { adminDb } from "@/lib/firebase-admin";
import { buildApparelStatusEmail } from "@/lib/apparel-orders";
import { buildOrderStatusUpdateEmail, sendEmailWithFallback } from "@/lib/emails";
import { isLocalMachine } from "@/lib/local-preview";
import { orderKind } from "@/lib/order-splitter";

const isTestOrder = (o) => o?.paymentMethod === "mock_stripe";
const recipientOf = (o) => String(o?.shippingAddress?.ShipEmail || o?.shippingAddress?.email || o?.userEmail || "").trim().toLowerCase();

/** The email for one delivered order part: apparel orders use the apparel email, print the print one. */
export function deliveredEmailFor(order) {
  return orderKind(order) === "apparel" ? buildApparelStatusEmail(order, "delivered") : buildOrderStatusUpdateEmail(order, "delivered");
}

/**
 * Which of the just-delivered orders get an email: one per customer per parcel, no test orders.
 * orders: the order parts that moved to Delivered together. Returns the orders to email.
 */
export function deliveredEmailTargets(orders) {
  const seen = new Set();
  const out = [];
  for (const o of orders || []) {
    if (!o || isTestOrder(o) || o.status === "cancelled") continue;
    const to = recipientOf(o);
    if (!to || seen.has(to)) continue;
    seen.add(to);
    out.push(o);
  }
  return out;
}

/**
 * Email the customers of orders that just moved to Delivered. changed: [{ orderId, to }] from
 * setOrdersStatus; readOrder(id): the order. Returns [{ orderId, sent, skipped?, error? }]. Never throws.
 */
export async function sendDeliveredEmails(changed, { readOrder, now = new Date() } = {}) {
  const ids = (changed || []).filter((c) => c?.to === "delivered").map((c) => c.orderId);
  if (!ids.length) return [];
  const orders = (await Promise.all(ids.map((id) => readOrder(id).catch(() => null)))).filter(Boolean);
  const targets = deliveredEmailTargets(orders);
  const local = isLocalMachine();
  const out = [];
  for (const order of targets) {
    if (local) { out.push({ orderId: order.id, sent: false, skipped: "local" }); continue; }
    try {
      const email = deliveredEmailFor(order);
      const res = await sendEmailWithFallback(email);
      if (!res?.success) { out.push({ orderId: order.id, sent: false, error: String(res?.error?.message || res?.error || "Email failed") }); continue; }
      if (adminDb) {
        await adminDb.collection("orders").doc(order.id).update({
          customerNotifiedOf: { status: "delivered", at: now, to: email.to, mock: Boolean(res.mock) },
          statusHistory: FieldValue.arrayUnion({ status: "delivered", at: now.toISOString(), by: "automatic (delivered)", notify: true, emailed: true }),
        }).catch((e) => console.warn(`[delivered-email] sent, but not recorded on ${order.id}: ${e.message}`));
      }
      out.push({ orderId: order.id, sent: true });
    } catch (e) {
      out.push({ orderId: order.id, sent: false, error: e.message });
    }
  }
  return out;
}
