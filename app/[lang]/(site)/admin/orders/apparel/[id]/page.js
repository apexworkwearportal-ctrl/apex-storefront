"use client";

// Admin → Apparel Orders → one order: the designed garments (front/back), sizes & quantities,
// colours, print method, the customer's files (forced downloads), delivery, blank orders sent to
// S&S, tracking, status history. Header actions: change the AWM- code, Change status, Email customer,
// Work sheet, Print package labels (4 × 6, one per box). "Next step": Send blank order to S&S, or
// Blanks Ordered (the blanks were ordered outside the website; hides "Send blank order to S&S").
// Production progress is internal (staff only); the customer only sees the status. eShipper orders
// also get the "eShipper shipment" card (Generate Label, pickup, View label). Every apparel
// control lives here, not in Print Orders.
import { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useParams } from "next/navigation";
import { doc, getDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { ArrowLeft, Download, FileText, Mail, Package, PackageCheck, Phone, Printer, RefreshCw, Shirt, Store, Tag, Truck, Undo2 } from "lucide-react";
import { adminFetch } from "@/lib/admin-fetch";
import { blanksOrderedVia, liveSsOrders, manualBlanksMark, MAX_BLANKS_NOTE, withBlanksOverlay } from "@/lib/ss-orders";
import { OrderCodeEditor } from "@/components/admin/ApparelOrderActions";
import { NotifyCustomerDialog, postAdmin, useStableHandler } from "@/components/admin/EmailFlow";
import ApparelStatusPill from "@/components/admin/ApparelStatusPill";
import OrderShippingSection from "@/components/admin/OrderShippingSection";
import OrderPricingBreakdown, { SplitTag } from "@/components/admin/OrderPricingBreakdown";
import { customerOf, deliveryOf, garmentLines, orderCodeOf, orderCreatedIso, sizeRollUp, apparelStatus } from "@/lib/apparel-orders";
import { apparelShippingAdminNote } from "@/lib/shipping-rules";
import { Button, Card, Empty, ErrorState, Input, Label, InternalTag, Note, ProductionProgress, Sheet, SkeletonPage, useConfirm } from "@/components/admin/ui";
import s from "./page.module.css";

// The pop-ups load only when opened (keeps the order page light).
const ApparelStatusDialog = dynamic(() => import("@/components/admin/ApparelStatusDialog"), { ssr: false });
const SsBlankOrderModal = dynamic(() => import("@/components/admin/SsBlankOrderModal"), { ssr: false });
const EmailCustomerDialog = dynamic(() => import("@/components/admin/ApparelOrderActions").then((m) => m.EmailCustomerDialog), { ssr: false });

const fmt = (v) => {
  if (!v) return "";
  const d = typeof v.toDate === "function" ? v.toDate() : typeof v.seconds === "number" ? new Date(v.seconds * 1000) : new Date(v);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleString("en-CA", { dateStyle: "medium", timeStyle: "short" });
};

const cap = { margin: "0 0 8px", display: "block" };

// Production progress (internal, display only): where the work is inside the shop.
const PROGRESS_STEPS = [
  { id: "received", label: "Received" },
  { id: "blanks", label: "Order blanks" },
  { id: "production", label: "In production" },
  { id: "ship", label: "Ship" },
  { id: "completed", label: "Completed" },
];
// Display only. A cancelled order has no current step. Saved tracking puts a shipped order on the
// Ship step even when the status was not moved on yet (GAPS: Ship comes from tracking / pickup).
function progressOf(status, blanksVia, pickup, tracked) {
  const steps = PROGRESS_STEPS.map((x) => (x.id === "ship" && pickup ? { ...x, label: "Ready for pickup" } : x));
  if (status === "cancelled") return { steps, current: null, cancelled: true };
  const current = status === "completed" || status === "delivered" ? "completed"
    : status === "shipped" || status === "ready_to_pickup" || (tracked && !pickup) ? "ship"
      : status === "in_production" ? "production"
        : blanksVia ? "production" : "blanks";
  return { steps, current };
}

const initialsOf = (name) => String(name || "").trim().split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join("") || "?";

function Garment({ g }) {
  return (
    <Card pad className="ax-sec">
      <div className="ax-spread" style={{ alignItems: "flex-start" }}>
        <div style={{ minWidth: 0 }}>
          <span className="ax-cap" style={cap}>Garment</span>
          <div className="ax-t3">{g.name}</div>
          <div className="ax-sub ax-small">{[g.supplier, g.productId, g.fit].filter(Boolean).join(" · ")}</div>
        </div>
        <div className="ax-num" style={{ fontWeight: 700, fontSize: 17, whiteSpace: "nowrap" }}>{g.quantity} pcs</div>
      </div>

      {/* Designed product: the customer's artwork on the garment, per side */}
      {g.mockups.length > 0 && (
        <div className={s.mockups} style={{ gridTemplateColumns: `repeat(${Math.min(g.mockups.length, 3)}, minmax(0, 1fr))` }}>
          {g.mockups.map((m) => (
            <figure key={m.side + m.url} className={s.mockup}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={m.url} alt={`${g.name} ${m.side}`} />
              <figcaption>{m.side}</figcaption>
            </figure>
          ))}
        </div>
      )}

      <div className="ax-grid2">
        <div className={s.tile}>
          <span className="ax-cap" style={cap}>Colour</span>
          <div className="ax-row" style={{ gap: 7, fontWeight: 600 }}>
            {g.colorHex && <i className={s.swatch} style={{ background: g.colorHex }} />}
            {g.color || "—"}
          </div>
        </div>
        <div className={s.tile}>
          <span className="ax-cap" style={cap}>Print method</span>
          <div style={{ fontWeight: 600 }}>{g.printMethod || "—"}</div>
          {g.printLocation && <div className="ax-sub ax-small">{g.printLocation}</div>}
          {g.decorationNote && <div className="ax-sub ax-small">{g.decorationNote}</div>}
        </div>
      </div>

      <div>
        <span className="ax-cap" style={cap}>Sizes</span>
        {g.sizes.length ? (
          <div className={s.sizes}>
            {g.sizes.map((z) => (
              <div key={z.size} className={s.size}><span>{z.size}</span><b className="ax-num">{z.qty}</b></div>
            ))}
          </div>
        ) : <div className="ax-sub ax-small">No size breakdown on this line ({g.quantity} pcs).</div>}
      </div>

      <div>
        <span className="ax-cap" style={cap}>Customer files</span>
        {g.artwork.length ? g.artwork.map((f, i) => (
          <div key={f.url + i} className={s.fileRow}>
            <div className="ax-row" style={{ minWidth: 0, flexWrap: "nowrap", gap: 10 }}>
              <span className="ax-ico" aria-hidden="true"><FileText size={16} /></span>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 600, fontSize: 13.5, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{f.name}</div>
                <div className="ax-sub ax-small">{[f.side, f.widthIn && f.heightIn ? `${f.widthIn}″ × ${f.heightIn}″` : null].filter(Boolean).join(" · ")}</div>
              </div>
            </div>
            {f.downloadUrl && (
              <a href={f.downloadUrl} download rel="noopener noreferrer" className="ax-btn ax-btn-sm">
                <Download size={13} aria-hidden="true" /> Download
              </a>
            )}
          </div>
        )) : <div className="ax-sub ax-small">No files uploaded on this line.</div>}
      </div>

      {g.customerNotes && <Note tone="warn"><strong>Customer notes:</strong> {g.customerNotes}</Note>}
    </Card>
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
  const close = useStableHandler(onClose);
  const save = async () => {
    setBusy(true); setError("");
    try {
      const data = await postBlanks({ orderId: order.id, action: "mark", note });
      onSaved?.(data);
      onClose();
    } catch (e) { setError(e.message); setBusy(false); }
  };
  return (
    <Sheet open onClose={close} busy={busy} width="narrow" icon={PackageCheck}
      title={`Blanks ordered for ${code}`}
      subtitle="Ordered another way: by phone or on the S&S website."
      footer={<>
        <Button variant="ghost" onClick={onClose} disabled={busy}>Cancel</Button>
        <Button variant="primary" icon={PackageCheck} loading={busy} onClick={save} disabled={busy}>Mark blanks ordered</Button>
      </>}>
      <p className="ax-sub" style={{ margin: 0, fontSize: 13.5 }}>
        Use this when you ordered the blanks from S&amp;S yourself (by phone or on the S&amp;S website). The website then stops offering to order them,
        and this order is left out of the orders you can add to a blank order.
      </p>
      <Label label="Note (optional)">
        <Input autoFocus value={note} maxLength={MAX_BLANKS_NOTE} onChange={(e) => setNote(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !busy) save(); }}
          placeholder="e.g. ordered by phone, S&S order #12345" />
      </Label>
      {error && <Note tone="bad">{error}</Note>}
    </Sheet>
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
  // On this computer: the status and tracking an eShipper label left in the local file (the live
  // order is read here and never changed from this computer); laid over the order shown.
  const [eshipOverlay, setEshipOverlay] = useState(null);
  const eshipOverlayRef = useRef(null);
  // A real label was booked: "email the customer that it has shipped?" with its tracking.
  const [shippedNotify, setShippedNotify] = useState(null);
  // Package labels to print, one per box. Kept as typed (so the field can be cleared and
  // retyped); forced to 1-20 only when building the link.
  const [boxes, setBoxes] = useState("1");
  const boxCount = Math.min(20, Math.max(1, parseInt(boxes, 10) || 1));
  const confirm = useConfirm();
  const closeDialog = useCallback(() => setDialog(null), []);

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
        setOrder(withEshipOverlay(withBlanksOverlay({ id: snap.id, ...snap.data() }, local), eshipOverlayRef.current));
        setState("ready");
      })
      .catch(() => live && setState("error"));
    return () => { live = false; };
  }, [orderId, reloadKey]);

  useEffect(() => {
    eshipOverlayRef.current = eshipOverlay;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (eshipOverlay) setOrder((o) => (o ? withEshipOverlay(o, eshipOverlay) : o));
  }, [eshipOverlay]);

  const backLink = (
    <Link href="/admin/orders?type=apparel" className="ax-acc ax-small" style={{ display: "inline-flex", alignItems: "center", gap: 4, textDecoration: "none", fontWeight: 600, minHeight: 32 }}>
      <ArrowLeft size={14} aria-hidden="true" /> Apparel Orders
    </Link>
  );

  if (state !== "ready") {
    return (
      <div className="ax-col" style={{ gap: 14 }}>
        {backLink}
        {state === "loading" ? <SkeletonPage cards={2} />
          : <Card><ErrorState title={state === "missing" ? "Order not found." : "Could not load this order."} onRetry={state === "error" ? () => { setState("loading"); setReloadKey((k) => k + 1); } : undefined} /></Card>}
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
    if (!(await confirm({ title: "Remove the \"Blanks ordered\" mark?", body: `Remove the "Blanks ordered" mark from ${code}? The "Send blank order to S&S" button comes back.`, confirmLabel: "Remove mark", danger: true }))) return;
    setBlanksBusy(true); setBlanksMsg("");
    try {
      const data = await postBlanks({ orderId: order.id, action: "undo" });
      if (data.local) setBlanksMsg("Saved on this computer only (the live order was not changed).");
      setReloadKey((k) => k + 1);
    } catch (e) { setBlanksMsg(e.message); }
    finally { setBlanksBusy(false); }
  };
  const progress = progressOf(order.status, blanksVia, delivery.pickup, Boolean(order.trackingNumber || order.shippingTrackingNumber || order.trackingUrl));
  const progressRight = <span className="ax-row" style={{ gap: 8 }}><span className="ax-ter ax-small">Customer sees</span><ApparelStatusPill value={order.status} /><Button size="sm" variant="plain" icon={RefreshCw} onClick={() => setDialog("status")}>Change status…</Button></span>;
  const garmentSummary = garments.map((g) => [`${g.quantity} × ${g.name}`, g.color, g.sizes.map((z) => z.size).join("/")].filter(Boolean).join(", ")).join("; ");

  // "Next step": the blank order (sent / marked), or the two ways to order it.
  const nextStep = (phone) => (
    <div className={phone ? "ax-card ax-card-pad ax-only-phone" : `${s.nextBar} ax-glass ax-hide-phone`} role="region" aria-label="Next step">
      {blanksVia ? (
        <>
          <span className="ax-row" style={{ gap: 8, fontSize: 13.5, fontWeight: 600 }}>
            <PackageCheck size={16} aria-hidden="true" style={{ color: "var(--green)" }} />
            {blanksVia === "manual"
              ? `Blanks ordered — marked by hand on ${fmt(manualMark.at) || "—"}`
              : `Blanks ordered — sent to S&S${lastLive?.submittedAt ? ` on ${fmt(lastLive.submittedAt)}` : ""}`}
          </span>
          {blanksVia === "manual" && (
            <Button variant="ghost" size="sm" icon={Undo2} loading={blanksBusy} onClick={undoBlanks} disabled={blanksBusy} title='Remove the "Blanks ordered" mark'>Undo…</Button>
          )}
        </>
      ) : (
        <>
          <span className="ax-row" style={{ gap: 10, minWidth: 0, flex: "1 1 260px", flexWrap: "nowrap" }}>
            <span className="ax-ico" aria-hidden="true"><Package size={16} /></span>
            <span style={{ minWidth: 0 }}>
              <span className="ax-cap" style={{ display: "block" }}>Next step</span>
              <span style={{ fontSize: 13.5, fontWeight: 600 }}>Order the blanks from S&amp;S{garmentSummary ? <span className="ax-sub" style={{ fontWeight: 500 }}> · {garmentSummary}</span> : null}</span>
            </span>
          </span>
          <span className="ax-row" style={{ gap: 8 }}>
            <Button variant="ghost" icon={PackageCheck} onClick={() => { setBlanksMsg(""); setDialog("blanks"); }} title="You ordered the blanks from S&S yourself (by phone or on the S&S website)">
              Ordered by phone or web…
            </Button>
            <Button variant="primary" icon={Package} onClick={() => setDialog("ss")} disabled={!hasSs} title={hasSs ? "" : "No S&S garments on this order"}>
              Send blank order to S&amp;S…
            </Button>
          </span>
        </>
      )}
    </div>
  );

  return (
    <div className="ax-col" style={{ gap: 16 }}>
      {backLink}

      {/* Header: code (editable), customer status, actions */}
      <div className={`${s.head} ax-rise d1`}>
        <div style={{ minWidth: 0 }}>
          <div className={s.titleRow}>
            <OrderCodeEditor key={code} order={order} code={code} onSaved={() => setReloadKey((k) => k + 1)} />
            <span className="ax-row" style={{ gap: 6 }}><span className="ax-ter ax-small">Customer status</span><ApparelStatusPill value={order.status} /></span>
            <SplitTag order={order} />
          </div>
          <div className="ax-sub ax-small" style={{ marginTop: 4 }}>
            {customer.name ? `${customer.name} · ` : ""}Placed {fmt(orderCreatedIso(order))} · {roll.count} garments · Firestore id <span className="ax-code">{order.id}</span>
            {Array.isArray(order.previousOrderCodes) && order.previousOrderCodes.length > 0 && <> · was {order.previousOrderCodes.join(", ")}</>}
          </div>
        </div>
        <div className={s.actions}>
          <Button icon={RefreshCw} onClick={() => setDialog("status")}>Change status…</Button>
          <Button icon={Mail} onClick={() => setDialog("email")}>Email customer…</Button>
          <Button icon={Printer} href={`/print/apparel-orders/${encodeURIComponent(order.id)}`} external>Work sheet</Button>
          {/* Package label (4 × 6 thermal): no prices or contact details; one copy per box */}
          <Button icon={Tag} href={`/print/apparel-orders/${encodeURIComponent(order.id)}/label?boxes=${boxCount}`} external>
            Print label · {boxCount} box{boxCount === 1 ? "" : "es"}
          </Button>
          <label className={s.boxes} title="How many boxes (one label each)">
            Boxes
            <Input type="number" min={1} max={20} value={boxes} aria-label="Number of boxes (labels to print)"
              onChange={(e) => setBoxes(e.target.value)} onBlur={() => setBoxes(String(boxCount))} />
          </label>
        </div>
      </div>
      {blanksMsg && <div className="ax-warn ax-small" role="status">{blanksMsg}</div>}
      {overlayFailed && <Note tone="bad">Could not read the Blanks Ordered marks saved on this computer, so a mark made here may not show. Reload to try again (sending blanks for a marked order is still refused).</Note>}

      <div className="ax-rise d2">
        {progress.cancelled ? (
          <section className="ax-card ax-card-pad" aria-label="Production progress (internal, staff only)">
            <div className="ax-spread">
              <div className="ax-row"><h2 className="ax-t3">Production progress</h2><InternalTag /></div>
              {progressRight}
            </div>
            <div className="ax-sub" style={{ marginTop: 10 }}>Cancelled: no production steps left for this order.</div>
          </section>
        ) : (
          <ProductionProgress steps={progress.steps} current={progress.current} right={progressRight} />
        )}
        <div className="ax-ter ax-small" style={{ marginTop: 6 }}>These steps track work inside the shop and are never shown to the customer. What the customer sees, in emails and their portal, is only the status set with Change status.</div>
      </div>

      {nextStep(true)}

      <div className={`${s.grid} ax-rise d3`}>
        <div className={s.main}>
          {garments.length ? garments.map((g) => <Garment key={g.index} g={g} />) : (
            <Card><Empty icon={Shirt} title="No apparel lines on this order." /></Card>
          )}
          <Card pad className="ax-sec">
            <h2 className="ax-cap" style={{ margin: 0 }}>Pricing and payment</h2>
            <OrderPricingBreakdown order={order} />
          </Card>
          {roll.perSize.length > 0 && garments.length > 1 && (
            <Card pad>
              <span className="ax-cap" style={cap}>All garments by size</span>
              <div className="ax-num" style={{ fontWeight: 600 }}>{roll.perSize.map((l) => `${l.size} ${l.qty}`).join(" · ")} — {roll.count} total</div>
            </Card>
          )}
        </div>

        <aside className={s.side}>
          <Card pad className="ax-sec">
            <h2 className="ax-cap" style={{ margin: 0 }}>Customer</h2>
            <div className="ax-row" style={{ flexWrap: "nowrap", gap: 12 }}>
              <span className={s.avatar} aria-hidden="true">{initialsOf(customer.name)}</span>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 600 }}>{customer.name || "—"}</div>
                {customer.email && <div className="ax-small" style={{ overflowWrap: "anywhere" }}><a href={`mailto:${customer.email}`} className="ax-acc">{customer.email}</a></div>}
                {customer.phone && <div className="ax-small ax-sub">{customer.phone}</div>}
              </div>
            </div>
            <div className="ax-row" style={{ gap: 8 }}>
              <Button size="sm" icon={Mail} onClick={() => setDialog("email")}>Email…</Button>
              {customer.phone && <Button size="sm" variant="ghost" icon={Phone} href={`tel:${String(customer.phone).replace(/[^\d+]/g, "")}`}>Call</Button>}
            </div>
          </Card>

          <Card pad className="ax-sec">
            <h2 className="ax-cap" style={{ margin: 0 }}>Delivery</h2>
            <div className="ax-row" style={{ gap: 6, fontWeight: 600 }}>
              {delivery.pickup ? <Store size={15} aria-hidden="true" /> : <Truck size={15} aria-hidden="true" />} {delivery.method || (delivery.pickup ? "Store pickup" : "Shipping")}
            </div>
            <div className="ax-small">
              {delivery.pickup ? delivery.address.line1 : [delivery.address.line1, delivery.address.line2, [delivery.address.city, delivery.address.state, delivery.address.zip].filter(Boolean).join(" "), delivery.address.country].filter(Boolean).map((l) => <div key={l}>{l}</div>)}
            </div>
            {(order.shippingClassType || order.shippingClassId) && (
              <div className="ax-ter ax-small">
                {order.shippingClassType === "apparel" ? "Apparel shipping class" : order.shippingClassType === "sinalite" ? "Print (SinaLite) rate" : order.shippingClassType === "local" ? "Local next-day delivery" : order.shippingClassType === "eshipper" ? "eShipper live rate" : "Shipping class"}
                {order.shippingClassId ? ` · ${order.shippingClassId}` : ""}{order.shippingDeliveryDays ? ` · ${order.shippingDeliveryDays}` : ""}
              </div>
            )}
            {order.shippingPaidOn && (order.shippingApparel
              ? <div className="ax-warn ax-small">Mixed cart: the print shipping was charged on {order.shippingPaidOn}. This apparel ships separately: {apparelShippingAdminNote(order.shippingApparel)}.</div>
              : <div className="ax-warn ax-small">Mixed cart: shipping was charged on {order.shippingPaidOn}. Ship with the same service.</div>)}
            {parseFloat(order.shippingApparelSurcharge || 0) > 0 && (
              <div className="ax-sub ax-small">
                {order.shippingApparel
                  ? `$${parseFloat(order.shippingApparelSurcharge).toFixed(2)} of the cart's shipping paid for this apparel (print + apparel cart, priced by address).`
                  : `$${parseFloat(order.shippingApparelSurcharge).toFixed(2)} of that shipping covers this apparel (print + apparel cart, apparel under $150).`}
              </div>
            )}
            {order.trackingNumber && <div className="ax-small">Tracking: <strong className="ax-code">{order.trackingNumber}</strong>{order.carrier ? ` (${order.carrier})` : ""}</div>}
          </Card>

          {/* Shipping: eShipper / Huuneh / manual tracking, with "Change shipping type" (components/admin/OrderShippingSection.js) */}
          {!delivery.pickup && (
            <OrderShippingSection key={order.id} order={order}
              onChanged={() => setReloadKey((k) => k + 1)}
              onOverlay={(o) => setEshipOverlay((prev) => (JSON.stringify(prev) === JSON.stringify(o) ? prev : o))}
              onShipped={(d) => { if (d?.shippedTracking) setShippedNotify({ ...d.shippedTracking, booked: true, startAt: "ask", changed: (d.statusChanged || []).some((c) => c.orderId === order.id), local: Boolean(d.local) }); }}
              onTrackingSaved={(value, d, then) => {
                const changed = (d?.statusChanged || []).some((c) => c.orderId === order.id);
                const fields = { carrier: value.carrier || null, trackingNumber: value.number || null, shippingTrackingNumber: value.number || null, trackingUrl: value.url || null, ...(changed ? { status: "shipped" } : {}) };
                // On this computer the order isn't changed: lay the saved fields and the new history entry over it.
                const history = Array.isArray(d?.order?.statusHistory) ? d.order.statusHistory : null;
                if (d?.local) setEshipOverlay((prev) => ({ ...(prev || {}), ...fields, ...(history ? { statusHistoryAdded: history } : {}) }));
                else setReloadKey((k) => k + 1);
                if (value.number || value.url) setShippedNotify({ carrier: value.carrier, trackingNumber: value.number, trackingUrl: value.url, booked: false, startAt: then === "preview" ? "preview" : "ask", changed, local: Boolean(d?.local) });
              }} />
          )}
          {shippedNotify && (
            <NotifyCustomerDialog
              startAt={shippedNotify.startAt || "ask"}
              question={`${shippedNotify.booked ? "Label booked" : "Tracking saved"}${shippedNotify.changed ? " and the order is now Shipped" : ""}${shippedNotify.booked ? ", with its tracking saved" : ""}${shippedNotify.local ? " (on this computer only: the live order is not changed). Careful: Send still emails the real customer from here" : ""}. Do you want to email the customer that it has shipped, with tracking?`}
              loadPreview={async () => (await postAdmin(`/api/admin/apparel-orders/${encodeURIComponent(order.id)}/notify`, { status: "shipped", carrier: shippedNotify.carrier, trackingNumber: shippedNotify.trackingNumber, trackingUrl: shippedNotify.trackingUrl, preview: true })).email}
              send={() => postAdmin(`/api/admin/apparel-orders/${encodeURIComponent(order.id)}/notify`, { status: "shipped", carrier: shippedNotify.carrier, trackingNumber: shippedNotify.trackingNumber, trackingUrl: shippedNotify.trackingUrl })}
              onClose={() => { setShippedNotify(null); setReloadKey((k) => k + 1); }}
            />
          )}

          <Card pad className="ax-sec">
            <div className="ax-spread">
              <h2 className="ax-cap" style={{ margin: 0 }}>Blank orders (S&amp;S)</h2>
              {!manualMark && ssHistory.length === 0 && <span className="ax-pill s-pending">Not sent</span>}
            </div>
            {manualMark && (
              <div className={s.listRow}>
                <div><strong className="ax-ok">Ordered outside the website</strong> <span className="ax-sub">(marked by hand)</span></div>
                <div className="ax-sub">{fmt(manualMark.at)}{manualMark.by ? ` · ${manualMark.by}` : ""}</div>
                {manualMark.note && <div>Note: {manualMark.note}</div>}
              </div>
            )}
            {ssHistory.length === 0 ? (!manualMark && <div className="ax-sub ax-small">None sent yet.</div>) : ssHistory.map((o, i) => (
              <div key={i} className={s.listRow}>
                <div><strong className="ax-code">{o.poNumber || code}</strong> {o.testOrder ? <span className="ax-warn" style={{ fontWeight: 700 }}>TEST</span> : <span className="ax-ok" style={{ fontWeight: 700 }}>LIVE</span>}</div>
                <div className="ax-sub">
                  {(o.lines || []).reduce((n, l) => n + (l.qty || 0), 0)} garments → {o.shipToKind === "customer" ? "customer" : "shop"}
                  {o.orderNumbers?.length ? ` · S&S #${o.orderNumbers.join(", #")}` : ""} · {fmt(o.submittedAt)}
                </div>
                {o.combinedWith?.length > 1 && <div style={{ color: "var(--blue)" }}>One S&amp;S order with {o.combinedWith.filter((c) => c !== code).join(", ")}</div>}
                {o.repeatOf?.length > 0 && <div className="ax-warn">Repeat of {o.repeatOf.join(", ")}</div>}
                {Array.isArray(o.extraLines) && o.extraLines.length > 0 && (
                  <div>
                    Added: {o.extraLines.map((l) => `${l.style || ""} ${l.color || ""} ${l.size || ""} ×${l.qty} (${l.source === "repeat" ? `from ${l.fromCode}` : "by hand"})`.trim()).join("; ")}
                  </div>
                )}
                {o.notes && <div>Notes: {o.notes}</div>}
              </div>
            ))}
          </Card>

          <Card pad className="ax-sec">
            <h2 className="ax-cap" style={{ margin: 0 }}>Status history</h2>
            {history.length === 0 ? <div className="ax-sub ax-small">Current: {apparelStatus(order.status).label}. No changes recorded here yet.</div> : history.map((h, i) => (
              <div key={i} className={s.listRow} style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
                <span><ApparelStatusPill value={h.status} size="sm" /> <span className="ax-sub">{h.by}</span></span>
                <span className={h.emailed ? "ax-ok" : h.notify ? "ax-bad" : "ax-ter"} style={{ whiteSpace: "nowrap" }} title={h.emailError || ""}>
                  {h.emailed ? "emailed" : h.notify ? "email failed" : "not emailed"} · {fmt(h.at)}
                </span>
              </div>
            ))}
          </Card>

          {order.isSplitOrder && Array.isArray(order.splitParts) && (
            <Card pad className="ax-sec">
              <h2 className="ax-cap" style={{ margin: 0 }}>Same checkout</h2>
              {order.splitParts.map((p) => (
                <div key={p.id} className="ax-small">{p.label}: <span className="ax-code">{p.id}</span>{p.id === order.id ? " (this order)" : ""}</div>
              ))}
            </Card>
          )}
        </aside>
      </div>

      {nextStep(false)}

      {dialog === "status" && (
        <ApparelStatusDialog order={order} onClose={closeDialog} onSaved={() => setReloadKey((k) => k + 1)} />
      )}
      {dialog === "email" && <EmailCustomerDialog order={order} code={code} onClose={closeDialog} />}
      {dialog === "blanks" && (
        <BlanksOrderedDialog order={order} code={code} onClose={closeDialog}
          onSaved={(d) => { if (d.local) setBlanksMsg("Saved on this computer only (the live order was not changed)."); setReloadKey((k) => k + 1); }} />
      )}
      {dialog === "ss" && (
        <SsBlankOrderModal order={order} onClose={closeDialog} onSent={() => setReloadKey((k) => k + 1)} />
      )}
    </div>
  );
}

/** The order with what this computer keeps locally for its eShipper label (status, tracking, status history). */
function withEshipOverlay(order, overlay) {
  if (!order || !overlay) return order;
  const { statusHistoryAdded, ...patch } = overlay;
  const history = Array.isArray(order.statusHistory) ? order.statusHistory : [];
  const added = (Array.isArray(statusHistoryAdded) ? statusHistoryAdded : []).filter((h) => !history.some((x) => x?.at === h.at && x?.status === h.status));
  return { ...order, ...patch, ...(added.length ? { statusHistory: [...history, ...added] } : {}) };
}
