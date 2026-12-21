"use client";

// Admin dashboard: "Shipping adjustments", the real eShipper labels eShipper billed more or less than
// it charged when the label was made (reweigh, residential, address correction ...), biggest first,
// with the total +/−. Data: /api/admin/shipping-adjustments (saved by the daily check and the order
// page's "Check for adjustments" button). Admin only. Amounts are before tax on both sides; rows whose
// invoice can't be read clearly are marked "check by hand" and left out of the totals. Hidden when
// Admin → Settings → "Show cost & profit breakdown on orders" is off.
import { useEffect, useState } from "react";
import Link from "next/link";
import { Loader2, Truck } from "lucide-react";
import { adminFetch } from "@/lib/admin-fetch";

const dollars = (n) => `$${Math.abs(Number(n) || 0).toFixed(2)}`;
const signed = (n) => (Number(n) > 0 ? `+${dollars(n)}` : Number(n) < 0 ? `-${dollars(n)}` : "$0.00");
const color = (n) => (n > 0 ? "#B91C1C" : n < 0 ? "#15803D" : "inherit");
// The Orders page opens ?order=<id> (and sends apparel orders on to their own page).
const orderHref = (id) => `/admin/orders?order=${encodeURIComponent(id)}`;

export default function ShippingAdjustmentsCard({ refreshKey = 0 }) {
  const [state, setState] = useState({ loading: true, data: null, error: "" });
  useEffect(() => {
    let alive = true;
    adminFetch("/api/admin/shipping-adjustments")
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!alive) return;
        setState(res.ok ? { loading: false, data, error: "" } : { loading: false, data: null, error: data.error || "Could not load the shipping adjustments." });
      })
      .catch(() => alive && setState({ loading: false, data: null, error: "Could not load the shipping adjustments." }));
    return () => { alive = false; };
  }, [refreshKey]);

  const d = state.data;
  return (
    <section className="card" style={{ padding: "1.25rem" }}>
      <h2 style={{ fontSize: "1.05rem", fontWeight: 800, margin: "0 0 0.4rem", display: "flex", alignItems: "center", gap: 6 }}><Truck size={16} /> Shipping adjustments</h2>
      {state.loading ? <div style={{ fontSize: "0.85rem", color: "#64748B" }}><Loader2 size={14} className="animate-spin" /> Loading…</div>
        : state.error ? <div style={{ fontSize: "0.85rem", color: "#B45309" }}>{state.error}</div>
        : d.hidden ? <div style={{ fontSize: "0.82rem", color: "#64748B" }}>Hidden: turn on &quot;Show cost &amp; profit breakdown on orders&quot; in Settings to see eShipper&apos;s billing adjustments.</div>
        : (
          <>
            <div style={{ fontSize: "0.85rem", marginBottom: 6 }}>
              {d.rows.length === 0 ? "No eShipper label has been billed differently from its charge." : (
                <>Total <strong style={{ color: color(d.total) }}>{signed(d.total)}</strong> · billed more {dollars(d.more)} · billed less {dollars(d.less)} <span style={{ color: "#64748B" }}>(before tax)</span>{d.review ? <strong style={{ color: "#B45309" }}> · {d.review} to check by hand (not in the total)</strong> : null}</>
              )}
              <div style={{ fontSize: "0.75rem", color: "#64748B" }}>{d.watched} real label{d.watched === 1 ? "" : "s"} watched · {d.billed} invoiced · {d.awaiting} not invoiced yet. Checked daily (3–60 days after each label).</div>
            </div>
            {d.rows.map((r) => (
              <div key={`${r.orderId}-${r.eshipperOrderId}`} style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: "0.82rem", padding: "0.3rem 0", borderTop: "1px solid #F1F5F9" }}>
                <span style={{ minWidth: 0 }}>
                  <Link href={orderHref(r.orderId)} style={{ fontWeight: 700 }}>{r.orderId.slice(-14)}</Link>
                  <span style={{ color: "#64748B" }}> · {[r.carrierName, r.serviceName].filter(Boolean).join(" ")} · eShipper {r.eshipperOrderId}{r.cancelled ? " (cancelled label)" : ""} · {dollars(r.original)} → {dollars(r.billed)}</span>
                  {r.needsReview && <span style={{ display: "block", fontSize: "0.74rem", color: "#B45309" }}>Check by hand: {(r.reviewReasons || []).join(" ")}</span>}
                  {r.reasons.length > 0 && <span style={{ display: "block", fontSize: "0.74rem", color: "#7C2D12" }}>{r.reasons.join(" · ")}</span>}
                </span>
                <strong style={{ color: r.needsReview ? "#B45309" : color(r.difference), whiteSpace: "nowrap" }}>{r.difference === null ? "?" : signed(r.difference)}{r.needsReview ? "?" : ""}</strong>
              </div>
            ))}
          </>
        )}
    </section>
  );
}
