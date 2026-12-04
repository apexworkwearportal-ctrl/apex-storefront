import stripe from "@/lib/stripe";
import { adminDb } from "@/lib/firebase-admin";
import { finalizePaidCheckout } from "@/lib/order-finalize";

export async function POST(req) {
  const sig = req.headers.get("stripe-signature");
  
  let event;
  try {
    const rawBody = await req.text();
    const endpointSecret = process.env.STRIPE_WEBHOOK_SECRET;
    
    if (!stripe) {
      throw new Error("Stripe SDK is not initialized.");
    }
    
    event = stripe.webhooks.constructEvent(rawBody, sig, endpointSecret);
  } catch (err) {
    console.error("Webhook signature verification failed:", err.message);
    return Response.json({ error: `Webhook Error: ${err.message}` }, { status: 400 });
  }

  // Handle payment completion event
  if (event.type === "checkout.session.completed") {
    const session = event.data.object;
    const pendingOrderId = session.metadata?.pendingOrderId;

    console.log(`Stripe webhook received checkout.session.completed. Pending order ID: ${pendingOrderId}`);

    if (pendingOrderId && adminDb && session.payment_status === "paid") {
      try {
        // Same path as the success page: split mixed carts into print / apparel orders,
        // auto-submit to SinaLite only if that setting is on, never process twice.
        const { orders, alreadyHandled } = await finalizePaidCheckout(pendingOrderId, { stripeSessionId: session.id, source: "stripe_webhook" });
        if (alreadyHandled) {
          console.log(`Checkout ${pendingOrderId} was already handled (${orders.length} order(s)).`);
        } else {
          console.log(`Completed checkout ${pendingOrderId} as ${orders.map((o) => o.id).join(", ")}`);
        }
      } catch (err) {
        console.error("Error processing completed order in webhook:", err);
        return Response.json({ error: "Could not process the order" }, { status: 500 });
      }
    }
  }

  return Response.json({ received: true });
}
