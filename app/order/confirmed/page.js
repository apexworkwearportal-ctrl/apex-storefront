"use client";
// Order confirmation (thank-you) page; Stripe sends customers here after paying (it used to be
// /checkout/success, which now redirects here with the same query string, next.config.mjs).
// The confirmation shows only once the server confirms the order is paid. Google Ads and Merchant
// Center events go only when the server says so (once per checkout, lib/ad-conversion-server.js);
// an unknown or unpaid order sends nothing at all. While a paid order is still being saved the
// page keeps checking (lib/confirm-polling.js) and says the payment was received.

import { useEffect, useRef, useState, Suspense } from "react";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { useCart } from "@/lib/cart-context";
import { auth } from "@/lib/firebase";
import { isTrackingTest, trackPurchase } from "@/lib/analytics";
import { nextConfirmStep } from "@/lib/confirm-polling";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { CheckCircle2, ShoppingBag, ArrowRight, Loader2, AlertCircle } from "lucide-react";
import { motion } from "framer-motion";

const panelStyle = {
  width: "100%",
  maxWidth: "500px",
  padding: "3rem 2rem",
  textAlign: "center",
  boxShadow: "var(--shadow-lg)",
  border: "1px solid hsl(var(--border-hsl))"
};

// Signed-in visitors send their token, so an order opened by a staff account is never reported.
async function authHeaders() {
  try {
    await auth.authStateReady();
    const user = auth.currentUser;
    return user ? { Authorization: `Bearer ${await user.getIdToken()}` } : {};
  } catch {
    return {};
  }
}

function OrderConfirmedContent() {
  const { clearCart } = useCart();
  const searchParams = useSearchParams();
  const orderId = searchParams.get("orderId");
  const sessionId = searchParams.get("session_id");
  const hasIds = Boolean(orderId || sessionId);
  // checking | finishing (paid, order still being saved) | received (paid, still saving after the
  // wait) | confirmed | notfound
  const [state, setState] = useState(hasIds ? "checking" : "notfound");

  // One check per order id, even when React runs this effect twice (development) or the page
  // re-renders; the result is applied only while the page is still open.
  const started = useRef("");
  const alive = useRef(false);

  // Ask the server whether this order is paid; the cart is emptied only once it is (a stray visit keeps it).
  useEffect(() => {
    alive.current = true;
    const key = `${orderId || ""}|${sessionId || ""}`;
    if ((!orderId && !sessionId) || started.current === key) return () => { alive.current = false; };
    started.current = key;
    // While the payment settles or the order is being saved (202), or the server can't answer,
    // check again, less often each time, for up to 3 minutes (lib/confirm-polling.js).
    const startedAt = Date.now();
    let attempt = 0;
    let sawPaid = false;
    const confirm = async () => {
      let status = 0;
      let d = {};
      try {
        const qs = new URLSearchParams({ orderId: orderId || "", session_id: sessionId || "" });
        if (isTrackingTest()) qs.set("tracking_test", "1"); // dry run: the server saves nothing for tracking
        const res = await fetch(`/api/checkout/confirm?${qs}`, { headers: await authHeaders(), cache: "no-store" });
        status = res.status;
        d = await res.json().catch(() => ({}));
      } catch (err) {
        console.error("Order confirmation check failed:", err);
      }
      const step = nextConfirmStep({ status, body: d, attempt, elapsedMs: Date.now() - startedAt, sawPaid });
      sawPaid = step.paid;
      attempt += 1;
      if (step.action === "confirmed" || step.paid) clearCart();
      if (step.action === "confirmed") {
        // Sent even if the customer already left this page: once the server has marked the
        // conversion it is never offered again, so dropping it here would lose a real sale.
        // gtag is global; trackPurchase never throws.
        trackPurchase(orderId || sessionId, d.orders, d.adConversion);
        if (alive.current) setState("confirmed");
        return;
      }
      if (!alive.current) return; // left the page: stop checking
      if (step.action === "wait") {
        if (step.paid) setState("finishing");
        setTimeout(() => { if (alive.current) confirm(); }, step.delayMs);
        return;
      }
      setState(step.action); // "received" or "notfound"
    };
    confirm();
    return () => { alive.current = false; };
  }, [orderId, sessionId]);

  return (
    <main style={{
      flexGrow: 1,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      padding: "4rem 2rem"
    }}>
      {state === "checking" && (
        <div className="glass-panel" style={panelStyle} role="status" aria-live="polite">
          <div style={{ display: "flex", justifyContent: "center", marginBottom: "1.5rem" }}>
            <Loader2 size={48} style={{ color: "hsl(var(--primary-hsl))", animation: "spin 1s linear infinite" }} />
          </div>
          <h1 style={{ fontSize: "1.5rem", marginBottom: "0.5rem" }}>Confirming your payment...</h1>
          <p style={{ color: "hsl(var(--muted-hsl))", fontSize: "0.95rem" }}>
            This usually takes a few seconds. Please keep this page open.
          </p>
          <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
        </div>
      )}

      {(state === "finishing" || state === "received") && (
        <div className="glass-panel" style={panelStyle} role="status" aria-live="polite">
          <div style={{ display: "flex", justifyContent: "center", marginBottom: "1.5rem" }}>
            {state === "finishing"
              ? <Loader2 size={48} style={{ color: "hsl(var(--primary-hsl))", animation: "spin 1s linear infinite" }} />
              : <CheckCircle2 size={56} style={{ color: "hsl(var(--success-hsl))" }} />}
          </div>
          <h1 style={{ fontSize: "1.5rem", marginBottom: "0.5rem" }}>
            {state === "finishing" ? "Payment received, finishing your order..." : "Payment received"}
          </h1>
          <p style={{ color: "hsl(var(--muted-hsl))", fontSize: "0.95rem", marginBottom: state === "received" ? "2rem" : 0 }}>
            {state === "finishing"
              ? "Your payment went through. We are saving your order now. Please keep this page open."
              : "Your payment went through and we are still saving your order. Your order confirmation email is on its way, and the order will appear in your account shortly."}
          </p>
          {state === "received" && (
            <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
              <Link href="/account" className="btn btn-primary" style={{ justifyContent: "center" }}>
                View My Orders <ArrowRight size={16} />
              </Link>
              <Link href="/contact" className="btn btn-outline" style={{ justifyContent: "center" }}>
                Contact Us
              </Link>
            </div>
          )}
          <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
        </div>
      )}

      {state === "notfound" && (
        <div className="glass-panel" style={panelStyle}>
          <div style={{ display: "flex", justifyContent: "center", marginBottom: "1.5rem" }}>
            <AlertCircle size={56} style={{ color: "hsl(var(--muted-hsl))" }} />
          </div>
          <h1 style={{ fontSize: "1.6rem", marginBottom: "0.5rem" }}>We couldn&apos;t find this order</h1>
          <p style={{ color: "hsl(var(--muted-hsl))", fontSize: "0.95rem", marginBottom: "2rem" }}>
            If you just paid, your order confirmation email is on its way. You can also check your orders in your account, or contact us and we will look it up for you.
          </p>
          <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
            <Link href="/account" className="btn btn-primary" style={{ justifyContent: "center" }}>
              View My Orders <ArrowRight size={16} />
            </Link>
            <Link href="/contact" className="btn btn-outline" style={{ justifyContent: "center" }}>
              Contact Us
            </Link>
          </div>
        </div>
      )}

      {state === "confirmed" && (
      <motion.div 
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.4 }}
        className="glass-panel" 
        style={panelStyle}
      >
        <div style={{ display: "flex", justifyContent: "center", marginBottom: "1.5rem" }}>
          <CheckCircle2 size={64} style={{ color: "hsl(var(--success-hsl))" }} />
        </div>
        
        <h1 style={{ fontSize: "2rem", marginBottom: "0.5rem" }}>Order Confirmed!</h1>
        <p style={{ color: "hsl(var(--muted-hsl))", fontSize: "0.95rem", marginBottom: "2rem" }}>
          Thank you for printing with Apex Workwear. Your payment has been processed and your order has been received.
        </p>

        {orderId && (
          <div style={{
            backgroundColor: "hsl(var(--secondary-hsl) / 0.4)",
            border: "1px solid hsl(var(--border-hsl))",
            padding: "1rem",
            borderRadius: "var(--radius-md)",
            marginBottom: "2.5rem"
          }}>
            <p style={{ fontSize: "0.75rem", textTransform: "uppercase", fontWeight: 700, color: "hsl(var(--muted-hsl))", letterSpacing: "0.05em" }}>
              Order Tracking ID
            </p>
            <p style={{ fontFamily: "monospace", fontSize: "1rem", fontWeight: 700, color: "hsl(var(--foreground-hsl))", marginTop: "0.25rem" }}>
              {orderId}
            </p>
          </div>
        )}

        <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
          <Link href="/account" className="btn btn-primary" style={{ justifyContent: "center" }}>
            View Order in Dashboard <ArrowRight size={16} />
          </Link>
          <Link href="/" className="btn btn-outline" style={{ justifyContent: "center" }}>
            <ShoppingBag size={16} /> Continue Shopping
          </Link>
        </div>
      </motion.div>
      )}
    </main>
  );
}

export default function OrderConfirmedPage() {
  return (
    <div style={{ display: "flex", flexDirection: "column", minHeight: "100vh" }}>
      <Header />
      <Suspense fallback={
        <main style={{ flexGrow: 1, display: "flex", alignItems: "center", justifyContent: "center", padding: "4rem 2rem", color: "hsl(var(--muted-hsl))" }}>
          Confirming your payment...
        </main>
      }>
        <OrderConfirmedContent />
      </Suspense>
      <Footer />
    </div>
  );
}
