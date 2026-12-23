"use client";

// One flow for every customer email sent from admin:
//   1. something changes (status, tracking…)  2. "Notify the customer?"  3. preview of the exact
//   email (built by the server code that sends it)  4. Send.
// ShipmentDetailsDialog asks for carrier / tracking number / link when an order is marked shipped.
// Pop-ups use the admin Sheet (bottom sheet on phones); nothing is sent before the preview's Send.
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, Check, ExternalLink, Mail, Send, Truck } from "lucide-react";
import { adminFetch } from "@/lib/admin-fetch";
import { CARRIERS, trackingLinkFor } from "@/lib/email-layout";
import { Button, Input, Label, Note, Segmented, Sheet, Steps } from "@/components/admin/ui";

/** POST JSON with the admin sign-in; throws the server's error message. */
export async function postAdmin(url, body) {
  const res = await adminFetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.sent === false) throw new Error(data.error || "Request failed.");
  return data;
}

/**
 * A callback that keeps one identity across renders (the admin Sheet re-runs its focus/scroll effect
 * whenever onClose changes, so an inline arrow would move the focus on every keystroke).
 */
export function useStableHandler(fn) {
  const ref = useRef(fn);
  useEffect(() => { ref.current = fn; });
  return useCallback((...args) => ref.current?.(...args), []);
}

/**
 * Asks before a backdrop click / Escape / X throws away typed work. Returns a stable close to pass
 * to the Sheet and, while asking, a footer to show instead of the normal one ("Keep editing" /
 * "Discard"). Cancel buttons keep calling onClose directly.
 */
export function useDiscardGuard(dirty, onClose) {
  const [asking, setAsking] = useState(false);
  const requestClose = useStableHandler(() => { if (dirty) setAsking(true); else onClose?.(); });
  const footer = asking ? (
    <>
      <span className="ax-sub ax-small" role="alert" style={{ marginRight: "auto", alignSelf: "center" }}>Discard what you typed?</span>
      <Button variant="ghost" onClick={() => setAsking(false)} autoFocus>Keep editing</Button>
      <Button variant="danger" onClick={() => onClose?.()}>Discard</Button>
    </>
  ) : null;
  return { requestClose, footer };
}

/**
 * startAt "ask": first "Do you want to notify the customer?"; "preview": straight to the preview.
 * loadPreview(): Promise<{ to, subject, html, text }>; send(): Promise<{ to?, mock?, local? }>.
 * steps (optional): { labels: [...], current } shown at the top (the Change status flow).
 */
export function NotifyCustomerDialog({ title = "Notify the customer?", question, startAt = "ask", loadPreview, send, onClose, onSent, steps }) {
  const [stage, setStage] = useState(startAt); // ask | preview | done
  const [email, setEmail] = useState(null);
  const [view, setView] = useState("html");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);
  const close = useStableHandler(onClose);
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

  const footer = (
    <>
      {stage === "ask" && (
        <>
          <Button variant="ghost" onClick={onClose}>No, don&apos;t email</Button>
          <Button variant="primary" icon={Mail} onClick={() => setStage("preview")}>Yes, preview email</Button>
        </>
      )}
      {stage === "preview" && (
        <>
          {startAt === "ask"
            ? <Button variant="ghost" icon={ArrowLeft} onClick={() => setStage("ask")} disabled={busy === "send"}>Back</Button>
            : <Button variant="ghost" onClick={onClose} disabled={busy === "send"}>Cancel</Button>}
          <Button variant="primary" icon={Send} loading={busy === "send"} onClick={doSend} disabled={!!busy || !email?.to}>Send email</Button>
        </>
      )}
      {stage === "done" && <Button variant="primary" onClick={onClose}>Done</Button>}
    </>
  );

  return (
    <Sheet open onClose={close} busy={busy === "send"} icon={Mail} width={stage === "preview" ? "wide" : "narrow"}
      title={stage === "preview" ? "Email preview" : title}
      subtitle={stage === "preview" ? "This is the exact email the customer gets. Nothing is sent until you press Send email." : undefined}
      footer={footer}>
      {steps ? <Steps steps={steps.labels} current={stage === "done" ? steps.labels.length : steps.current} /> : null}
      {stage === "ask" && <div style={{ fontSize: 14, lineHeight: "21px" }}>{question || "Do you want to email the customer about this?"}</div>}

      {stage === "preview" && (
        <>
          {busy === "load" && <div className="ax-sub ax-small" role="status">Building the email…</div>}
          {email && (
            <>
              <dl className="ax-kv" style={{ margin: 0, padding: "10px 12px", borderRadius: 10, background: "var(--surf2)" }}>
                <dt>To</dt>
                <dd>{email.to || <b className="ax-bad">no email address on this order</b>}</dd>
                <dt>Subject</dt>
                <dd>{email.subject}</dd>
              </dl>
              <Segmented label="Preview as" value={view} onChange={setView} options={[{ value: "html", label: "Email" }, { value: "text", label: "Plain text" }]} />
              {view === "html"
                ? <iframe title="Email preview" sandbox="" srcDoc={`<!doctype html><html><body style="margin:0;padding:16px;background:#f1f5f9">${email.html}</body></html>`} style={{ width: "100%", height: "58vh", minHeight: 380, border: 0, borderRadius: 12, boxShadow: "inset 0 0 0 1px var(--sep)", background: "#F1F5F9" }} />
                : <pre style={{ margin: 0, padding: 12, whiteSpace: "pre-wrap", fontFamily: "inherit", fontSize: 13, borderRadius: 12, boxShadow: "inset 0 0 0 1px var(--sep)", maxHeight: "58vh", overflowY: "auto" }}>{email.text}</pre>}
            </>
          )}
        </>
      )}

      {stage === "done" && (
        <Note tone="ok">
          {result?.local ? <>Local preview: the email was <strong>not</strong> sent (nothing goes to customers from your computer). On the live site it goes to {result?.to || email?.to}.</>
            : result?.mock ? "Email logged only (no email key on this server); nothing was sent."
            : <>Email sent to <strong>{result?.to || email?.to}</strong>.</>}
        </Note>
      )}

      {error && <Note tone="bad">{error}</Note>}
    </Sheet>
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
    <div className="ax-col" style={{ gap: 12 }}>
      <div className="ax-grid2" style={{ gridTemplateColumns: "minmax(0, 170px) minmax(0, 1fr)" }}>
        <Label label="Carrier">
          <Input list="apex-carriers" value={value.carrier} onChange={(e) => set("carrier", e.target.value)} placeholder="UPS" />
          <datalist id="apex-carriers">{CARRIERS.map((c) => <option key={c.name} value={c.name} />)}</datalist>
        </Label>
        <Label label="Tracking number / waybill"><Input value={value.number} onChange={(e) => set("number", e.target.value)} placeholder="e.g. 1Z9999999999999999" /></Label>
      </div>
      <Label label="Carrier tracking link (URL)"><Input type="url" value={value.url} onChange={(e) => set("url", e.target.value)} placeholder="Fills in for UPS, Canada Post, Purolator, FedEx and DHL" /></Label>
      {value.url && <a href={value.url} target="_blank" rel="noreferrer" className="ax-acc ax-small" style={{ display: "inline-flex", alignItems: "center", gap: 5, textDecoration: "none", alignSelf: "flex-start" }}><ExternalLink size={12} aria-hidden="true" /> Test the link</a>}
    </div>
  );
}

export const shipmentFromOrder = (o) => ({
  carrier: o?.carrier || "UPS",
  number: o?.trackingNumber || o?.shippingTrackingNumber || o?.sinaliteTrackingNumber || "",
  url: o?.trackingUrl || "",
});

/** Asks for the shipment details when an order is marked shipped; saves them (no email). */
export function ShipmentDetailsDialog({ order, onClose, onSaved, steps }) {
  const [value, setValue] = useState(() => shipmentFromOrder(order));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [initial] = useState(value); // what the fields held when the pop-up opened
  const guard = useDiscardGuard(value !== initial, onClose);
  const save = async () => {
    setBusy(true); setError("");
    try {
      const data = await postAdmin("/api/admin/orders/update-tracking", { orderId: order.id, carrier: value.carrier, trackingNumber: value.number, trackingUrl: value.url, notifyCustomer: false });
      onSaved?.(value, data.order || null);
    } catch (e) { setError(e.message); setBusy(false); }
  };
  return (
    <Sheet open onClose={guard.requestClose} busy={busy} icon={Truck} title="Shipment details" subtitle="Add the shipment so the customer can track it."
      footer={guard.footer || <>
        <Button variant="ghost" onClick={() => onSaved?.(null, null)} disabled={busy}>Skip for now</Button>
        <Button variant="primary" icon={Check} loading={busy} onClick={save} disabled={busy || (!value.number.trim() && !value.url.trim())}>Save details</Button>
      </>}>
      {steps ? <Steps steps={steps.labels} current={steps.current} /> : null}
      <div className="ax-sub" style={{ fontSize: 13.5 }}>The order is marked <strong>Shipped</strong>. Add the courier details so the customer can track it.</div>
      <ShipmentFields value={value} onChange={setValue} />
      <div className="ax-ter ax-small">Labels made with eShipper fill this in by themselves.</div>
      {error && <Note tone="bad">{error}</Note>}
    </Sheet>
  );
}
