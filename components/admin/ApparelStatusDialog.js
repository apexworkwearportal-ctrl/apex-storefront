"use client";

// Change an apparel order's status, with "Email the customer about this update?" (on by default).
// The email preview comes from the same server builder as the real send.
import { useState } from "react";
import { Loader2, X, Eye, Check, RefreshCw, AlertTriangle } from "lucide-react";
import { adminFetch } from "@/lib/admin-fetch";
import { APPAREL_STATUSES, apparelStatus } from "@/lib/apparel-orders";
import ApparelStatusPill from "@/components/admin/ApparelStatusPill";

const overlay = { position: "fixed", inset: 0, background: "rgba(15,23,42,0.55)", zIndex: 1000, display: "flex", alignItems: "flex-start", justifyContent: "center", padding: "6vh 1rem", overflowY: "auto" };
const box = { background: "#FFFFFF", borderRadius: 14, width: "100%", maxWidth: 560, boxShadow: "0 20px 50px rgba(0,0,0,0.25)" };

export default function ApparelStatusDialog({ order, onClose, onSaved }) {
  const current = apparelStatus(order.status).id;
  const [status, setStatus] = useState(APPAREL_STATUSES.some((s) => s.id === current) ? current : APPAREL_STATUSES[0].id);
  const [notify, setNotify] = useState(true);
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [outcome, setOutcome] = useState(null); // { statusSaved, email }

  const post = async (url, body) => {
    const res = await adminFetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const data = await res.json().catch(() => ({}));
    return { ok: res.ok, data };
  };

  const showPreview = async () => {
    setBusy("preview"); setError("");
    try {
      const { ok, data } = await post(`/api/admin/apparel-orders/${encodeURIComponent(order.id)}/status`, { status, preview: true });
      if (!ok) throw new Error(data.error || "Could not build the email.");
      setPreview(data.email);
    } catch (e) { setError(e.message); }
    finally { setBusy(""); }
  };

  const save = async () => {
    setBusy("save"); setError("");
    try {
      const { ok, data } = await post(`/api/admin/apparel-orders/${encodeURIComponent(order.id)}/status`, { status, notify });
      if (!ok) throw new Error(data.error || "Could not save the status.");
      setOutcome(data);
      onSaved?.({ status, notified: Boolean(data.email?.sent) });
      if (!notify || data.email?.sent) setTimeout(onClose, data.email?.mock ? 1800 : 900);
    } catch (e) { setError(e.message); }
    finally { setBusy(""); }
  };

  const retry = async () => {
    setBusy("retry"); setError("");
    try {
      const { ok, data } = await post(`/api/admin/apparel-orders/${encodeURIComponent(order.id)}/notify`, {});
      if (!ok || !data.sent) throw new Error(data.error || "Email failed again.");
      setOutcome((o) => ({ ...o, email: { sent: true, mock: data.mock } }));
      onSaved?.({ status, notified: true });
      setTimeout(onClose, 900);
    } catch (e) { setError(e.message); }
    finally { setBusy(""); }
  };

  const emailFailed = outcome?.email && !outcome.email.sent;

  return (
    <div style={overlay} role="dialog" aria-modal="true" aria-label="Change order status">
      <div style={box}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "1rem 1.25rem", borderBottom: "1px solid #E2E8F0" }}>
          <strong style={{ fontSize: "1.05rem" }}>Change status</strong>
          <button type="button" onClick={onClose} aria-label="Close" style={{ border: "none", background: "none", cursor: "pointer", color: "#64748B" }}><X size={18} /></button>
        </div>

        <div style={{ padding: "1.1rem 1.25rem", display: "flex", flexDirection: "column", gap: "1rem" }}>
          {!outcome && (
            <>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "0.4rem" }}>
                {APPAREL_STATUSES.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => { setStatus(s.id); setPreview(null); }}
                    aria-pressed={status === s.id}
                    style={{ border: status === s.id ? "2px solid #2563EB" : "2px solid transparent", borderRadius: 999, background: "none", padding: 1, cursor: "pointer" }}
                  >
                    <ApparelStatusPill value={s.id} />
                  </button>
                ))}
              </div>
              <label style={{ display: "flex", alignItems: "center", gap: "0.5rem", fontSize: "0.9rem", fontWeight: 650 }}>
                <input type="checkbox" checked={notify} onChange={(e) => setNotify(e.target.checked)} />
                Email the customer about this update?
              </label>
              {notify && (
                <button type="button" className="btn btn-outline" onClick={showPreview} disabled={!!busy} style={{ alignSelf: "flex-start", display: "inline-flex", alignItems: "center", gap: "0.35rem", fontSize: "0.8rem", padding: "0.3rem 0.7rem" }}>
                  {busy === "preview" ? <Loader2 size={13} className="animate-spin" /> : <Eye size={13} />} Preview email
                </button>
              )}
              {notify && preview && (
                <div style={{ border: "1px solid #E2E8F0", borderRadius: 8, overflow: "hidden" }}>
                  <div style={{ padding: "0.5rem 0.75rem", background: "#F8FAFC", fontSize: "0.8rem", color: "#334155" }}>
                    <div><strong>To:</strong> {preview.to || <span style={{ color: "#B91C1C" }}>no email on this order</span>}</div>
                    <div><strong>Subject:</strong> {preview.subject}</div>
                  </div>
                  <pre style={{ margin: 0, padding: "0.75rem", whiteSpace: "pre-wrap", fontFamily: "inherit", fontSize: "0.82rem", color: "#334155", maxHeight: 260, overflowY: "auto" }}>{preview.text}</pre>
                </div>
              )}
            </>
          )}

          {outcome && (
            <div style={{ fontSize: "0.9rem", display: "flex", flexDirection: "column", gap: "0.5rem" }}>
              <div style={{ color: "#166534", display: "flex", alignItems: "center", gap: "0.4rem" }}><Check size={16} /> Status saved: <ApparelStatusPill value={outcome.status} size="sm" /></div>
              {outcome.email?.sent && <div style={{ color: "#166534" }}>Customer emailed{outcome.email.mock ? " (mock: no email key on this server, nothing was sent)" : ""}.</div>}
              {!outcome.email && <div style={{ color: "#64748B" }}>Customer not emailed (you unticked it).</div>}
              {emailFailed && (
                <div style={{ color: "#B91C1C", background: "#FEF2F2", border: "1px solid #FCA5A5", borderRadius: 8, padding: "0.6rem 0.75rem" }}>
                  <strong>Status saved, email failed</strong>: {outcome.email.error}. The customer has not been told.
                </div>
              )}
            </div>
          )}

          {error && (
            <div style={{ padding: "0.6rem 0.75rem", background: "#FEF2F2", border: "1px solid #FCA5A5", borderRadius: 8, color: "#B91C1C", fontSize: "0.84rem", display: "flex", gap: "0.5rem" }}>
              <AlertTriangle size={16} style={{ flexShrink: 0 }} /> {error}
            </div>
          )}
        </div>

        <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.5rem", padding: "0.9rem 1.25rem", borderTop: "1px solid #E2E8F0" }}>
          {!outcome && (
            <>
              <button type="button" className="btn btn-outline" onClick={onClose} disabled={!!busy}>Cancel</button>
              <button type="button" className="btn btn-primary" onClick={save} disabled={!!busy} style={{ display: "inline-flex", alignItems: "center", gap: "0.35rem" }}>
                {busy === "save" ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />} {notify ? "Save & email customer" : "Save status"}
              </button>
            </>
          )}
          {emailFailed && (
            <button type="button" className="btn btn-primary" onClick={retry} disabled={!!busy} style={{ display: "inline-flex", alignItems: "center", gap: "0.35rem" }}>
              {busy === "retry" ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />} Retry email
            </button>
          )}
          {outcome && <button type="button" className="btn btn-outline" onClick={onClose}>Close</button>}
        </div>
      </div>
    </div>
  );
}
