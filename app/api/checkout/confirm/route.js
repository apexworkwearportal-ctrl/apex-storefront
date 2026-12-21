import { adminDb } from "@/lib/firebase-admin";
import { finalizePaidCheckout, findFinalizedOrders, isStripeSessionPaid } from "@/lib/order-finalize";

// Called by the checkout success page. Returns the finished order(s); if the Stripe webhook has
// not done it yet, finishes the checkout here, but only once Stripe confirms the payment.
export async function GET(req) {
  try {
    const { searchParams } = new URL(req.url);
    const orderId = searchParams.get("orderId");
    const sessionId = searchParams.get("session_id");

    if (!orderId && !sessionId) {
      return Response.json({ error: "Missing orderId or session_id" }, { status: 400 });
    }

    if (!adminDb) {
      return Response.json({ error: "Firestore Admin is not initialized" }, { status: 500 });
    }

    const targetId = orderId || sessionId;

    // 1. Already finished (whole, or split into print / apparel parts)?
    const done = await findFinalizedOrders(targetId);
    if (done.length > 0) {
      return Response.json({ success: true, orders: done, order: done[0] });
    }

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
        return Response.json({ success: false, pending: true, error: "Payment not confirmed yet" }, { status: 202 });
      }

      const { orders } = await finalizePaidCheckout(targetId, { stripeSessionId: sessionId, source: "confirm" });
      if (orders.length > 0) {
        return Response.json({ success: true, orders, order: orders[0] });
      }
      return Response.json({ success: false, pending: true }, { status: 202 });
    }

    return Response.json({ success: false, error: "Order not found" }, { status: 404 });
  } catch (err) {
    console.error("GET Checkout Confirm Error:", err);
    return Response.json({ error: "Could not confirm the order" }, { status: 500 });
  }
}
