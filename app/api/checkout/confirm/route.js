import { adminDb } from "@/lib/firebase-admin";
import { finalizePaidCheckout, findFinalizedOrders, isStripeSessionPaid } from "@/lib/order-finalize";
import { adConversionForCheckout } from "@/lib/ad-conversion-server";

// Called by the order confirmation page (/order/confirmed). Returns the finished order(s); if the
// Stripe webhook has not done it yet, finishes the checkout here, but only once Stripe confirms the
// payment. adConversion tells the browser whether to send the Google Ads purchase conversion: the
// server decides and marks it once (lib/ad-conversion-server.js). With tracking_test=1 it only
// says what it would do (dry run) and saves nothing for tracking.
const noStore = { "Cache-Control": "no-store" };

async function paidReply(req, orders, testMode) {
  let adConversion = { report: false, purchase: false };
  try {
    adConversion = await adConversionForCheckout(req, orders, { testMode });
  } catch (err) {
    console.error("Ad conversion check failed:", err.message);
  }
  return Response.json({ success: true, orders, order: orders[0], adConversion }, { headers: noStore });
}

export async function GET(req) {
  try {
    const { searchParams } = new URL(req.url);
    const orderId = searchParams.get("orderId");
    const sessionId = searchParams.get("session_id");
    const testMode = searchParams.get("tracking_test") === "1";

    if (!orderId && !sessionId) {
      return Response.json({ error: "Missing orderId or session_id" }, { status: 400, headers: noStore });
    }

    if (!adminDb) {
      return Response.json({ error: "Firestore Admin is not initialized" }, { status: 500, headers: noStore });
    }

    const targetId = orderId || sessionId;
    // Firestore ids only (no slashes or odd characters reaching a document path).
    if (!/^[A-Za-z0-9_-]{1,200}$/.test(targetId) || (sessionId && !/^[A-Za-z0-9_-]{1,300}$/.test(sessionId))) {
      return Response.json({ success: false, error: "Order not found" }, { status: 404, headers: noStore });
    }

    // 1. Already finished (whole, or split into print / apparel parts)?
    const done = await findFinalizedOrders(targetId);
    if (done.length > 0) return paidReply(req, done, testMode);

    // 2. Still pending: finish it only if Stripe says it was paid.
    const pendingSnap = await adminDb.collection("pendingOrders").doc(targetId).get();
    if (pendingSnap.exists) {
      let paid = false;
      try {
        paid = await isStripeSessionPaid(targetId, sessionId, pendingSnap.data());
      } catch (err) {
        console.error("Stripe payment check failed:", err.message);
      }
      if (!paid) {
        // The Stripe webhook finishes it once the payment goes through.
        return Response.json({ success: false, pending: true, error: "Payment not confirmed yet" }, { status: 202, headers: noStore });
      }

      const { orders } = await finalizePaidCheckout(targetId, { stripeSessionId: sessionId, source: "confirm" });
      if (orders.length > 0) return paidReply(req, orders, testMode);
      // Paid, and the Stripe webhook is still saving the order: the page keeps checking and tells
      // the customer their payment was received (never "not found").
      return Response.json({ success: false, pending: true, paid: true }, { status: 202, headers: noStore });
    }

    return Response.json({ success: false, error: "Order not found" }, { status: 404, headers: noStore });
  } catch (err) {
    console.error("GET Checkout Confirm Error:", err);
    return Response.json({ error: "Could not confirm the order" }, { status: 500, headers: noStore });
  }
}
