"use client";

// Apparel order controls that used to live in the print Order Manager: change the AWM- code,
// tracking (with "notify customer"), and a free-form email to the customer.
import { useState } from "react";
import { Check, Mail, Pencil, Truck } from "lucide-react";
import { adminFetch } from "@/lib/admin-fetch";
import { NotifyCustomerDialog, ShipmentFields, shipmentFromOrder, useDiscardGuard } from "@/components/admin/EmailFlow";
import { Button, Card, Input, Label, Note, Sheet, Textarea } from "@/components/admin/ui";

async function postJson(url, body) {
  const res = await adminFetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.success === false) throw new Error(data.error || "Something went wrong.");
  return data;
}

/** The AWM- code with an edit button (to match a mockup already sent from the Apex Suite). */
export function OrderCodeEditor({ order, code, onSaved }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(code || "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const liveSs = (order.ssOrders || (order.ssOrder ? [order.ssOrder] : [])).some((o) => o && !o.testOrder && (o.orderNumbers || []).length);

  const save = async () => {
    setBusy(true); setError("");
    try {
      const data = await postJson(`/api/admin/apparel-orders/${encodeURIComponent(order.id)}/code`, { code: value });
      setEditing(false);
      onSaved?.(data.code);
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  };

  if (!editing) {
    return (
      <span style={{ display: "inline-flex", alignItems: "center", gap: 6, minWidth: 0 }}>
        <h1 className="ax-lt1 ax-code" style={{ fontSize: 32, lineHeight: "38px", overflowWrap: "anywhere" }}>{code}</h1>
        <Button variant="plain" icon={Pencil} onClick={() => { setValue(code || ""); setEditing(true); }} title="Change order number" aria-label="Change order number" style={{ color: "var(--l2)" }} />
      </span>
    );
  }
  return (
    <div className="ax-col" style={{ gap: 6, maxWidth: 520 }}>
      <div className="ax-row">
        <Input autoFocus value={value} onChange={(e) => setValue(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") save(); if (e.key === "Escape") setEditing(false); }}
          aria-label="New order number" className="ax-code" style={{ width: 260, maxWidth: "100%", fontSize: 18, fontWeight: 700 }} />
        <Button variant="primary" icon={Check} loading={busy} onClick={save} disabled={busy}>Save</Button>
        <Button variant="ghost" onClick={() => setEditing(false)} disabled={busy}>Cancel</Button>
      </div>
      <div className="ax-ter ax-small">
        Use the number from the Apex Suite mockup, e.g. AWM-9M0O5Ly. Every part of this checkout changes with it.
        {liveSs && <b className="ax-warn"> Blanks already ordered from S&amp;S keep their old PO number.</b>}
      </div>
      {error && <div role="alert" className="ax-bad ax-small" style={{ fontWeight: 600 }}>{error}</div>}
    </div>
  );
}

/** Shipment details. Save → "Notify the customer?" → preview → Send; "Save & notify" goes straight to the preview. Saving tracking marks the order shipped. */
export function TrackingCard({ order, onSaved }) {
  const [value, setValue] = useState(() => shipmentFromOrder(order));
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [notify, setNotify] = useState(null); // null | "ask" | "preview"
  const base = `/api/admin/apparel-orders/${encodeURIComponent(order.id)}`;

  const save = async (then) => {
    setBusy(true); setMsg("");
    try {
      const data = await postJson("/api/admin/orders/update-tracking", { orderId: order.id, carrier: value.carrier, trackingNumber: value.number, trackingUrl: value.url, notifyCustomer: false });
      setMsg(data.local ? "Saved (local preview: the live order was not changed)." : "Saved.");
      setNotify(then);
    } catch (e) { setMsg(e.message); }
    finally { setBusy(false); }
  };
  const body = (extra) => ({ status: "shipped", carrier: value.carrier, trackingNumber: value.number, trackingUrl: value.url, ...extra });
  const close = () => { setNotify(null); onSaved?.(); };

  return (
    <Card pad className="ax-sec">
      <div className="ax-row"><Truck size={14} aria-hidden="true" /><h2 className="ax-cap" style={{ margin: 0 }}>Shipping tracking &amp; link</h2></div>
      <ShipmentFields value={value} onChange={setValue} />
      <div className="ax-row" style={{ justifyContent: "flex-end" }}>
        <Button variant="ghost" disabled={busy} onClick={() => save("ask")}>Save details</Button>
        <Button variant="primary" icon={Mail} loading={busy} disabled={busy || (!value.number && !value.url)} onClick={() => save("preview")}>Save &amp; notify customer…</Button>
      </div>
      <div className="ax-ter ax-small">Saving a tracking number marks the order Shipped. You see the email before anything is sent.</div>
      {msg && <div role="status" className={/saved/i.test(msg) ? "ax-ok ax-small" : "ax-bad ax-small"} style={{ fontWeight: 600 }}>{msg}</div>}
      {notify && (
        <NotifyCustomerDialog
          startAt={notify}
          question="Tracking details saved. Do you want to email the customer their tracking information?"
          loadPreview={async () => (await postJson(`${base}/notify`, body({ preview: true }))).email}
          send={() => postJson(`${base}/notify`, body({}))}
          onClose={close}
        />
      )}
    </Card>
  );
}

/** Free-form email to the customer about this order: write → preview → Send. */
export function EmailCustomerDialog({ order, code, onClose }) {
  const [subject, setSubject] = useState(`About your Apex Workwear order ${code || ""}`.trim());
  const [message, setMessage] = useState("");
  const [msg, setMsg] = useState("");
  const [previewing, setPreviewing] = useState(false);
  // Backdrop / Escape / X ask before throwing away a written message; Cancel still closes.
  const guard = useDiscardGuard(Boolean(message.trim()), onClose);
  const body = (extra) => ({ orderId: order.id, type: "custom", subject, message, ...extra });
  if (previewing) {
    return (
      <NotifyCustomerDialog
        startAt="preview"
        loadPreview={async () => (await postJson("/api/admin/orders/send-email", body({ preview: true }))).email}
        send={() => postJson("/api/admin/orders/send-email", body({}))}
        onClose={onClose}
      />
    );
  }
  return (
    <Sheet open onClose={guard.requestClose} icon={Mail} title="Email customer" subtitle="Sent with the Apex header and footer. You see the exact email before it is sent."
      footer={guard.footer || <>
        <Button variant="ghost" onClick={onClose}>Cancel</Button>
        <Button variant="primary" icon={Mail} onClick={() => (message.trim() ? setPreviewing(true) : setMsg("Write a message first."))}>Preview email…</Button>
      </>}>
      <Label label="Subject"><Input value={subject} onChange={(e) => setSubject(e.target.value)} /></Label>
      <Label label="Message"><Textarea value={message} onChange={(e) => setMessage(e.target.value)} style={{ minHeight: 150 }} /></Label>
      {msg && <Note tone="bad">{msg}</Note>}
    </Sheet>
  );
}

