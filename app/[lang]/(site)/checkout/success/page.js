"use client";

import { useEffect, useState, Suspense } from "react";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { useCart } from "@/lib/cart-context";
import { trackPurchase } from "@/lib/analytics";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { CheckCircle2, ShoppingBag, ArrowRight } from "lucide-react";
import { motion } from "framer-motion";
import { useLang, useT } from "@/components/I18nProvider";
import { customerOrderNumber } from "@/lib/customer-display";

function SuccessContent() {
  const { clearCart } = useCart();
  const t = useT();
  const lang = useLang();
  const searchParams = useSearchParams();
  const orderId = searchParams.get("orderId");
  const sessionId = searchParams.get("session_id");
  // The finished order part(s) the confirm call already returns (a mixed cart is split in parts).
  const [orders, setOrders] = useState([]);

  // Clear cart and confirm order on success mount
  useEffect(() => {
    clearCart();
    if (!orderId && !sessionId) return undefined;
    // Confirm the order; once the server says it's paid, send the Google purchase event (once).
    // While Stripe is still settling (202), check again a few times.
    let tries = 0;
    let timer = null;
    let stopped = false;
    const confirm = () => {
      fetch(`/api/checkout/confirm?orderId=${orderId || ""}&session_id=${sessionId || ""}`)
        .then((res) => res.json().then((d) => ({ status: res.status, d })))
        .then(({ status, d }) => {
          if (stopped) return;
          if (d?.success && Array.isArray(d.orders)) {
            trackPurchase(orderId || sessionId, d.orders);
            setOrders(d.orders.filter((o) => o && o.id));
          }
          else if (status === 202 && ++tries < 6) timer = setTimeout(confirm, 3000);
        })
        .catch((err) => console.error("Auto confirm error:", err));
    };
    confirm();
    return () => { stopped = true; clearTimeout(timer); };
  }, [orderId, sessionId]);

  return (
    <main style={{
      flexGrow: 1,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      padding: "4rem 2rem"
    }}>
      <motion.div 
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.4 }}
        className="glass-panel" 
        style={{
          width: "100%",
          maxWidth: "500px",
          padding: "3rem 2rem",
          textAlign: "center",
          boxShadow: "var(--shadow-lg)",
          border: "1px solid hsl(var(--border-hsl))"
        }}
      >
        <div style={{ display: "flex", justifyContent: "center", marginBottom: "1.5rem" }}>
          <CheckCircle2 size={64} style={{ color: "hsl(var(--success-hsl))" }} />
        </div>
        
        <h1 style={{ fontSize: "2rem", marginBottom: "0.5rem", ...(lang === "en" ? null : { textWrap: "balance" }) }}>{t("checkout.success.title")}</h1>
        <p style={{ color: "hsl(var(--muted-hsl))", fontSize: "0.95rem", marginBottom: "2rem" }}>
          {t("checkout.success.text")}
        </p>

        {orders.length > 0 ? (
          <OrderSummary orders={orders} t={t} />
        ) : orderId && (
          <div style={{
            backgroundColor: "hsl(var(--secondary-hsl) / 0.4)",
            border: "1px solid hsl(var(--border-hsl))",
            padding: "1rem",
            borderRadius: "var(--radius-md)",
            marginBottom: "2.5rem"
          }}>
            <p style={{ fontSize: "0.75rem", textTransform: "uppercase", fontWeight: 700, color: "hsl(var(--muted-hsl))", letterSpacing: "0.05em" }}>
              {t("checkout.success.trackingId")}
            </p>
            <p style={{ fontFamily: "monospace", fontSize: "1rem", fontWeight: 700, color: "hsl(var(--foreground-hsl))", marginTop: "0.25rem" }}>
              {customerOrderNumber(orderId)}
            </p>
          </div>
        )}

        <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
          <Link href="/account" className="btn btn-primary" style={{ justifyContent: "center", ...(lang === "en" ? null : { whiteSpace: "normal", textAlign: "center" }) }}>
            {t("checkout.success.viewOrder")} <ArrowRight size={16} />
          </Link>
          <Link href="/" className="btn btn-outline" style={{ justifyContent: "center", ...(lang === "en" ? null : { whiteSpace: "normal", textAlign: "center" }) }}>
            <ShoppingBag size={16} /> {t("checkout.success.continueShopping")}
          </Link>
        </div>
      </motion.div>
    </main>
  );
}

// Order number(s), a short list of what was ordered and the total charged (sum of the parts).
function OrderSummary({ orders, t }) {
  const items = orders.flatMap((o) => (Array.isArray(o.items) ? o.items : []));
  const total = orders.reduce((sum, o) => sum + (parseFloat(o.totals?.grandTotal ?? o.grandTotal ?? 0) || 0), 0);
  const shown = items.slice(0, 6);
  const label = { fontSize: "0.75rem", textTransform: "uppercase", fontWeight: 700, color: "hsl(var(--muted-hsl))", letterSpacing: "0.05em" };
  return (
    <div style={{
      backgroundColor: "hsl(var(--secondary-hsl) / 0.4)",
      border: "1px solid hsl(var(--border-hsl))",
      padding: "1rem",
      borderRadius: "var(--radius-md)",
      marginBottom: "2.5rem",
      textAlign: "left"
    }}>
      <p style={label}>{orders.length > 1 ? t("checkout.success.orderNumbers") : t("checkout.success.orderNumber")}</p>
      {orders.map((o) => (
        <p key={o.id} style={{ fontFamily: "monospace", fontSize: "1rem", fontWeight: 700, color: "hsl(var(--foreground-hsl))", marginTop: "0.25rem", overflowWrap: "anywhere" }}>
          #{customerOrderNumber(o.id)}
        </p>
      ))}
      {shown.length > 0 && (
        <>
          <p style={{ ...label, marginTop: "1rem" }}>{t("checkout.success.itemsTitle")}</p>
          <ul style={{ listStyle: "none", padding: 0, margin: "0.35rem 0 0 0", fontSize: "0.875rem", color: "hsl(var(--foreground-hsl))" }}>
            {shown.map((item, idx) => (
              <li key={idx} style={{ padding: "0.2rem 0" }}>{t("checkout.success.itemLine", { name: item.name || "", qty: item.quantity || 1 })}</li>
            ))}
            {items.length > shown.length && <li style={{ padding: "0.2rem 0", color: "hsl(var(--muted-hsl))" }}>+{items.length - shown.length}</li>}
          </ul>
        </>
      )}
      <div style={{ display: "flex", justifyContent: "space-between", marginTop: "0.85rem", paddingTop: "0.6rem", borderTop: "1px dashed hsl(var(--border-hsl))", fontWeight: 800 }}>
        <span>{t("checkout.success.total")}</span>
        <span>${total.toFixed(2)} CAD</span>
      </div>
    </div>
  );
}

export default function CheckoutSuccessPage() {
  const t = useT();
  return (
    <div style={{ display: "flex", flexDirection: "column", minHeight: "100vh" }}>
      <Header />
      <Suspense fallback={
        <main style={{ flexGrow: 1, display: "flex", alignItems: "center", justifyContent: "center", padding: "4rem 2rem", color: "hsl(var(--muted-hsl))" }}>
          {t("checkout.success.loading")}
        </main>
      }>
        <SuccessContent />
      </Suspense>
      <Footer />
    </div>
  );
}
