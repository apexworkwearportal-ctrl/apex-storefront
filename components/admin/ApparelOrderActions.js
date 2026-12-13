"use client";

// Apparel order controls that used to live in the print Order Manager: change the AWM- code,
// tracking (with "notify customer"), and a free-form email to the customer.
import { useState } from "react";
import { Check, Edit2, ExternalLink, Loader2, Mail, Truck, X } from "lucide-react";
import { adminFetch } from "@/lib/admin-fetch";
import { NotifyCustomerDialog, ShipmentFields, shipmentFromOrder } from "@/components/admin/EmailFlow";

const card = { background: "#FFFFFF", border: "1px solid #E2E8F0", borderRadius: 12, padding: "1rem 1.1rem" };
const h3 = { fontSize: "0.74rem", fontWeight: 800, color: "#64748B", textTransform: "uppercase", letterSpacing: "0.06em", margin: "0 0 0.6rem" };
const small = { fontSize: "0.72rem", fontWeight: 700, color: "#64748B" };
const input = { width: "100%", padding: "0.45rem 0.55rem", fontSize: "0.85rem", borderRadius: 6, border: "1px solid #CBD5E1" };
const overlay = { position: "fixed", inset: 0, background: "rgba(15,23,42,0.55)", zIndex: 1000, display: "flex", alignItems: "flex-start", justifyContent: "center", padding: "8vh 1rem", overflowY: "auto" };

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
      <span style={{ display: "inline-flex", alignItems: "center", gap: "0.45rem" }}>
        <h1 style={{ margin: 0, fontSize: "1.7rem", fontWeight: 900, fontFamily: "monospace", color: "#0F172A" }}>{code}</h1>
        <button type="button" onClick={() => { setValue(code || ""); setEditing(true); }} title="Change order number" aria-label="Change order number"
          style={{ border: "1px solid #CBD5E1", background: "#fff", borderRadius: 6, padding: "0.3rem", cursor: "pointer", display: "inline-flex", color: "#475569" }}>
          <Edit2 size={14} />
        </button>
      </span>
    );
  }
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "0.35rem" }}>
      <div style={{ display: "flex", alignItems: "center", gap: "0.4rem", flexWrap: "wrap" }}>
        <input autoFocus value={value} onChange={(e) => setValue(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") save(); if (e.key === "Escape") setEditing(false); }}
          aria-label="New order number" style={{ ...input, width: 260, fontFamily: "monospace", fontSize: "1.2rem", fontWeight: 800 }} />
        <button type="button" className="btn btn-primary" onClick={save} disabled={busy} style={{ display: "inline-flex", gap: "0.3rem", alignItems: "center", padding: "0.45rem 0.8rem", fontSize: "0.82rem" }}>
          {busy ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />} Save
        </button>
        <button type="button" className="btn btn-outline" onClick={() => setEditing(false)} disabled={busy} style={{ padding: "0.45rem 0.7rem", fontSize: "0.82rem" }}>Cancel</button>
      </div>
      <div style={{ fontSize: "0.76rem", color: "#64748B" }}>
        Use the number from the Apex Suite mockup, e.g. AWM-9M0O5Ly. Every part of this checkout changes with it.
        {liveSs && <span style={{ color: "#B45309", fontWeight: 700 }}> Blanks already ordered from S&amp;S keep their old PO number.</span>}
      </div>
      {error && <div role="alert" style={{ fontSize: "0.8rem", color: "#B91C1C", fontWeight: 700 }}>{error}</div>}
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
    <section style={card}>
      <div style={{ ...h3, display: "flex", alignItems: "center", gap: "0.35rem" }}><Truck size={14} /> Shipping tracking &amp; link</div>
      <ShipmentFields value={value} onChange={setValue} />
      <div style={{ display: "flex", gap: "0.4rem", justifyContent: "flex-end", marginTop: "0.7rem", flexWrap: "wrap" }}>
        <button type="button" className="btn btn-outline" disabled={busy} onClick={() => save("ask")} style={{ fontSize: "0.8rem", padding: "0.35rem 0.8rem" }}>Save details</button>
        <button type="button" className="btn btn-primary" disabled={busy || (!value.number && !value.url)} onClick={() => save("preview")} style={{ fontSize: "0.8rem", padding: "0.35rem 0.8rem", display: "inline-flex", gap: "0.3rem", alignItems: "center" }}>
          {busy ? <Loader2 size={12} className="animate-spin" /> : <Mail size={12} />} Save &amp; notify customer
        </button>
      </div>
      <div style={{ fontSize: "0.72rem", color: "#64748B", marginTop: "0.4rem" }}>Saving a tracking number marks the order Shipped. You see the email before anything is sent.</div>
      {msg && <div role="status" style={{ fontSize: "0.8rem", marginTop: "0.35rem", fontWeight: 700, color: /saved/i.test(msg) ? "#15803D" : "#B91C1C" }}>{msg}</div>}
      {notify && (
        <NotifyCustomerDialog
          startAt={notify}
          question="Tracking details saved. Do you want to email the customer their tracking information?"
          loadPreview={async () => (await postJson(`${base}/notify`, body({ preview: true }))).email}
          send={() => postJson(`${base}/notify`, body({}))}
          onClose={close}
        />
      )}
    </section>
  );
}

/** Free-form email to the customer about this order: write → preview → Send. */
export function EmailCustomerDialog({ order, code, onClose }) {
  const [subject, setSubject] = useState(`About your Apex Workwear order ${code || ""}`.trim());
  const [message, setMessage] = useState("");
  const [msg, setMsg] = useState("");
  const [previewing, setPreviewing] = useState(false);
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
    <div style={overlay} role="dialog" aria-modal="true" aria-label="Email the customer">
      <div style={{ background: "#fff", borderRadius: 14, width: "100%", maxWidth: 540, padding: "1.1rem 1.2rem", display: "flex", flexDirection: "column", gap: "0.7rem" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <strong style={{ fontSize: "1.05rem", display: "flex", gap: "0.4rem", alignItems: "center" }}><Mail size={17} /> Email the customer</strong>
          <button type="button" onClick={onClose} aria-label="Close" style={{ border: "none", background: "none", cursor: "pointer" }}><X size={18} /></button>
        </div>
        <label><span style={small}>Subject</span><input style={input} value={subject} onChange={(e) => setSubject(e.target.value)} /></label>
        <label><span style={small}>Message</span><textarea style={{ ...input, minHeight: 150, resize: "vertical" }} value={message} onChange={(e) => setMessage(e.target.value)} /></label>
        <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.5rem", alignItems: "center" }}>
          {msg && <span role="status" style={{ fontSize: "0.82rem", fontWeight: 700, color: "#B91C1C" }}>{msg}</span>}
          <button type="button" className="btn btn-outline" onClick={onClose} style={{ fontSize: "0.82rem" }}>Cancel</button>
          <button type="button" className="btn btn-primary" onClick={() => (message.trim() ? setPreviewing(true) : setMsg("Write a message first."))} style={{ fontSize: "0.82rem", display: "inline-flex", gap: "0.3rem", alignItems: "center" }}>
            <Mail size={14} /> Preview email
          </button>
        </div>
      </div>
    </div>
  );
}
