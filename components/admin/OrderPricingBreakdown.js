"use client";

// Staff-only pricing & payment breakdown for one order (print or apparel), including the whole
// checkout when a mixed cart was split, and its profit (costs come from the admin-only
// /api/admin/orders/profit route, never from the order document). Never used on the work sheet.
import { useEffect, useState } from "react";
import { splitCompanionTag } from "@/lib/apparel-orders";
import { adminFetch } from "@/lib/admin-fetch";
import { orderTaxLines } from "@/lib/tax-display";

const money = (v) => `$${(parseFloat(v) || 0).toFixed(2)}`;
const row = { display: "flex", justifyContent: "space-between", gap: "0.75rem", padding: "0.18rem 0" };
const h = { fontSize: "0.72rem", fontWeight: 800, color: "#64748B", textTransform: "uppercase", letterSpacing: "0.05em", margin: "0.6rem 0 0.3rem" };

const toDate = (v) => {
  if (!v) return null;
  const d = typeof v.toDate === "function" ? v.toDate() : typeof v.seconds === "number" ? new Date(v.seconds * 1000) : typeof v._seconds === "number" ? new Date(v._seconds * 1000) : new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
};

function paymentMethodLabel(order) {
  if (order.paymentMethod === "mock_stripe") return "Test checkout (Stripe off)";
  if (order.paymentMethod) return String(order.paymentMethod).replace(/_/g, " ");
  if (order.stripeSessionId) return `Card via Stripe${String(order.stripeSessionId).startsWith("cs_test_") ? " (test mode)" : ""}`;
  return "—";
}

/** Colour-coded tag for a split part: "With Apparel" / "With Print". */
export function SplitTag({ order, size = "md" }) {
  const tag = splitCompanionTag(order);
  if (!tag) return null;
  const apparel = tag === "With Apparel";
  return (
    <span style={{
      display: "inline-flex", alignItems: "center", whiteSpace: "nowrap", borderRadius: 999, fontWeight: 800,
      fontSize: size === "sm" ? "0.65rem" : "0.72rem", padding: size === "sm" ? "0.1rem 0.45rem" : "0.15rem 0.55rem",
      background: apparel ? "#FEF3C7" : "#E0F2FE", color: apparel ? "#92400E" : "#0369A1", border: `1px solid ${apparel ? "#FCD34D" : "#BAE6FD"}`,
    }}>
      {apparel ? "👕" : "🖨️"} {tag}
    </span>
  );
}

/**
 * The tax lines saved on the order (GST / PST / RST / QST / HST with its federal and provincial
 * parts), or the one GST/HST line of orders from before per-province tax (lib/tax-display.js).
 */
function TaxRows({ order, useParent = false }) {
  const lines = orderTaxLines(order, { useParent });
  const b = useParent ? order.parentTaxBreakdown : order.taxBreakdown;
  if (!lines.length) return <div style={row}><span>Tax</span><span>{money(0)}</span></div>;
  return (
    <>
      {lines.map((l) => (
        <div key={l.key}>
          <div style={row}><span>{l.label}</span><span>{money(l.amount)}</span></div>
          {l.federalPart !== undefined && (
            <div style={{ ...row, color: "#64748B", fontSize: "0.75rem", paddingLeft: "0.75rem" }}>
              <span>Federal part {money(l.federalPart)} · provincial part {money(l.provincialPart)}</span>
            </div>
          )}
        </div>
      ))}
      {b?.province && (
        <div style={{ ...row, color: "#64748B", fontSize: "0.75rem" }}>
          <span>Taxed in {b.provinceName}{b.basis === "pickup" ? " (store pickup)" : ""} on {money(b.taxableBase)} · rates {b.ratesVersion}</span>
        </div>
      )}
    </>
  );
}

const known = (v) => typeof v === "number" && Number.isFinite(v);
const cost = (v) => (known(v) ? money(v) : "Unknown");
const gain = (v) => ({ color: v > 0 ? "#15803D" : v < 0 ? "#B91C1C" : "#0F172A" });

/** Profit: what was charged (ex tax) against what it cost us. Admin only (green = profit, red = loss). */
function ProfitSection({ orderId, heading }) {
  const [state, setState] = useState({ loading: true, data: null, error: "" });

  useEffect(() => {
    let alive = true;
    adminFetch(`/api/admin/orders/profit?orderId=${encodeURIComponent(orderId)}`)
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!alive) return;
        // Limited staff can open orders but not the profit: hide the section instead of an error.
        if (res.status === 403) return setState({ loading: false, data: null, error: "", hidden: true });
        setState(res.ok ? { loading: false, data, error: "" } : { loading: false, data: null, error: data.error || "Couldn't load the profit." });
      })
      .catch(() => alive && setState({ loading: false, data: null, error: "Couldn't load the profit." }));
    return () => { alive = false; };
  }, [orderId]);

  if (state.hidden) return null;
  if (state.loading) return <>{heading}<div style={{ color: "#64748B", fontSize: "0.8rem" }}>Working out the profit…</div></>;
  if (state.error) return <>{heading}<div style={{ color: "#B45309", fontSize: "0.8rem" }}>{state.error}</div></>;
  const { profit: p, source, computedAt } = state.data;
  const r = p.revenue;
  const c = p.costs;
  const when = computedAt ? new Date(computedAt).toLocaleString("en-CA", { dateStyle: "medium", timeStyle: "short" }) : "";
  return (
    <>
      {heading}
      <div style={{ fontSize: "0.75rem", color: source === "checkout" ? "#475569" : "#B45309", fontWeight: 600, marginBottom: "0.25rem" }}>
        {source === "checkout" ? `Costs recorded at checkout${when ? ` (${when})` : ""}` : "Estimated from today's costs"}
      </div>
      <div style={{ fontWeight: 700, margin: "0.2rem 0" }}>Charged (before tax)</div>
      <div style={row}><span>Garments</span><span>{money(r.garments)}</span></div>
      <div style={row}><span>Print / decoration</span><span>{money(r.print)}</span></div>
      {r.oversize > 0 && <div style={row}><span>Oversize print</span><span>{money(r.oversize)}</span></div>}
      {r.setup > 0 && <div style={row}><span>Setup</span><span>{money(r.setup)}</span></div>}
      {r.discount > 0 && <div style={row}><span>Discount</span><span>-{money(r.discount)}</span></div>}
      <div style={row}><span>Shipping</span><span>{money(r.shipping)}</span></div>
      <div style={{ ...row, fontWeight: 700 }}><span>Revenue (ex tax)</span><span>{money(r.exTax)}</span></div>
      <div style={{ ...row, color: "#64748B" }}><span>Tax collected (passed on, not counted)</span><span>{money(r.tax)}</span></div>

      <div style={{ fontWeight: 700, margin: "0.45rem 0 0.2rem" }}>Our costs</div>
      <div style={row}><span>Blank apparel</span><span>{cost(c.garments)}</span></div>
      <div style={row}><span>Print / decoration</span><span>{cost(c.print)}</span></div>
      {known(c.setup) && c.setup > 0 && <div style={row}><span>Setup</span><span>{money(c.setup)}</span></div>}
      <div style={row}><span>Shipping<span style={{ color: "#64748B" }}>{c.shippingSource ? ` · ${c.shippingSource}` : ""}</span></span><span>{cost(c.shipping)}</span></div>
      <div style={row}><span>Card fee<span style={{ color: "#64748B" }}> · {c.cardFeeNote}</span></span><span>{money(c.cardFee)}</span></div>
      <div style={{ ...row, fontWeight: 700 }}><span>Total costs{p.complete ? "" : " (known)"}</span><span>{money(c.total)}</span></div>

      <div style={{ ...row, fontWeight: 800, fontSize: "0.95rem", borderTop: "1px dashed #CBD5E1", marginTop: "0.2rem", paddingTop: "0.35rem", ...gain(p.profit) }}>
        <span>Profit{p.complete ? "" : " (before unknown costs)"}</span>
        <span>{money(p.profit)}{p.profitPercent !== null ? ` · ${p.profitPercent.toFixed(1)}%` : ""}</span>
      </div>
      <div style={{ ...row, color: "#64748B", fontSize: "0.78rem" }}><span>Net profit % = profit ÷ revenue (ex tax)</span></div>

      {p.lines.length > 1 && (
        <details style={{ marginTop: "0.3rem" }}>
          <summary style={{ cursor: "pointer", fontSize: "0.78rem", color: "#475569", fontWeight: 600 }}>By item</summary>
          {p.lines.map((l, i) => (
            <div key={i} style={{ ...row, fontSize: "0.78rem", borderBottom: "1px solid #F1F5F9" }}>
              <span style={{ minWidth: 0 }}>{l.name} · {l.quantity}<span style={{ color: "#64748B" }}> · cost {cost(l.cost.total)}</span></span>
              <span>{money(l.revenue.total)}</span>
            </div>
          ))}
        </details>
      )}
      {!p.complete && (
        <div style={{ marginTop: "0.35rem", fontSize: "0.75rem", color: "#B45309" }}>
          Not counted (cost unknown): {p.unknown.join(" · ")}
        </div>
      )}
    </>
  );
}

export default function OrderPricingBreakdown({ order, showItems = true }) {
  const t = order.totals || {};
  const items = order.items || [];
  const paid = !(order.paymentStatus === "pending" || order.status === "payment_pending" || order.isPendingCollection);
  const paidAt = toDate(order.paidAt) || toDate(order.confirmedAt);
  const surcharge = parseFloat(order.shippingApparelSurcharge || 0);
  const parent = order.isSplitOrder && order.parentTotals ? order.parentTotals : null;

  return (
    <div style={{ fontSize: "0.85rem", color: "#0F172A" }}>
      {showItems && <div style={{ ...h, marginTop: 0 }}>Items</div>}
      {showItems && items.map((i, idx) => {
        const qty = parseInt(i.quantity) || 1;
        const unit = parseFloat(i.price) || 0;
        return (
          <div key={idx} style={{ ...row, borderBottom: "1px solid #F1F5F9" }}>
            <span style={{ minWidth: 0 }}>
              {i.name || i.productId}
              <span style={{ color: "#64748B" }}> · {qty} × {money(unit)}</span>
              {parseFloat(i.embroiderySetupFee) > 0 && <span style={{ color: "#64748B" }}> (incl. {money(i.embroiderySetupFee)} embroidery setup)</span>}
            </span>
            <span style={{ fontWeight: 650, whiteSpace: "nowrap" }}>{money(unit * qty)}</span>
          </div>
        );
      })}

      <div style={{ ...h, ...(showItems ? {} : { marginTop: 0 }) }}>{parent ? "This order (its share of the checkout)" : "Totals"}</div>
      <div style={row}><span>Subtotal</span><span>{money(t.subtotal)}</span></div>
      {(parseFloat(t.discount) > 0 || order.promoCode?.code) && (
        <div style={{ ...row, color: "#16A34A", fontWeight: 700 }}><span>Discount{order.promoCode?.code ? ` (${order.promoCode.code})` : ""}</span><span>-{money(t.discount)}</span></div>
      )}
      <div style={row}>
        <span>
          Shipping{order.shippingMethod || order.shippingAddress?.ShipMethod ? ` (${order.shippingMethod || order.shippingAddress?.ShipMethod})` : ""}
          {order.isSplitOrder && surcharge > 0 && order.splitType === "APPAREL" && <span style={{ color: "#64748B" }}> · apparel share of the cart&apos;s shipping</span>}
          {order.isSplitOrder && surcharge > 0 && order.splitType !== "APPAREL" && !order.shippingPaidOn && <span style={{ color: "#64748B" }}> · {money(surcharge)} of the cart&apos;s shipping went to the apparel order</span>}
        </span>
        <span>{money(t.shipping)}</span>
      </div>
      <TaxRows order={order} />
      <div style={{ ...row, fontWeight: 800, fontSize: "0.95rem", borderTop: "1px dashed #CBD5E1", marginTop: "0.2rem", paddingTop: "0.35rem" }}>
        <span>{parent ? "This order total" : "Total"}</span><span>{money(t.grandTotal)} CAD</span>
      </div>

      {parent && (
        <>
          <div style={h}>Whole checkout (paid together) <SplitTag order={order} size="sm" /></div>
          <div style={row}><span>Subtotal</span><span>{money(parent.subtotal)}</span></div>
          {parseFloat(parent.discount) > 0 && <div style={{ ...row, color: "#16A34A" }}><span>Discount</span><span>-{money(parent.discount)}</span></div>}
          <div style={row}><span>Shipping</span><span>{money(parent.shipping)}</span></div>
          <TaxRows order={order} useParent />
          <div style={{ ...row, fontWeight: 800 }}><span>Customer paid</span><span>{money(parent.grandTotal)} CAD</span></div>
          {Array.isArray(order.splitParts) && (
            <div style={{ color: "#64748B", fontSize: "0.78rem" }}>Split into: {order.splitParts.map((p) => `${p.label} (${String(p.id).slice(-12)})`).join(" + ")}</div>
          )}
        </>
      )}

      {order.id && <ProfitSection key={order.id} orderId={order.id} heading={<div style={h}>Profit (staff only)</div>} />}

      <div style={h}>Payment</div>
      <div style={row}><span>Status</span><span style={{ fontWeight: 700, color: paid ? "#15803D" : "#B45309" }}>{paid ? "Paid" : "Awaiting payment"}</span></div>
      <div style={row}><span>Method</span><span>{paymentMethodLabel(order)}</span></div>
      {paidAt && <div style={row}><span>Paid on</span><span>{paidAt.toLocaleString("en-CA", { dateStyle: "medium", timeStyle: "short" })}</span></div>}
      {order.stripeSessionId && (
        <div style={row}><span>Stripe session</span><span style={{ fontFamily: "monospace", fontSize: "0.75rem", color: "#475569" }} title={order.stripeSessionId}>…{String(order.stripeSessionId).slice(-14)}</span></div>
      )}
    </div>
  );
}
