"use client";

// Admin → Apparel Orders → one order: the designed garments (front/back), sizes & quantities,
// colours, print method, the customer's files (forced downloads), delivery, blank orders sent to
// S&S, tracking, status history. Header actions: change the AWM- code, Change status, Email customer,
// Print work sheet, Print package labels (4 × 6, one per box), Send blank order to S&S, Blanks Ordered
// (the blanks were ordered outside the website; hides "Send blank order to S&S"). eShipper orders
// also get the "eShipper shipment" card (Generate Label, pickup, View label). Every apparel
// control lives here, not in Print Orders.
import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { doc, getDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { ArrowLeft, Download, Loader2, Mail, Package, PackageCheck, Printer, RefreshCw, Shirt, Store, Tag, Truck, Undo2 } from "lucide-react";
import { adminFetch } from "@/lib/admin-fetch";
import { blanksOrderedVia, liveSsOrders, manualBlanksMark, MAX_BLANKS_NOTE, withBlanksOverlay } from "@/lib/ss-orders";
import { OrderSsInvoices } from "@/components/admin/SsInvoices";
import { EmailCustomerDialog, OrderCodeEditor, TrackingCard } from "@/components/admin/ApparelOrderActions";
import ApparelStatusPill from "@/components/admin/ApparelStatusPill";
import ApparelStatusDialog from "@/components/admin/ApparelStatusDialog";
import SsBlankOrderModal from "@/components/admin/SsBlankOrderModal";
import EshipperShipmentCard from "@/components/admin/EshipperShipmentCard";
import OrderPricingBreakdown, { SplitTag } from "@/components/admin/OrderPricingBreakdown";
import OrderAdSource from "@/components/admin/OrderAdSource";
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

async function postBlanks(body) {
  const res = await adminFetch("/api/admin/apparel-orders/blanks-ordered", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.success) throw new Error(data.error || "Could not save.");
  return data;
}

/** "Blanks Ordered": the owner ordered this order's blanks from S&S himself; an optional note. */
function BlanksOrderedDialog({ order, code, onClose, onSaved }) {
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const save = async () => {
    setBusy(true); setError("");
    try {
      const data = await postBlanks({ orderId: order.id, action: "mark", note });
      onSaved?.(data);
      onClose();
    } catch (e) { setError(e.message); setBusy(false); }
  };
  return (
    <div role="dialog" aria-modal="true" aria-label="Mark blanks as ordered" onClick={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}
      style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,0.55)", zIndex: 1000, display: "flex", alignItems: "flex-start", justifyContent: "center", padding: "10vh 1rem" }}>
      <div style={{ ...card, width: "100%", maxWidth: 460, display: "flex", flexDirection: "column", gap: "0.75rem" }}>
        <div style={{ fontWeight: 800, fontSize: "1.05rem" }}>Blanks ordered for {code}</div>
        <p style={{ margin: 0, fontSize: "0.85rem", color: "#475569" }}>
          Use this when you ordered the blanks from S&amp;S yourself (by phone or on the S&amp;S website). The website then stops offering to order them,
          and this order is left out of the orders you can add to a blank order.
        </p>
        <label style={{ display: "flex", flexDirection: "column", gap: "0.3rem", fontSize: "0.78rem", fontWeight: 700, color: "#64748B" }}>
          Note (optional)
          <input autoFocus value={note} maxLength={MAX_BLANKS_NOTE} onChange={(e) => setNote(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !busy) save(); }}
            placeholder="e.g. ordered by phone, S&S order #12345"
            style={{ padding: "0.5rem 0.6rem", fontSize: "0.88rem", borderRadius: 6, border: "1px solid #CBD5E1", fontWeight: 400, color: "#0F172A" }} />
        </label>
        {error && <div style={{ color: "#B91C1C", fontSize: "0.84rem" }}>{error}</div>}
        <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.5rem" }}>
          <button type="button" className="btn btn-outline" style={btn} onClick={onClose} disabled={busy}>Cancel</button>
          <button type="button" className="btn btn-primary" style={btn} onClick={save} disabled={busy}>
            {busy ? <Loader2 size={14} className="animate-spin" /> : <PackageCheck size={14} />} Mark blanks ordered
          </button>
        </div>
      </div>
    </div>
  );
}

export default function ApparelOrderPage() {
  const { id } = useParams();
  const orderId = decodeURIComponent(String(id || ""));
  const [order, setOrder] = useState(null);
  const [state, setState] = useState("loading"); // loading | ready | missing | error
  const [dialog, setDialog] = useState(null); // "status" | "ss" | "email" | "blanks"
  const [blanksBusy, setBlanksBusy] = useState(false);
  const [blanksMsg, setBlanksMsg] = useState("");
  const [overlayFailed, setOverlayFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  // Package labels to print, one per box. Kept as typed (so the field can be cleared and
  // retyped); forced to 1-20 only when building the link.
  const [boxes, setBoxes] = useState("1");
  const boxCount = Math.min(20, Math.max(1, parseInt(boxes, 10) || 1));

  useEffect(() => {
    let live = true;
    // "Blanks Ordered" marks made on this computer are kept in a local file, not on the live
    // order (production returns none): laid over the order read from the database.
    // If they can't be read, say so (rather than quietly showing the order as not ordered).
    const overlay = adminFetch("/api/admin/apparel-orders/blanks-ordered")
      .then((r) => { if (!r.ok) throw new Error("overlay"); return r.json(); })
      .then((d) => { if (live) setOverlayFailed(false); return d?.local ? d.overlay : null; })
      .catch(() => { if (live) setOverlayFailed(true); return null; });
    Promise.all([getDoc(doc(db, "orders", orderId)), overlay])
      .then(([snap, local]) => {
        if (!live) return;
        if (!snap.exists()) { setState("missing"); return; }
        setOrder(withBlanksOverlay({ id: snap.id, ...snap.data() }, local));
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
  // Blanks ordered: sent to S&S from here ("website") or marked by hand ("manual"). Either way the
  // "Send blank order to S&S" button is replaced by this state (a repeat goes on a new order).
  const blanksVia = blanksOrderedVia(order);
  const manualMark = manualBlanksMark(order);
  const lastLive = liveSsOrders(order).slice(-1)[0];
  const undoBlanks = async () => {
    if (!window.confirm(`Remove the "Blanks ordered" mark from ${code}? The "Send blank order to S&S" button comes back.`)) return;
    setBlanksBusy(true); setBlanksMsg("");
    try {
      const data = await postBlanks({ orderId: order.id, action: "undo" });
      if (data.local) setBlanksMsg("Saved on this computer only (the live order was not changed).");
      setReloadKey((k) => k + 1);
    } catch (e) { setBlanksMsg(e.message); }
    finally { setBlanksBusy(false); }
  };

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
          {/* Package label (4 × 6 thermal): no prices or contact details; one copy per box */}
          <span style={{ display: "inline-flex", alignItems: "stretch" }}>
            <a className="btn btn-outline" style={{ ...btn, borderTopRightRadius: 0, borderBottomRightRadius: 0 }} href={`/print/apparel-orders/${encodeURIComponent(order.id)}/label?boxes=${boxCount}`} target="_blank" rel="noreferrer"><Tag size={14} /> Print label</a>
            <label title="How many boxes (one label each)" style={{ display: "inline-flex", alignItems: "center", gap: "0.25rem", fontSize: "0.78rem", color: "#475569", border: "1px solid #CBD5E1", borderLeft: "none", borderRadius: "0 8px 8px 0", padding: "0 0.45rem", background: "#FFFFFF" }}>
              Boxes
              <input type="number" min={1} max={20} value={boxes} aria-label="Number of boxes (labels to print)"
                onChange={(e) => setBoxes(e.target.value)} onBlur={() => setBoxes(String(boxCount))}
                style={{ width: 44, padding: "0.2rem 0.25rem", border: "1px solid #E2E8F0", borderRadius: 6, fontSize: "0.82rem" }} />
            </label>
          </span>
          {blanksVia ? (
            <span style={{ display: "inline-flex", alignItems: "center", gap: "0.45rem", fontSize: "0.82rem", fontWeight: 700, color: "#15803D", background: "#F0FDF4", border: "1px solid #BBF7D0", borderRadius: 8, padding: "0.35rem 0.7rem" }}>
              <PackageCheck size={15} />
              {blanksVia === "manual"
                ? `Blanks ordered — marked by hand on ${fmt(manualMark.at) || "—"}`
                : `Blanks ordered — sent to S&S${lastLive?.submittedAt ? ` on ${fmt(lastLive.submittedAt)}` : ""}`}
              {blanksVia === "manual" && (
                <button type="button" onClick={undoBlanks} disabled={blanksBusy} title='Remove the "Blanks ordered" mark'
                  style={{ display: "inline-flex", alignItems: "center", gap: "0.25rem", border: "1px solid #86EFAC", background: "#FFFFFF", color: "#166534", borderRadius: 6, padding: "0.15rem 0.45rem", fontSize: "0.76rem", fontWeight: 700, cursor: "pointer" }}>
                  {blanksBusy ? <Loader2 size={12} className="animate-spin" /> : <Undo2 size={12} />} Undo
                </button>
              )}
            </span>
          ) : (
            <>
              <button type="button" className="btn btn-outline" style={btn} onClick={() => { setBlanksMsg(""); setDialog("blanks"); }} title="You ordered the blanks from S&S yourself (by phone or on the S&S website)">
                <PackageCheck size={14} /> Blanks Ordered
              </button>
              <button type="button" className="btn btn-primary" style={btn} onClick={() => setDialog("ss")} disabled={!hasSs} title={hasSs ? "" : "No S&S garments on this order"}>
                <Package size={14} /> Send blank order to S&amp;S
              </button>
            </>
          )}
        </div>
      </div>
      {blanksMsg && <div style={{ fontSize: "0.8rem", color: "#B45309", marginTop: "-0.6rem" }}>{blanksMsg}</div>}
      {overlayFailed && <div style={{ fontSize: "0.8rem", color: "#B91C1C", marginTop: "-0.6rem" }}>Could not read the Blanks Ordered marks saved on this computer, so a mark made here may not show. Reload to try again (sending blanks for a marked order is still refused).</div>}

      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 2fr) minmax(260px, 1fr)", gap: "1rem", alignItems: "start" }} className="apparel-order-grid">
        <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
          {garments.length ? garments.map((g) => <Garment key={g.index} g={g} />) : (
            <div style={{ ...card, color: "#64748B" }}><Shirt size={18} style={{ verticalAlign: "middle" }} /> No apparel lines on this order.</div>
          )}
          <section style={card}>
            <div style={h3}>Pricing &amp; payment</div>
            <OrderAdSource order={order} />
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
                {order.shippingClassType === "apparel" ? "Apparel shipping class" : order.shippingClassType === "sinalite" ? "Print (SinaLite) rate" : order.shippingClassType === "local" ? "Local next-day delivery" : order.shippingClassType === "eshipper" ? "eShipper live rate" : "Shipping class"}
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

          {!delivery.pickup && <EshipperShipmentCard key={order.id} orderId={order.id} onChanged={() => setReloadKey((k) => k + 1)} />}

          {!delivery.pickup && <TrackingCard key={`${order.id}-${order.trackingNumber || ""}`} order={order} onSaved={() => setReloadKey((k) => k + 1)} />}

          <section style={card}>
            <div style={h3}>Blank orders (S&amp;S)</div>
            {manualMark && (
              <div style={{ fontSize: "0.82rem", padding: "0 0 0.4rem", marginBottom: ssHistory.length ? "0.3rem" : 0, borderBottom: ssHistory.length ? "1px solid #F1F5F9" : "none" }}>
                <div><strong style={{ color: "#15803D" }}>Ordered outside the website</strong> <span style={{ color: "#64748B" }}>(marked by hand)</span></div>
                <div style={{ color: "#64748B" }}>{fmt(manualMark.at)}{manualMark.by ? ` · ${manualMark.by}` : ""}</div>
                {manualMark.note && <div style={{ color: "#475569" }}>Note: {manualMark.note}</div>}
              </div>
            )}
            {ssHistory.length === 0 ? (!manualMark && <div style={{ fontSize: "0.84rem", color: "#64748B" }}>None sent yet.</div>) : ssHistory.map((o, i) => (
              <div key={i} style={{ fontSize: "0.82rem", padding: "0.35rem 0", borderTop: i ? "1px solid #F1F5F9" : "none" }}>
                <div><strong style={{ fontFamily: "monospace" }}>{o.poNumber || code}</strong> {o.testOrder ? <span style={{ color: "#B45309", fontWeight: 700 }}>TEST</span> : <span style={{ color: "#15803D", fontWeight: 700 }}>LIVE</span>}</div>
                <div style={{ color: "#64748B" }}>
                  {(o.lines || []).reduce((n, l) => n + (l.qty || 0), 0)} garments → {o.shipToKind === "customer" ? "customer" : "shop"}
                  {o.orderNumbers?.length ? ` · S&S #${o.orderNumbers.join(", #")}` : ""} · {fmt(o.submittedAt)}
                </div>
                {o.combinedWith?.length > 1 && <div style={{ color: "#1D4ED8" }}>One S&amp;S order with {o.combinedWith.filter((c) => c !== code).join(", ")}</div>}
                {o.repeatOf?.length > 0 && <div style={{ color: "#92400E" }}>Repeat of {o.repeatOf.join(", ")}</div>}
                {Array.isArray(o.extraLines) && o.extraLines.length > 0 && (
                  <div style={{ color: "#475569" }}>
                    Added: {o.extraLines.map((l) => `${l.style || ""} ${l.color || ""} ${l.size || ""} ×${l.qty} (${l.source === "repeat" ? `from ${l.fromCode}` : "by hand"})`.trim()).join("; ")}
                  </div>
                )}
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
      {dialog === "blanks" && (
        <BlanksOrderedDialog order={order} code={code} onClose={() => setDialog(null)}
          onSaved={(d) => { if (d.local) setBlanksMsg("Saved on this computer only (the live order was not changed)."); setReloadKey((k) => k + 1); }} />
      )}
      {dialog === "ss" && (
        <SsBlankOrderModal order={order} onClose={() => setDialog(null)} onSent={() => setReloadKey((k) => k + 1)} />
      )}
    </div>
  );
}
