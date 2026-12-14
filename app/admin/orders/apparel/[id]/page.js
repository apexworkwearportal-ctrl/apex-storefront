"use client";

// Admin → Apparel Orders → one order: the designed garments (front/back), sizes & quantities,
// colours, print method, the customer's files (forced downloads), delivery, blank orders sent to
// S&S, tracking, status history. Header actions: change the AWM- code, Change status, Email customer,
// Print work sheet, Send blank order to S&S. Every apparel control lives here, not in Print Orders.
import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { doc, getDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { ArrowLeft, Download, Loader2, Mail, Package, Printer, RefreshCw, Shirt, Store, Truck } from "lucide-react";
import { OrderSsInvoices } from "@/components/admin/SsInvoices";
import { EmailCustomerDialog, OrderCodeEditor, TrackingCard } from "@/components/admin/ApparelOrderActions";
import ApparelStatusPill from "@/components/admin/ApparelStatusPill";
import ApparelStatusDialog from "@/components/admin/ApparelStatusDialog";
import SsBlankOrderModal from "@/components/admin/SsBlankOrderModal";
import OrderPricingBreakdown, { SplitTag } from "@/components/admin/OrderPricingBreakdown";
import { customerOf, deliveryOf, garmentLines, orderCodeOf, orderCreatedIso, sizeRollUp, apparelStatus } from "@/lib/apparel-orders";

const card = { background: "#FFFFFF", border: "1px solid #E2E8F0", borderRadius: 12, padding: "1rem 1.1rem" };
const h3 = { fontSize: "0.74rem", fontWeight: 800, color: "#64748B", textTransform: "uppercase", letterSpacing: "0.06em", margin: "0 0 0.6rem" };
const btn = { display: "inline-flex", alignItems: "center", gap: "0.4rem", fontSize: "0.82rem", padding: "0.45rem 0.85rem" };

const fmt = (v) => {
  if (!v) return "";
  const d = typeof v.toDate === "function" ? v.toDate() : typeof v.seconds === "number" ? new Date(v.seconds * 1000) : new Date(v);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleString("en-CA", { dateStyle: "medium", timeStyle: "short" });
};

function Garment({ g }) {
  return (
    <section style={{ ...card, display: "flex", flexDirection: "column", gap: "0.9rem" }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: "0.75rem", flexWrap: "wrap" }}>
        <div>
          <div style={{ fontWeight: 800, fontSize: "1.02rem", color: "#0F172A" }}>{g.name}</div>
          <div style={{ fontSize: "0.78rem", color: "#64748B" }}>{[g.supplier, g.productId, g.fit].filter(Boolean).join(" · ")}</div>
        </div>
        <div style={{ fontWeight: 900, fontSize: "1.1rem" }}>{g.quantity} pcs</div>
      </div>

      {/* Designed product: the customer's artwork on the garment, per side */}
      {g.mockups.length > 0 && (
        <div style={{ display: "grid", gridTemplateColumns: `repeat(${Math.min(g.mockups.length, 3)}, minmax(0, 1fr))`, gap: "0.6rem" }}>
          {g.mockups.map((m) => (
            <figure key={m.side + m.url} style={{ margin: 0, background: "#F8FAFC", border: "1px solid #E2E8F0", borderRadius: 10, padding: "0.5rem", textAlign: "center" }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={m.url} alt={`${g.name} ${m.side}`} style={{ width: "100%", maxHeight: 300, objectFit: "contain" }} />
              <figcaption style={{ fontSize: "0.72rem", fontWeight: 700, color: "#64748B", textTransform: "capitalize" }}>{m.side}</figcaption>
            </figure>
          ))}
        </div>
      )}

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "0.75rem" }}>
        <div style={{ background: "#F8FAFC", borderRadius: 10, padding: "0.7rem 0.8rem" }}>
          <div style={h3}>Colour</div>
          <div style={{ display: "flex", alignItems: "center", gap: "0.45rem", fontWeight: 700 }}>
            {g.colorHex && <i style={{ width: 16, height: 16, borderRadius: "50%", background: g.colorHex, border: "1px solid #CBD5E1" }} />}
            {g.color || "—"}
          </div>
        </div>
        <div style={{ background: "#F8FAFC", borderRadius: 10, padding: "0.7rem 0.8rem" }}>
          <div style={h3}>Print method</div>
          <div style={{ fontWeight: 700 }}>{g.printMethod || "—"}</div>
          {g.printLocation && <div style={{ fontSize: "0.8rem", color: "#475569" }}>{g.printLocation}</div>}
          {g.decorationNote && <div style={{ fontSize: "0.8rem", color: "#475569" }}>{g.decorationNote}</div>}
        </div>
      </div>

      <div>
        <div style={h3}>Sizes</div>
        {g.sizes.length ? (
          <div style={{ display: "flex", flexWrap: "wrap", gap: "0.4rem" }}>
            {g.sizes.map((s) => (
              <div key={s.size} style={{ border: "1px solid #CBD5E1", borderRadius: 8, minWidth: 54, textAlign: "center", overflow: "hidden" }}>
                <div style={{ background: "#F1F5F9", fontSize: "0.72rem", fontWeight: 800, padding: "0.15rem 0.4rem" }}>{s.size}</div>
                <div style={{ fontWeight: 800, padding: "0.25rem 0.4rem" }}>{s.qty}</div>
              </div>
            ))}
          </div>
        ) : <div style={{ fontSize: "0.85rem", color: "#64748B" }}>No size breakdown on this line ({g.quantity} pcs).</div>}
      </div>

      <div>
        <div style={h3}>Customer files</div>
        {g.artwork.length ? g.artwork.map((f, i) => (
          <div key={f.url + i} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "0.6rem", padding: "0.4rem 0", borderTop: i ? "1px solid #F1F5F9" : "none" }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 650, fontSize: "0.86rem", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{f.name}</div>
              <div style={{ fontSize: "0.74rem", color: "#64748B" }}>{[f.side, f.widthIn && f.heightIn ? `${f.widthIn}″ × ${f.heightIn}″` : null].filter(Boolean).join(" · ")}</div>
            </div>
            {f.downloadUrl && (
              <a href={f.downloadUrl} download rel="noopener noreferrer" className="btn btn-outline" style={{ ...btn, padding: "0.3rem 0.65rem", fontSize: "0.76rem" }}>
                <Download size={13} /> Download
              </a>
            )}
          </div>
        )) : <div style={{ fontSize: "0.85rem", color: "#64748B" }}>No files uploaded on this line.</div>}
      </div>

      {g.customerNotes && <div style={{ fontSize: "0.85rem", background: "#FFFBEB", border: "1px solid #FDE68A", borderRadius: 8, padding: "0.55rem 0.7rem" }}><strong>Customer notes:</strong> {g.customerNotes}</div>}
    </section>
  );
}

export default function ApparelOrderPage() {
  const { id } = useParams();
  const orderId = decodeURIComponent(String(id || ""));
  const [order, setOrder] = useState(null);
  const [state, setState] = useState("loading"); // loading | ready | missing | error
  const [dialog, setDialog] = useState(null); // "status" | "ss" | "email"
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let live = true;
    getDoc(doc(db, "orders", orderId))
      .then((snap) => {
        if (!live) return;
        if (!snap.exists()) { setState("missing"); return; }
        setOrder({ id: snap.id, ...snap.data() });
        setState("ready");
      })
      .catch(() => live && setState("error"));
    return () => { live = false; };
  }, [orderId, reloadKey]);

  if (state !== "ready") {
    return (
      <div style={{ padding: "3rem", textAlign: "center", color: "#64748B" }}>
        {state === "loading" ? <><Loader2 className="animate-spin" size={22} style={{ display: "inline-block" }} /> Loading order…</> : state === "missing" ? "Order not found." : "Could not load this order."}
        <div style={{ marginTop: "1rem" }}><Link href="/admin/orders?type=apparel" style={{ color: "#2563EB" }}>← Apparel Orders</Link></div>
      </div>
    );
  }

  const code = orderCodeOf(order);
  const garments = garmentLines(order);
  const roll = sizeRollUp(garments);
  const customer = customerOf(order);
  const delivery = deliveryOf(order);
  const ssHistory = Array.isArray(order.ssOrders) && order.ssOrders.length ? order.ssOrders : order.ssOrder ? [order.ssOrder] : [];
  const history = Array.isArray(order.statusHistory) ? [...order.statusHistory].reverse() : [];
  const hasSs = (order.items || []).some((i) => i?.supplier === "ss" || /^ss-\d+$/.test(String(i?.productId || "")));

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1.1rem" }}>
      <Link href="/admin/orders?type=apparel" style={{ color: "#2563EB", fontSize: "0.85rem", display: "inline-flex", alignItems: "center", gap: "0.3rem", textDecoration: "none" }}>
        <ArrowLeft size={14} /> Apparel Orders
      </Link>

      {/* Header row: code, status, actions */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "1rem", flexWrap: "wrap" }}>
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: "0.7rem", flexWrap: "wrap" }}>
            <OrderCodeEditor key={code} order={order} code={code} onSaved={() => setReloadKey((k) => k + 1)} />
            <ApparelStatusPill value={order.status} />
            <SplitTag order={order} />
          </div>
          <div style={{ fontSize: "0.8rem", color: "#64748B", marginTop: 2 }}>
            Placed {fmt(orderCreatedIso(order))} · {roll.count} garments · Firestore id {order.id}
            {Array.isArray(order.previousOrderCodes) && order.previousOrderCodes.length > 0 && <> · was {order.previousOrderCodes.join(", ")}</>}
          </div>
        </div>
        <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
          <button type="button" className="btn btn-outline" style={btn} onClick={() => setDialog("status")}><RefreshCw size={14} /> Change status</button>
          <button type="button" className="btn btn-outline" style={btn} onClick={() => setDialog("email")}><Mail size={14} /> Email customer</button>
          <a className="btn btn-outline" style={btn} href={`/print/apparel-orders/${encodeURIComponent(order.id)}`} target="_blank" rel="noreferrer"><Printer size={14} /> Print work sheet</a>
          <button type="button" className="btn btn-primary" style={btn} onClick={() => setDialog("ss")} disabled={!hasSs} title={hasSs ? "" : "No S&S garments on this order"}>
            <Package size={14} /> Send blank order to S&amp;S
          </button>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 2fr) minmax(260px, 1fr)", gap: "1rem", alignItems: "start" }} className="apparel-order-grid">
        <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
          {garments.length ? garments.map((g) => <Garment key={g.index} g={g} />) : (
            <div style={{ ...card, color: "#64748B" }}><Shirt size={18} style={{ verticalAlign: "middle" }} /> No apparel lines on this order.</div>
          )}
          <section style={card}>
            <div style={h3}>Pricing &amp; payment</div>
            <OrderPricingBreakdown order={order} />
          </section>
          {roll.perSize.length > 0 && garments.length > 1 && (
            <div style={card}>
              <div style={h3}>All garments by size</div>
              <div style={{ fontWeight: 700 }}>{roll.perSize.map((l) => `${l.size} ${l.qty}`).join(" · ")} — {roll.count} total</div>
            </div>
          )}
        </div>

        <aside style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
          <section style={card}>
            <div style={h3}>Customer</div>
            <div style={{ fontWeight: 750 }}>{customer.name || "—"}</div>
            {customer.email && <div style={{ fontSize: "0.85rem" }}><a href={`mailto:${customer.email}`} style={{ color: "#2563EB" }}>{customer.email}</a></div>}
            {customer.phone && <div style={{ fontSize: "0.85rem" }}>{customer.phone}</div>}
          </section>

          <section style={card}>
            <div style={h3}>Delivery</div>
            <div style={{ display: "flex", alignItems: "center", gap: "0.35rem", fontWeight: 700 }}>
              {delivery.pickup ? <Store size={15} /> : <Truck size={15} />} {delivery.method || (delivery.pickup ? "Store pickup" : "Shipping")}
            </div>
            <div style={{ fontSize: "0.84rem", color: "#334155", marginTop: 4 }}>
              {delivery.pickup ? delivery.address.line1 : [delivery.address.line1, delivery.address.line2, [delivery.address.city, delivery.address.state, delivery.address.zip].filter(Boolean).join(" "), delivery.address.country].filter(Boolean).map((l) => <div key={l}>{l}</div>)}
            </div>
            {(order.shippingClassType || order.shippingClassId) && (
              <div style={{ fontSize: "0.76rem", color: "#64748B", marginTop: 6 }}>
                {order.shippingClassType === "apparel" ? "Apparel shipping class" : order.shippingClassType === "sinalite" ? "Print (SinaLite) rate" : "Shipping class"}
                {order.shippingClassId ? ` · ${order.shippingClassId}` : ""}{order.shippingDeliveryDays ? ` · ${order.shippingDeliveryDays}` : ""}
              </div>
            )}
            {order.shippingPaidOn && <div style={{ fontSize: "0.76rem", color: "#B45309", marginTop: 6 }}>Mixed cart: shipping was charged on {order.shippingPaidOn}. Ship with the same service.</div>}
            {parseFloat(order.shippingApparelSurcharge || 0) > 0 && (
              <div style={{ fontSize: "0.76rem", color: "#475569", marginTop: 4 }}>
                ${parseFloat(order.shippingApparelSurcharge).toFixed(2)} of that shipping covers this apparel (print + apparel cart, apparel under $150).
              </div>
            )}
            {order.trackingNumber && <div style={{ fontSize: "0.8rem", marginTop: 6 }}>Tracking: <strong>{order.trackingNumber}</strong>{order.carrier ? ` (${order.carrier})` : ""}</div>}
          </section>

          {!delivery.pickup && <TrackingCard key={`${order.id}-${order.trackingNumber || ""}`} order={order} onSaved={() => setReloadKey((k) => k + 1)} />}

          <section style={card}>
            <div style={h3}>Blank orders (S&amp;S)</div>
            {ssHistory.length === 0 ? <div style={{ fontSize: "0.84rem", color: "#64748B" }}>None sent yet.</div> : ssHistory.map((o, i) => (
              <div key={i} style={{ fontSize: "0.82rem", padding: "0.35rem 0", borderTop: i ? "1px solid #F1F5F9" : "none" }}>
                <div><strong style={{ fontFamily: "monospace" }}>{o.poNumber || code}</strong> {o.testOrder ? <span style={{ color: "#B45309", fontWeight: 700 }}>TEST</span> : <span style={{ color: "#15803D", fontWeight: 700 }}>LIVE</span>}</div>
                <div style={{ color: "#64748B" }}>
                  {(o.lines || []).reduce((n, l) => n + (l.qty || 0), 0)} garments → {o.shipToKind === "customer" ? "customer" : "shop"}
                  {o.orderNumbers?.length ? ` · S&S #${o.orderNumbers.join(", #")}` : ""} · {fmt(o.submittedAt)}
                </div>
                {o.combinedWith?.length > 1 && <div style={{ color: "#1D4ED8" }}>One S&amp;S order with {o.combinedWith.filter((c) => c !== code).join(", ")}</div>}
                {o.notes && <div style={{ color: "#475569" }}>Notes: {o.notes}</div>}
              </div>
            ))}
          </section>

          <section style={card}>
            <div style={h3}>S&amp;S invoices</div>
            <OrderSsInvoices order={order} />
          </section>

          <section style={card}>
            <div style={h3}>Status history</div>
            {history.length === 0 ? <div style={{ fontSize: "0.84rem", color: "#64748B" }}>Current: {apparelStatus(order.status).label}. No changes recorded here yet.</div> : history.map((h, i) => (
              <div key={i} style={{ fontSize: "0.8rem", padding: "0.3rem 0", borderTop: i ? "1px solid #F1F5F9" : "none", display: "flex", justifyContent: "space-between", gap: "0.5rem" }}>
                <span><ApparelStatusPill value={h.status} size="sm" /> <span style={{ color: "#64748B" }}>{h.by}</span></span>
                <span style={{ color: h.emailed ? "#15803D" : h.notify ? "#B91C1C" : "#94A3B8", whiteSpace: "nowrap" }} title={h.emailError || ""}>
                  {h.emailed ? "emailed" : h.notify ? "email failed" : "not emailed"} · {fmt(h.at)}
                </span>
              </div>
            ))}
          </section>

          {order.isSplitOrder && Array.isArray(order.splitParts) && (
            <section style={card}>
              <div style={h3}>Same checkout</div>
              {order.splitParts.map((p) => (
                <div key={p.id} style={{ fontSize: "0.82rem" }}>{p.label}: <span style={{ fontFamily: "monospace" }}>{p.id}</span>{p.id === order.id ? " (this order)" : ""}</div>
              ))}
            </section>
          )}
        </aside>
      </div>

      <style>{`@media (max-width: 900px) { .apparel-order-grid { grid-template-columns: 1fr !important; } }`}</style>

      {dialog === "status" && (
        <ApparelStatusDialog order={order} onClose={() => setDialog(null)} onSaved={() => setReloadKey((k) => k + 1)} />
      )}
      {dialog === "email" && <EmailCustomerDialog order={order} code={code} onClose={() => setDialog(null)} />}
      {dialog === "ss" && (
        <SsBlankOrderModal order={order} onClose={() => setDialog(null)} onSent={() => setReloadKey((k) => k + 1)} />
      )}
    </div>
  );
}
