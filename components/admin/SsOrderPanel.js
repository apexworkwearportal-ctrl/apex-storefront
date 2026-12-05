"use client";

// Admin order page: order the blank garments for an apparel order from S&S Activewear Canada.
// Shows what will be ordered (preview, no S&S call), then places the order on a second click.
// While "Live S&S orders" is off (S&S Catalog → Settings), orders go out as S&S test orders.
import { useState } from "react";
import { Loader2, PackageCheck, AlertTriangle } from "lucide-react";
import { adminFetch } from "@/lib/admin-fetch";

const isSsItem = (i) => i?.supplier === "ss" || /^ss-\d+$/.test(String(i?.productId || ""));

export default function SsOrderPanel({ order, isPaid = true, onSubmitted }) {
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);

  if (!order || !(order.items || []).some(isSsItem)) return null;
  const placed = result?.ssOrder || order.ssOrder || null;
  const alreadyLive = placed && !placed.testOrder && (placed.orderNumbers || []).length > 0;

  const call = async (body) => {
    const res = await adminFetch("/api/admin/orders/submit-ss", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ orderId: order.id, ...body }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "S&S request failed.");
    return data;
  };

  const loadPreview = async () => {
    setBusy("preview");
    setError("");
    try {
      setPreview(await call({ preview: true }));
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy("");
    }
  };

  const placeOrder = async () => {
    if (!preview) return;
    const kind = preview.testOrder ? "a TEST order (S&S creates and cancels it)" : "a LIVE order that S&S will ship and bill";
    if (!window.confirm(`Send ${kind} to S&S for ${preview.lines.reduce((n, l) => n + l.qty, 0)} garments, shipped to ${preview.shipTo?.city || "the warehouse"}?`)) return;
    setBusy("submit");
    setError("");
    try {
      const data = await call({});
      setResult(data);
      onSubmitted?.(data.ssOrder);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy("");
    }
  };

  const box = { padding: "1rem", backgroundColor: "#F0FDF4", border: "1px solid #BBF7D0", borderRadius: "8px", display: "flex", flexDirection: "column", gap: "0.6rem" };

  return (
    <div style={box}>
      <div>
        <span style={{ fontSize: "0.8rem", fontWeight: 700, color: "#166534", display: "inline-flex", alignItems: "center", gap: "0.35rem" }}>
          <PackageCheck size={14} /> S&amp;S Blank Garments
        </span>
        <p style={{ fontSize: "0.75rem", color: "#14532D", margin: "0.2rem 0 0 0" }}>
          Order the blanks for this apparel order from S&amp;S Activewear Canada. They ship to your warehouse for decoration.
        </p>
      </div>

      {placed && (
        <div style={{ fontSize: "0.78rem", color: "#14532D", background: "#fff", border: "1px solid #BBF7D0", borderRadius: "6px", padding: "0.5rem 0.65rem" }}>
          <strong>{placed.testOrder ? "Test order sent" : "Ordered from S&S"}</strong>
          {(placed.orderNumbers || []).length > 0 && <> · S&amp;S #{placed.orderNumbers.join(", #")}</>}
          {placed.statuses?.length > 0 && <> · {placed.statuses.join(", ")}</>}
          {placed.submittedAt && <> · {new Date(placed.submittedAt).toLocaleString()}</>}
          {placed.testOrder && <div style={{ marginTop: "0.25rem" }}>Test orders are cancelled by S&amp;S automatically. Turn on live orders in S&amp;S Catalog → Settings.</div>}
          {result && result.saved === false && <div style={{ marginTop: "0.25rem" }}>Local development: the order record was not updated.</div>}
        </div>
      )}

      {!isPaid ? (
        <p style={{ fontSize: "0.75rem", color: "#92400E", margin: 0 }}>Available once the order is paid.</p>
      ) : alreadyLive ? null : (
        <>
          {preview && (
            <div style={{ background: "#fff", border: "1px solid #DCFCE7", borderRadius: "6px", padding: "0.5rem 0.65rem", fontSize: "0.78rem", color: "#0F172A" }}>
              <div style={{ fontWeight: 700, marginBottom: "0.3rem" }}>
                {preview.testOrder ? "Will send as a TEST order" : "Will send as a LIVE order"}
                {!preview.configured && <span style={{ color: "#B91C1C" }}> · S&amp;S API keys are not set up</span>}
              </div>
              <ul style={{ margin: 0, paddingLeft: "1.1rem" }}>
                {preview.lines.map((l) => (
                  <li key={l.identifier}>{l.qty} × {l.label} <span style={{ color: "#64748B" }}>({l.identifier})</span></li>
                ))}
              </ul>
              {preview.problems?.length > 0 && (
                <div style={{ color: "#B91C1C", marginTop: "0.35rem", display: "flex", gap: "0.3rem" }}>
                  <AlertTriangle size={14} style={{ flexShrink: 0 }} /> {preview.problems.join("; ")}
                </div>
              )}
              <div style={{ color: "#64748B", marginTop: "0.35rem" }}>
                Ship to: {[preview.shipTo?.customer, preview.shipTo?.address, preview.shipTo?.city, preview.shipTo?.state, preview.shipTo?.zip].filter(Boolean).join(", ")}
              </div>
            </div>
          )}
          {error && <p role="alert" style={{ fontSize: "0.78rem", color: "#B91C1C", margin: 0 }}>{error}</p>}
          <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
            <button type="button" className="btn btn-secondary" onClick={loadPreview} disabled={Boolean(busy)} style={{ fontSize: "0.8rem", padding: "0.5rem 0.85rem" }}>
              {busy === "preview" ? <Loader2 size={14} className="animate-spin" /> : null} {preview ? "Refresh S&S order" : "Review S&S order"}
            </button>
            {preview && (
              <button
                type="button"
                className="btn btn-primary"
                onClick={placeOrder}
                disabled={Boolean(busy) || !preview.configured || preview.problems?.length > 0}
                style={{ fontSize: "0.8rem", padding: "0.5rem 0.85rem", backgroundColor: preview.testOrder ? undefined : "#15803D" }}
              >
                {busy === "submit" ? <Loader2 size={14} className="animate-spin" /> : null} {preview.testOrder ? "Send test order to S&S" : "Order blanks from S&S"}
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}
