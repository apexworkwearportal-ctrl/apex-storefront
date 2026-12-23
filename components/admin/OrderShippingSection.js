"use client";

// One "Shipping" section per order (Print Orders panel and the apparel order page). It shows the
// way this order ships, worked out on the server (lib/eshipper-shipments.js shippingTypeFor):
//   - eShipper: the eShipper card (live prices, label, pickup, delivery tracking);
//   - Huuneh (local courier): booked by hand for now (its API isn't connected), so the tracking is
//     typed in here with the carrier set to Huuneh;
//   - Manual tracking & link: orders the print supplier ships (its tracking fills in when it ships),
//     or anything the owner sent another way (dropped off, another courier, an eShipper order made
//     by hand on eShipper's site).
// "Change shipping type" at the bottom always lets the owner pick another way. Saving a tracking
// number (any way) moves the order to Shipped, and the page asks whether to email the customer.
import { useCallback, useState } from "react";
import { Check, Link2, Mail, RotateCcw } from "lucide-react";
import EshipperShipmentCard from "@/components/admin/EshipperShipmentCard";
import { postAdmin, ShipmentFields, shipmentFromOrder } from "@/components/admin/EmailFlow";
import { adminFetch } from "@/lib/admin-fetch";
import { Button, Card, Input, Note, Pill, Select } from "@/components/admin/ui";
// The same list the server uses (lib/eshipper-shipments.js is server only), for when it cannot be reached.
const SHIPPING_TYPES = ["eshipper", "huuneh", "manual"];
const SHIPPING_TYPE_LABELS = { eshipper: "eShipper", huuneh: "Huuneh (local courier)", manual: "Manual tracking & link" };
const HUUNEH_API = false;

const PILL = {
  eshipper: { tone: "received", text: "eShipper" },
  huuneh: { tone: "ready", text: "Huuneh · local courier" },
  manual: { tone: "done", text: "Manual tracking & link" },
};
const linkBtn = { alignSelf: "flex-start", minHeight: 24, paddingLeft: 0 };

const isPickup = (o) => Boolean(o?.isPickup || o?.fulfillmentMethod === "pickup");

/** Why the order ships this way, in a line. */
function reasonText(shipping) {
  if (!shipping) return "";
  if (shipping.reason === "override") return `You chose this (automatic would be ${shipping.labels?.[shipping.automatic] || shipping.automatic}).`;
  return {
    supplier: "SinaLite ships this order from its warehouse: its tracking fills in when it ships, or type it here.",
    unavailable: "The eShipper details couldn't load, so the tracking can be typed in here. Reload the page to try eShipper again.",
    eshipper_paid: "The customer paid an eShipper rate at checkout.",
    local: "Inside the local courier's area, so Huuneh delivers it.",
    outside_local: "Outside the local courier's area, so it ships with eShipper.",
  }[shipping.reason] || "";
}

/** Carrier / number / link typed in by hand: saving moves the order to Shipped. */
function ManualTracking({ order, carrierPreset = "", onSaved }) {
  const [value, setValue] = useState(() => {
    const v = shipmentFromOrder(order);
    return carrierPreset && !(order?.trackingNumber || order?.shippingTrackingNumber) ? { ...v, carrier: carrierPreset } : v;
  });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState({ ok: true, text: "" });
  const save = async (then) => {
    setBusy(true); setMsg({ ok: true, text: "" });
    try {
      const data = await postAdmin("/api/admin/orders/update-tracking", { orderId: order.id, carrier: value.carrier, trackingNumber: value.number, trackingUrl: value.url, notifyCustomer: false });
      const shipped = (data.statusChanged || []).length > 0;
      setMsg({ ok: true, text: `Saved${shipped ? ": the order is now Shipped" : ""}${data.local ? " (on this computer only: the live order is not changed)" : ""}.` });
      onSaved?.(value, data, then);
    } catch (e) { setMsg({ ok: false, text: e.message }); }
    finally { setBusy(false); }
  };
  const has = Boolean(value.number.trim() || value.url.trim());
  return (
    <div className="ax-col" style={{ gap: 10 }}>
      <ShipmentFields value={value} onChange={setValue} />
      <div className="ax-row" style={{ justifyContent: "flex-end" }}>
        <Button variant="ghost" disabled={busy} onClick={() => save("ask")}>Save details</Button>
        <Button variant="primary" icon={Mail} loading={busy} disabled={busy || !has} onClick={() => save("preview")}>Save &amp; notify customer…</Button>
      </div>
      <div className="ax-ter ax-small">Saving a tracking number or link marks the order Shipped. You see the email before anything is sent.</div>
      {msg.text && <div role="status" className={msg.ok ? "ax-ok ax-small" : "ax-bad ax-small"} style={{ fontWeight: 600 }}>{msg.text}</div>}
    </div>
  );
}

/** An eShipper order made by hand on eShipper's site, attached to this order by its number. */
function LinkHandMade({ orderId, onLinked }) {
  const [open, setOpen] = useState(false);
  const [num, setNum] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  // eShipper's record has no order reference: the owner confirms it is this order's shipment.
  const [confirm, setConfirm] = useState(false);
  if (!open) return <Button variant="plain" size="sm" icon={Link2} onClick={() => setOpen(true)} style={linkBtn}>Booked it on eShipper&apos;s site? Link that eShipper order</Button>;
  const go = async (confirmNoReference = false) => {
    setBusy(true); setErr("");
    try {
      const res = await adminFetch("/api/admin/orders/eshipper-shipment", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ orderId, action: "link", eshipperOrderId: num.trim(), confirmNoReference }) });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) { setConfirm(Boolean(d.canConfirm)); throw new Error(d.error || "Could not link that eShipper order."); }
      setOpen(false); setNum(""); setConfirm(false);
      onLinked?.(d);
    } catch (e) { setErr(e.message); }
    finally { setBusy(false); }
  };
  return (
    <div className="ax-col" style={{ padding: 12, borderRadius: 12, background: "var(--surf2)" }}>
      <div className="ax-sub ax-small">The eShipper order number (digits). Its label, tracking and cost are read from eShipper (nothing is booked), and the order moves to Shipped. Tip: put this order&apos;s code as the reference when booking on eShipper, so it can be checked.</div>
      <div className="ax-row" style={{ flexWrap: "nowrap" }}>
        <Input value={num} onChange={(e) => { setNum(e.target.value.replace(/\D/g, "")); setConfirm(false); }} inputMode="numeric" placeholder="e.g. 5000012380459" aria-label="eShipper order number" style={{ flex: 1, minWidth: 0 }} />
        <Button variant="primary" icon={Link2} loading={busy} disabled={busy || !num} onClick={() => go(false)}>Link</Button>
        <Button variant="ghost" disabled={busy} onClick={() => { setOpen(false); setErr(""); }}>Cancel</Button>
      </div>
      {err && <div role="alert" className="ax-bad ax-small" style={{ fontWeight: 600 }}>{err}</div>}
      {confirm && <Button variant="ghost" icon={Check} disabled={busy} onClick={() => go(true)} style={{ alignSelf: "flex-start" }}>Yes, it&apos;s this order&apos;s shipment: link it</Button>}
    </div>
  );
}

/**
 * order: the order shown. onShipped(d): an eShipper label made or linked (the order is Shipped).
 * onChanged(d): delivered / cancelled. onOverlay(o): on this computer, the locally kept status.
 * onTrackingSaved(value, data, then): tracking typed in and saved; then is "ask" or "preview" (the email).
 */
export default function OrderShippingSection({ order, onShipped, onChanged, onOverlay, onTrackingSaved }) {
  const [info, setInfo] = useState(null);
  const [cardKey, setCardKey] = useState(0);
  const [picking, setPicking] = useState(false);
  const [choice, setChoice] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  // A failed load keeps what is already shown (e.g. right after a label is booked or the type
  // changed); only when nothing has loaded does the section fall back to manual tracking.
  const onInfo = useCallback((d) => setInfo((prev) => (d?.loadError && prev?.shipping ? { ...prev, loadError: d.loadError } : d)), []);
  // The form fills in again when saved tracking arrives (on this computer it loads after the page).
  const savedTracking = order?.trackingNumber || order?.shippingTrackingNumber || order?.trackingUrl || "";
  // The eShipper details couldn't load: manual tracking and "Change shipping type" still work.
  const fallback = { type: "manual", reason: "unavailable", auto: true, override: "", automatic: "manual", types: SHIPPING_TYPES, labels: SHIPPING_TYPE_LABELS, huunehApi: HUUNEH_API, hasLabel: false };
  if (!order?.id || isPickup(order)) return null;

  const shipping = info?.shipping || (info?.loadError ? fallback : null);
  const type = shipping?.type || "";
  const pill = PILL[type];
  const active = [...(info?.shipments || [])].reverse().find((s) => s.status !== "cancelled") || null;

  const saveType = async () => {
    setBusy(true); setMsg("");
    try {
      const d = await postAdmin("/api/admin/orders/eshipper-shipment", { orderId: order.id, action: "set-type", type: choice === "auto" ? "" : choice });
      setPicking(false);
      setInfo((prev) => (prev ? { ...prev, shipping: d.shipping } : prev));
      setCardKey((k) => k + 1);
      setMsg(`Shipping type saved${d.local ? " (on this computer only)" : ""}.`);
    } catch (e) { setMsg(e.message); }
    finally { setBusy(false); }
  };

  return (
    <Card pad className="ax-sec" aria-label="Shipping" style={{ borderRadius: 18 }}>
      <div className="ax-spread">
        <h2 className="ax-cap" style={{ margin: 0 }}>Shipping</h2>
        {pill && <Pill tone={pill.tone} dot={false}>{pill.text}</Pill>}
      </div>
      {shipping && <div className="ax-sub ax-small">{reasonText(shipping)}</div>}
      {!info && <div className="ax-sub ax-small" role="status">Loading shipping…</div>}

      {/* Always mounted: it loads the order's shipping (and shows a label made before, so it can be cancelled). */}
      <EshipperShipmentCard key={`${order.id}-${cardKey}`} orderId={order.id} compact embedded
        onInfo={onInfo} onShipped={onShipped} onChanged={onChanged} onOverlay={onOverlay} />
      {type === "eshipper" && !active && info && (
        <LinkHandMade orderId={order.id} onLinked={(d) => { setCardKey((k) => k + 1); onShipped?.(d); }} />
      )}
      {type !== "eshipper" && active && (
        <Note tone="warn">An eShipper label is still active on this order (above). Cancel it there if it isn&apos;t being used.</Note>
      )}

      {type === "huuneh" && (
        <>
          {!shipping?.huunehApi && <div className="ax-sub ax-small">Book the delivery with Huuneh, then type its tracking number (and link, if Huuneh gives one) here.</div>}
          <ManualTracking key={`h-${order.id}-${cardKey}-${savedTracking}`} order={order} carrierPreset="Huuneh" onSaved={onTrackingSaved} />
        </>
      )}
      {type === "manual" && <ManualTracking key={`m-${order.id}-${cardKey}-${savedTracking}`} order={order} onSaved={onTrackingSaved} />}

      {shipping && (
        <div className="ax-col" style={{ borderTop: "1px solid var(--sep)", paddingTop: 10, gap: 6 }}>
          {!picking ? (
            <Button variant="plain" size="sm" onClick={() => { setPicking(true); setChoice(shipping.override || "auto"); setMsg(""); }} style={linkBtn}>
              Change shipping type
            </Button>
          ) : (
            <div className="ax-row">
              <label className="ax-small" style={{ fontWeight: 600 }} htmlFor={`ship-type-${order.id}`}>Ship with</label>
              <Select id={`ship-type-${order.id}`} value={choice} onChange={(e) => setChoice(e.target.value)} style={{ width: "auto", minWidth: 200, flex: "1 1 200px" }}>
                <option value="auto">Automatic ({shipping.labels?.[shipping.automatic] || shipping.automatic})</option>
                {(shipping.types || []).map((t) => <option key={t} value={t}>{shipping.labels?.[t] || t}</option>)}
              </Select>
              <Button variant="primary" size="sm" icon={Check} loading={busy} disabled={busy} onClick={saveType}>Save</Button>
              <Button variant="ghost" size="sm" icon={RotateCcw} disabled={busy} onClick={() => setPicking(false)}>Cancel</Button>
            </div>
          )}
          {msg && <div role="status" className={/saved/i.test(msg) ? "ax-ok ax-small" : "ax-bad ax-small"} style={{ fontWeight: 600 }}>{msg}</div>}
        </div>
      )}
    </Card>
  );
}
