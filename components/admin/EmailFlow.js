"use client";

// One flow for every customer email sent from admin:
//   1. something changes (status, tracking…)  2. "Notify the customer?"  3. preview of the exact
//   email (built by the server code that sends it)  4. Send.
// ShipmentDetailsDialog asks for carrier / tracking number / link when an order is marked shipped.
import { useEffect, useRef, useState } from "react";
import { AlertTriangle, ArrowLeft, Check, ExternalLink, Loader2, Mail, Send, Truck, X } from "lucide-react";
import { adminFetch } from "@/lib/admin-fetch";
import { CARRIERS, trackingLinkFor } from "@/lib/email-layout";

const overlay = { position: "fixed", inset: 0, background: "rgba(15,23,42,0.55)", zIndex: 100000, display: "flex", alignItems: "flex-start", justifyContent: "center", padding: "4vh 1rem", overflowY: "auto" };
const box = (w) => ({ background: "#FFFFFF", borderRadius: 14, width: "100%", maxWidth: w, boxShadow: "0 20px 50px rgba(0,0,0,0.25)" });
const head = { display: "flex", justifyContent: "space-between", alignItems: "center", padding: "0.95rem 1.25rem", borderBottom: "1px solid #E2E8F0" };
const foot = { display: "flex", justifyContent: "flex-end", gap: "0.5rem", padding: "0.85rem 1.25rem", borderTop: "1px solid #E2E8F0", flexWrap: "wrap" };
const label = { fontSize: "0.74rem", fontWeight: 800, color: "#475569", display: "block", marginBottom: 4 };
const input = { width: "100%", padding: "0.55rem 0.7rem", border: "1px solid #CBD5E1", borderRadius: 8, fontSize: "0.9rem", boxSizing: "border-box" };
const errBox = { padding: "0.6rem 0.75rem", background: "#FEF2F2", border: "1px solid #FCA5A5", borderRadius: 8, color: "#B91C1C", fontSize: "0.84rem", display: "flex", gap: "0.5rem" };
const iconBtn = { display: "inline-flex", alignItems: "center", gap: "0.35rem" };

/** POST JSON with the admin sign-in; throws the server's error message. */
export async function postAdmin(url, body) {
  const res = await adminFetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.sent === false) throw new Error(data.error || "Request failed.");
  return data;
}

/**
 * startAt "ask": first "Do you want to notify the customer?"; "preview": straight to the preview.
 * loadPreview(): Promise<{ to, subject, html, text }>; send(): Promise<{ to?, mock?, local? }>.
 */
export function NotifyCustomerDialog({ title = "Notify the customer?", question, startAt = "ask", loadPreview, send, onClose, onSent }) {
  const [stage, setStage] = useState(startAt); // ask | preview | done
  const [email, setEmail] = useState(null);
  const [view, setView] = useState("html");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);
  const loader = useRef(loadPreview);
  useEffect(() => { loader.current = loadPreview; }, [loadPreview]);

  useEffect(() => {
    if (stage !== "preview" || email) return;
    let live = true;
    const t = setTimeout(() => {
      setBusy("load"); setError("");
      loader.current()
        .then((e) => live && setEmail(e))
        .catch((e) => live && setError(e.message || "Could not build the email."))
        .finally(() => live && setBusy(""));
    }, 0);
    return () => { live = false; clearTimeout(t); };
  }, [stage, email]);

  const doSend = async () => {
    setBusy("send"); setError("");
    try {
      const r = await send();
      setResult(r || {});
      setStage("done");
      onSent?.(r);
    } catch (e) { setError(e.message || "Email failed."); }
    finally { setBusy(""); }
  };

  return (
    <div style={overlay} role="dialog" aria-modal="true" aria-label={title}>
      <div style={box(stage === "preview" ? 760 : 480)}>
        <div style={head}>
          <strong style={{ fontSize: "1.05rem", ...iconBtn }}><Mail size={17} /> {stage === "preview" ? "Email preview" : title}</strong>
          <button type="button" onClick={onClose} aria-label="Close" style={{ border: "none", background: "none", cursor: "pointer", color: "#64748B" }}><X size={18} /></button>
        </div>

        <div style={{ padding: "1rem 1.25rem", display: "flex", flexDirection: "column", gap: "0.8rem" }}>
          {stage === "ask" && <div style={{ fontSize: "0.95rem", color: "#334155", lineHeight: 1.5 }}>{question || "Do you want to email the customer about this?"}</div>}

          {stage === "preview" && (
            <>
              {busy === "load" && <div style={{ color: "#64748B", fontSize: "0.9rem" }}><Loader2 size={15} className="animate-spin" style={{ display: "inline-block", marginRight: 6, verticalAlign: "-2px" }} />Building the email…</div>}
              {email && (
                <>
                  <div style={{ fontSize: "0.85rem", color: "#334155", background: "#F8FAFC", border: "1px solid #E2E8F0", borderRadius: 8, padding: "0.55rem 0.75rem", display: "grid", gap: 2 }}>
                    <div><strong>To:</strong> {email.to || <span style={{ color: "#B91C1C", fontWeight: 700 }}>no email address on this order</span>}</div>
                    <div><strong>Subject:</strong> {email.subject}</div>
                  </div>
                  <div style={{ display: "flex", gap: "0.35rem" }}>
                    {[["html", "Email"], ["text", "Plain text"]].map(([k, l]) => (
                      <button key={k} type="button" onClick={() => setView(k)} aria-pressed={view === k} style={{ fontSize: "0.76rem", fontWeight: 700, padding: "0.25rem 0.65rem", borderRadius: 999, cursor: "pointer", border: "1px solid #CBD5E1", background: view === k ? "#0F172A" : "#fff", color: view === k ? "#fff" : "#334155" }}>{l}</button>
                    ))}
                  </div>
                  {view === "html"
                    ? <iframe title="Email preview" sandbox="" srcDoc={`<!doctype html><html><body style="margin:0;padding:16px;background:#f1f5f9">${email.html}</body></html>`} style={{ width: "100%", height: "58vh", minHeight: 380, border: "1px solid #E2E8F0", borderRadius: 8, background: "#F1F5F9" }} />
                    : <pre style={{ margin: 0, padding: "0.8rem", whiteSpace: "pre-wrap", fontFamily: "inherit", fontSize: "0.85rem", color: "#334155", border: "1px solid #E2E8F0", borderRadius: 8, maxHeight: "58vh", overflowY: "auto" }}>{email.text}</pre>}
                </>
              )}
            </>
          )}

          {stage === "done" && (
            <div style={{ color: "#166534", fontSize: "0.92rem", display: "flex", gap: "0.45rem", alignItems: "flex-start" }}>
              <Check size={17} style={{ flexShrink: 0, marginTop: 2 }} />
              <span>
                {result?.local ? <>Local preview: the email was <strong>not</strong> sent (nothing goes to customers from your computer). On the live site it goes to {result?.to || email?.to}.</>
                  : result?.mock ? "Email logged only (no email key on this server); nothing was sent."
                  : <>Email sent to <strong>{result?.to || email?.to}</strong>.</>}
              </span>
            </div>
          )}

          {error && <div role="alert" style={errBox}><AlertTriangle size={16} style={{ flexShrink: 0 }} /> {error}</div>}
        </div>

        <div style={foot}>
          {stage === "ask" && (
            <>
              <button type="button" className="btn btn-outline" onClick={onClose}>No, don&apos;t email</button>
              <button type="button" className="btn btn-primary" onClick={() => setStage("preview")} style={iconBtn}><Mail size={14} /> Yes, preview email</button>
            </>
          )}
          {stage === "preview" && (
            <>
              {startAt === "ask"
                ? <button type="button" className="btn btn-outline" onClick={() => setStage("ask")} disabled={busy === "send"} style={iconBtn}><ArrowLeft size={14} /> Back</button>
                : <button type="button" className="btn btn-outline" onClick={onClose} disabled={busy === "send"}>Cancel</button>}
              <button type="button" className="btn btn-primary" onClick={doSend} disabled={!!busy || !email?.to} style={{ ...iconBtn, background: "#15803D", borderColor: "#15803D" }}>
                {busy === "send" ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />} Send email
              </button>
            </>
          )}
          {stage === "done" && <button type="button" className="btn btn-primary" onClick={onClose}>Done</button>}
        </div>
      </div>
    </div>
  );
}

/** Carrier / tracking number / link fields; the link fills itself in for known carriers. */
export function ShipmentFields({ value, onChange }) {
  const set = (k, v) => {
    const next = { ...value, [k]: v };
    const autoBefore = trackingLinkFor(value.carrier, value.number);
    if ((k === "carrier" || k === "number") && (!value.url || value.url === autoBefore)) next.url = trackingLinkFor(next.carrier, next.number) || (value.url === autoBefore ? "" : value.url);
    onChange(next);
  };
  return (
    <div style={{ display: "grid", gap: "0.7rem" }}>
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0,170px) minmax(0,1fr)", gap: "0.6rem" }}>
        <label><span style={label}>Carrier</span>
          <input style={input} list="apex-carriers" value={value.carrier} onChange={(e) => set("carrier", e.target.value)} placeholder="UPS" />
          <datalist id="apex-carriers">{CARRIERS.map((c) => <option key={c.name} value={c.name} />)}</datalist>
        </label>
        <label><span style={label}>Tracking number / waybill</span><input style={input} value={value.number} onChange={(e) => set("number", e.target.value)} placeholder="e.g. 1Z9999999999999999" /></label>
      </div>
      <label><span style={label}>Carrier tracking link (URL)</span><input style={input} type="url" value={value.url} onChange={(e) => set("url", e.target.value)} placeholder="Fills in for UPS, Canada Post, Purolator, FedEx and DHL" /></label>
      {value.url && <a href={value.url} target="_blank" rel="noreferrer" style={{ fontSize: "0.78rem", color: "#2563EB", ...iconBtn }}><ExternalLink size={12} /> Test the link</a>}
    </div>
  );
}

export const shipmentFromOrder = (o) => ({
  carrier: o?.carrier || "UPS",
  number: o?.trackingNumber || o?.shippingTrackingNumber || o?.sinaliteTrackingNumber || "",
  url: o?.trackingUrl || "",
});

/** Asks for the shipment details when an order is marked shipped; saves them (no email). */
export function ShipmentDetailsDialog({ order, onClose, onSaved }) {
  const [value, setValue] = useState(() => shipmentFromOrder(order));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const save = async () => {
    setBusy(true); setError("");
    try {
      const data = await postAdmin("/api/admin/orders/update-tracking", { orderId: order.id, carrier: value.carrier, trackingNumber: value.number, trackingUrl: value.url, notifyCustomer: false });
      onSaved?.(value, data.order || null);
    } catch (e) { setError(e.message); setBusy(false); }
  };
  return (
    <div style={overlay} role="dialog" aria-modal="true" aria-label="Shipment details">
      <div style={box(560)}>
        <div style={head}>
          <strong style={{ fontSize: "1.05rem", ...iconBtn }}><Truck size={17} /> Shipment details</strong>
          <button type="button" onClick={onClose} aria-label="Close" style={{ border: "none", background: "none", cursor: "pointer", color: "#64748B" }}><X size={18} /></button>
        </div>
        <div style={{ padding: "1rem 1.25rem", display: "grid", gap: "0.8rem" }}>
          <div style={{ fontSize: "0.88rem", color: "#475569" }}>The order is marked <strong>Shipped</strong>. Add the courier details so the customer can track it.</div>
          <ShipmentFields value={value} onChange={setValue} />
          {error && <div role="alert" style={errBox}><AlertTriangle size={16} style={{ flexShrink: 0 }} /> {error}</div>}
        </div>
        <div style={foot}>
          <button type="button" className="btn btn-outline" onClick={() => onSaved?.(null, null)} disabled={busy}>Skip for now</button>
          <button type="button" className="btn btn-primary" onClick={save} disabled={busy || (!value.number.trim() && !value.url.trim())} style={iconBtn}>
            {busy ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />} Save details
          </button>
        </div>
      </div>
    </div>
  );
}
