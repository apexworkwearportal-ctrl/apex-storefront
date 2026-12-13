"use client";

// Change an apparel order's status:
//   pick the status → Save → (Shipped, not pickup: shipment details) → "Notify the customer?" →
//   email preview → Send. Each step can stop there; the status is saved first either way.
import { useCallback, useState } from "react";
import { Loader2, X, Check, AlertTriangle } from "lucide-react";
import { APPAREL_STATUSES, apparelStatus, deliveryOf } from "@/lib/apparel-orders";
import ApparelStatusPill from "@/components/admin/ApparelStatusPill";
import { NotifyCustomerDialog, ShipmentDetailsDialog, postAdmin } from "@/components/admin/EmailFlow";

const overlay = { position: "fixed", inset: 0, background: "rgba(15,23,42,0.55)", zIndex: 1000, display: "flex", alignItems: "flex-start", justifyContent: "center", padding: "6vh 1rem", overflowY: "auto" };
const box = { background: "#FFFFFF", borderRadius: 14, width: "100%", maxWidth: 560, boxShadow: "0 20px 50px rgba(0,0,0,0.25)" };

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
        onClose={onClose}
        onSaved={(value) => { setShipment(value); if (value) onSaved?.({ status, notified: false }); setStage("notify"); }}
      />
    );
  }
  if (stage === "notify") {
    const label = apparelStatus(status).label;
    return (
      <NotifyCustomerDialog
        question={<>Status updated to <ApparelStatusPill value={status} size="sm" />{shipment ? " with tracking details" : ""}.{local ? " (Local preview: the live order was not changed.)" : ""}<br />Do you want to email the customer that the order is <strong>{label.toLowerCase()}</strong>?</>}
        loadPreview={loadPreview}
        send={send}
        onClose={onClose}
        onSent={() => onSaved?.({ status, notified: true })}
      />
    );
  }

  return (
    <div style={overlay} role="dialog" aria-modal="true" aria-label="Change order status">
      <div style={box}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "1rem 1.25rem", borderBottom: "1px solid #E2E8F0" }}>
          <strong style={{ fontSize: "1.05rem" }}>Change status</strong>
          <button type="button" onClick={onClose} aria-label="Close" style={{ border: "none", background: "none", cursor: "pointer", color: "#64748B" }}><X size={18} /></button>
        </div>
        <div style={{ padding: "1.1rem 1.25rem", display: "flex", flexDirection: "column", gap: "1rem" }}>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "0.4rem" }}>
            {APPAREL_STATUSES.map((s) => (
              <button key={s.id} type="button" onClick={() => setStatus(s.id)} aria-pressed={status === s.id}
                style={{ border: status === s.id ? "2px solid #2563EB" : "2px solid transparent", borderRadius: 999, background: "none", padding: 1, cursor: "pointer" }}>
                <ApparelStatusPill value={s.id} />
              </button>
            ))}
          </div>
          <div style={{ fontSize: "0.8rem", color: "#64748B" }}>
            After saving you&apos;ll be asked whether to email the customer, and see the email before it goes.
            {status === "shipped" && !pickup ? " Shipped asks for the tracking details first." : ""}
          </div>
          {error && (
            <div style={{ padding: "0.6rem 0.75rem", background: "#FEF2F2", border: "1px solid #FCA5A5", borderRadius: 8, color: "#B91C1C", fontSize: "0.84rem", display: "flex", gap: "0.5rem" }}>
              <AlertTriangle size={16} style={{ flexShrink: 0 }} /> {error}
            </div>
          )}
        </div>
        <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.5rem", padding: "0.9rem 1.25rem", borderTop: "1px solid #E2E8F0" }}>
          <button type="button" className="btn btn-outline" onClick={onClose} disabled={busy}>Cancel</button>
          <button type="button" className="btn btn-primary" onClick={save} disabled={busy} style={{ display: "inline-flex", alignItems: "center", gap: "0.35rem" }}>
            {busy ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />} Save status
          </button>
        </div>
      </div>
    </div>
  );
}
