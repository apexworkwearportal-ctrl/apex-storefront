"use client";

// Change an apparel order's status:
//   pick the status → Save → (Shipped, not pickup: shipment details) → "Notify the customer?" →
//   email preview → Send. Each step can stop there; the status is saved first either way.
// This is the status the customer sees; the internal Production progress on the page is separate.
import { useCallback, useState } from "react";
import { Check, RefreshCw } from "lucide-react";
import { APPAREL_STATUSES, apparelStatus, deliveryOf } from "@/lib/apparel-orders";
import ApparelStatusPill from "@/components/admin/ApparelStatusPill";
import { NotifyCustomerDialog, ShipmentDetailsDialog, postAdmin, useStableHandler } from "@/components/admin/EmailFlow";
import { Button, Note, Sheet, Steps, cx } from "@/components/admin/ui";

// One line under each status in the picker (wording only).
const HINT = {
  pending_apparel_fulfillment: "Order placed and paid",
  in_production: "Being printed or embroidered",
  ready_to_pickup: "Waiting at the store",
  shipped: "Asks for carrier and tracking next",
  delivered: "Parcel arrived (eShipper tracking sets this too)",
  completed: "Delivered or picked up",
  cancelled: "Ends the order",
};

export default function ApparelStatusDialog({ order, onClose, onSaved }) {
  const current = apparelStatus(order.status).id;
  const [status, setStatus] = useState(APPAREL_STATUSES.some((s) => s.id === current) ? current : APPAREL_STATUSES[0].id);
  const [stage, setStage] = useState("pick"); // pick | shipment | notify
  const [shipment, setShipment] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [local, setLocal] = useState(false);
  const base = `/api/admin/apparel-orders/${encodeURIComponent(order.id)}`;
  const pickup = deliveryOf(order).pickup;
  const close = useStableHandler(onClose);
  // The steps shown at the top: "Shipment" only when Shipped asks for the tracking.
  const withShipment = status === "shipped" && !pickup;
  const stepLabels = withShipment ? ["Pick status", "Shipment", "Notify customer"] : ["Pick status", "Notify customer"];

  const save = async () => {
    setBusy(true); setError("");
    try {
      const data = await postAdmin(`${base}/status`, { status, notify: false });
      setLocal(Boolean(data.local));
      onSaved?.({ status, notified: false });
      setStage(status === "shipped" && !pickup ? "shipment" : "notify");
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  };

  const emailBody = useCallback((extra) => ({
    status,
    ...(shipment ? { carrier: shipment.carrier, trackingNumber: shipment.number, trackingUrl: shipment.url } : {}),
    ...extra,
  }), [status, shipment]);
  const loadPreview = useCallback(async () => (await postAdmin(`${base}/notify`, emailBody({ preview: true }))).email, [base, emailBody]);
  const send = useCallback(() => postAdmin(`${base}/notify`, emailBody({})), [base, emailBody]);

  if (stage === "shipment") {
    return (
      <ShipmentDetailsDialog
        order={order}
        steps={{ labels: stepLabels, current: 1 }}
        onClose={onClose}
        onSaved={(value) => { setShipment(value); if (value) onSaved?.({ status, notified: false }); setStage("notify"); }}
      />
    );
  }
  if (stage === "notify") {
    const label = apparelStatus(status).label;
    return (
      <NotifyCustomerDialog
        steps={{ labels: stepLabels, current: stepLabels.length - 1 }}
        question={<>Status updated to <ApparelStatusPill value={status} size="sm" />{shipment ? " with tracking details" : ""}.{local ? " (Local preview: the live order was not changed.)" : ""}<br />Do you want to email the customer that the order is <strong>{label.toLowerCase()}</strong>?</>}
        loadPreview={loadPreview}
        send={send}
        onClose={onClose}
        onSent={() => onSaved?.({ status, notified: true })}
      />
    );
  }

  return (
    <Sheet open onClose={close} busy={busy} icon={RefreshCw} title="Change status"
      subtitle="This is the status the customer sees in emails and their portal. Production progress on the order page is internal and doesn't change here."
      footer={<>
        <Button variant="ghost" onClick={onClose} disabled={busy}>Cancel</Button>
        <Button variant="primary" icon={Check} loading={busy} onClick={save} disabled={busy}>Save status</Button>
      </>}>
      <Steps steps={stepLabels} current={0} />
      <div className="ax-col" role="radiogroup" aria-label="Order status">
        {APPAREL_STATUSES.map((s) => (
          <label key={s.id} className={cx("ax-choice", status === s.id && "on")}>
            <input type="radio" name={`apparel-status-${order.id}`} checked={status === s.id} onChange={() => setStatus(s.id)} />
            <span style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", lineHeight: "18px" }}>
              <b style={{ fontSize: 13.5 }}>{s.label}</b>
              <span className="ax-ter ax-small">{HINT[s.id] || ""}</span>
            </span>
            <ApparelStatusPill value={s.id} size="sm" />
          </label>
        ))}
      </div>
      <div className="ax-ter ax-small">
        After saving you&apos;ll be asked whether to email the customer, and see the email before it goes.
        {status === "shipped" && !pickup ? " Shipped asks for the tracking details first." : ""}
      </div>
      {error && <Note tone="bad">{error}</Note>}
    </Sheet>
  );
}
