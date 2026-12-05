// Staff-only pricing & payment breakdown for one order (print or apparel), including the whole
// checkout when a mixed cart was split. Never used on the work sheet.
import { splitCompanionTag } from "@/lib/apparel-orders";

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
      <div style={row}><span>Tax</span><span>{money(t.tax)}</span></div>
      <div style={{ ...row, fontWeight: 800, fontSize: "0.95rem", borderTop: "1px dashed #CBD5E1", marginTop: "0.2rem", paddingTop: "0.35rem" }}>
        <span>{parent ? "This order total" : "Total"}</span><span>{money(t.grandTotal)} CAD</span>
      </div>

      {parent && (
        <>
          <div style={h}>Whole checkout (paid together) <SplitTag order={order} size="sm" /></div>
          <div style={row}><span>Subtotal</span><span>{money(parent.subtotal)}</span></div>
          {parseFloat(parent.discount) > 0 && <div style={{ ...row, color: "#16A34A" }}><span>Discount</span><span>-{money(parent.discount)}</span></div>}
          <div style={row}><span>Shipping</span><span>{money(parent.shipping)}</span></div>
          <div style={row}><span>Tax</span><span>{money(parent.tax)}</span></div>
          <div style={{ ...row, fontWeight: 800 }}><span>Customer paid</span><span>{money(parent.grandTotal)} CAD</span></div>
          {Array.isArray(order.splitParts) && (
            <div style={{ color: "#64748B", fontSize: "0.78rem" }}>Split into: {order.splitParts.map((p) => `${p.label} (${String(p.id).slice(-12)})`).join(" + ")}</div>
          )}
        </>
      )}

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
