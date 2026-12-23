import stripe, { getStripeConfig } from "@/lib/stripe";
import { adminDb } from "@/lib/firebase-admin";
import { stripeCustomTextFor, stripeLineItemsFor, stripeLineNames, stripeLocaleFor } from "@/lib/checkout-stripe-lines";
import { getTaxRegistration, getTaxSettings } from "@/lib/tax-settings-server";
import { resumeTaxProblem } from "@/lib/tax";

export async function POST(req) {
  try {
    const { orderId } = await req.json();

    if (!orderId) {
      return Response.json({ error: "Missing orderId" }, { status: 400 });
    }

    if (!adminDb) {
      return Response.json({ error: "Firestore Admin is not initialized" }, { status: 500 });
    }

    // 1. Check if already completed and paid in orders collection
    const paidSnap = await adminDb.collection("orders").doc(orderId).get();
    if (paidSnap.exists) {
      const paidData = paidSnap.data();
      if (paidData.paymentStatus === "paid" || paidData.status !== "payment_pending") {
        return Response.json({ 
          alreadyPaid: true, 
          message: "This order has already been paid.", 
          code: "checkout_already_paid",
          orderId 
        });
      }
    }

    // 2. Fetch from pendingOrders collection
    const pendingRef = adminDb.collection("pendingOrders").doc(orderId);
    const pendingSnap = await pendingRef.get();

    if (!pendingSnap.exists) {
      return Response.json({ error: "Pending order not found or already completed.", code: "checkout_order_not_found" }, { status: 404 });
    }

    const order = pendingSnap.data();

    // Per-province tax (owner decision 2026-12-20, replacing the flat 13% of 2026-12-17): a checkout
    // started before then (no taxBreakdown), or whose tax lines are no longer today's for its
    // province (rates or switches changed), is never charged as saved, not even through its
    // still-open Stripe page. The customer checks out again from the cart and pays the right tax.
    const taxProblem = resumeTaxProblem(order, await getTaxSettings());
    if (taxProblem) {
      return Response.json({ error: taxProblem, code: "tax_changed" }, { status: 409 });
    }

    // 3. Check Stripe Configuration dynamically
    const stripeConfig = await getStripeConfig();
    const activeStripe = stripeConfig.stripe || stripe;

    if (!stripeConfig.enabled || !activeStripe) {
      return Response.json({ error: "Payment processor is currently not configured or disabled.", code: "checkout_payment_unavailable" }, { status: 500 });
    }

    // 4. Try existing Stripe session first if still open
    if (order.stripeSessionId) {
      try {
        const existingSession = await activeStripe.checkout.sessions.retrieve(order.stripeSessionId);
        if (existingSession && existingSession.status === "open" && existingSession.url) {
          return Response.json({ url: existingSession.url, sessionId: existingSession.id });
        }
      } catch (sessErr) {
        console.warn("Existing Stripe session not open or expired, creating fresh session:", sessErr.message);
      }
    }

    // 5. Generate fresh Stripe Checkout Session for this order
    const origin = req.nextUrl.origin;
    // The amounts saved on the pending order are charged as they are (never worked out again): one
    // line per tax saved in its taxBreakdown (checked above against today's tax lines).
    // The language saved on the pending order ("fr-CA" = Quebec French site; older orders = English).
    const locale = order.locale === "fr-CA" ? "fr-CA" : "en";
    const lineItems = stripeLineItemsFor(order, {
      ...stripeLineNames({
        lang: locale,
        promoCode: order.promoCode ? order.promoCode.code : "",
        serviceName: order.shippingAddress?.ShipMethod || "",
        items: order.items || [],
        resume: true,
      }),
      lang: locale,
    });

    const customerEmail = order.shippingAddress?.ShipEmail || order.shippingAddress?.email || undefined;

    // Apex's GST/HST number under the Pay button, when set (Admin → Settings → Sales tax).
    const customText = stripeCustomTextFor(await getTaxRegistration(), locale);
    const newSession = await activeStripe.checkout.sessions.create({
      ...(customText ? { custom_text: customText } : {}),
      // French site only; English sends no locale, so Stripe keeps following the browser (as before).
      ...(locale === "fr-CA" ? { locale: stripeLocaleFor(locale) } : {}),
      payment_method_types: ["card"],
      customer_email: customerEmail,
      line_items: lineItems,
      mode: "payment",
      success_url: `${origin}/checkout/success?session_id={CHECKOUT_SESSION_ID}&orderId=${orderId}`,
      cancel_url: `${origin}/account?tab=orders`,
      metadata: {
        pendingOrderId: orderId,
        userId: order.userId || "guest",
        promoCode: order.promoCode ? order.promoCode.code : "",
      },
    });

    // Update pending order with new session details
    await pendingRef.update({
      stripeSessionId: newSession.id,
      stripeCheckoutUrl: newSession.url,
      updatedAt: new Date()
    });

    return Response.json({ url: newSession.url, sessionId: newSession.id });
  } catch (error) {
    console.error("Resume checkout error:", error);
    // The payment provider's own error text stays in the log: customers get a plain message.
    return Response.json({ error: "Failed to resume checkout.", code: "checkout_resume_failed" }, { status: 500 });
  }
}
