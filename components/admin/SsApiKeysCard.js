"use client";

// Admin → Settings: S&S Activewear Canada API keys. The keys are checked with S&S, then
// stored encrypted on the server (app/api/admin/ss/credentials). The browser never gets them back.
import { useEffect, useState } from "react";
import { KeyRound, Loader2, Save, ShieldCheck, Trash2, Eye, EyeOff } from "lucide-react";
import { adminFetch } from "@/lib/admin-fetch";

const SOURCE_TEXT = {
  settings: "Saved here (encrypted)",
  env: "Using the server's .env keys (save them here to manage them from the admin)",
  none: "Not set up",
  unreadable: "Saved keys can't be read (the server's encryption key changed) — enter them again",
};

export default function SsApiKeysCard() {
  const [status, setStatus] = useState(null);
  const [accountNumber, setAccountNumber] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState({ type: "", text: "" });

  const load = async () => {
    const res = await adminFetch("/api/admin/ss/credentials");
    const data = await res.json().catch(() => ({}));
    if (res.ok) setStatus(data);
    else setMsg({ type: "error", text: data.error || "Could not load S&S keys." });
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, []);

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    setMsg({ type: "", text: "" });
    try {
      const res = await adminFetch("/api/admin/ss/credentials", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accountNumber, apiKey }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not save the keys.");
      setStatus(data);
      setApiKey("");
      setAccountNumber("");
      setMsg({ type: "success", text: data.message || "Saved." });
    } catch (err) {
      setMsg({ type: "error", text: err.message });
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!window.confirm("Remove the saved S&S keys? The S&S Catalog stops working until keys are added again (unless the server has .env keys).")) return;
    setBusy(true);
    try {
      const res = await adminFetch("/api/admin/ss/credentials", { method: "DELETE" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not remove the keys.");
      setStatus(data);
      setMsg({ type: "success", text: "Saved keys removed." });
    } catch (err) {
      setMsg({ type: "error", text: err.message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section style={{ backgroundColor: "#FFFFFF", border: "1px solid #E2E8F0", borderRadius: 12, padding: "1.5rem", boxShadow: "0 1px 3px rgba(0,0,0,0.05)", display: "flex", flexDirection: "column", gap: "1rem" }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: "1rem", flexWrap: "wrap" }}>
        <div>
          <h2 style={{ fontSize: "1.1rem", fontWeight: 800, margin: 0, display: "flex", alignItems: "center", gap: "0.5rem" }}>
            <KeyRound size={18} style={{ color: "#2563EB" }} /> S&amp;S Activewear API (Canada)
          </h2>
          <p style={{ fontSize: "0.85rem", color: "#64748B", margin: "0.3rem 0 0", maxWidth: 640 }}>
            Used by Apparel &amp; Embroidery → S&amp;S Catalog to browse and add blanks, and to order blanks for apparel orders.
            Find them at en-ca.ssactivewear.com → My Account, or ask api-ca@ssactivewear.com.
          </p>
        </div>
        {status && (
          <span style={{ alignSelf: "flex-start", fontSize: "0.75rem", fontWeight: 700, padding: "0.3rem 0.65rem", borderRadius: 99, background: status.configured ? "#DCFCE7" : "#FEE2E2", color: status.configured ? "#166534" : "#991B1B" }}>
            {status.configured ? "Connected" : "Not connected"}
          </span>
        )}
      </div>

      {status && (
        <div style={{ fontSize: "0.85rem", color: "#334155", display: "grid", gap: 4 }}>
          <span><strong>Keys:</strong> {SOURCE_TEXT[status.source] || status.source}</span>
          {status.accountMasked && <span><strong>Account:</strong> {status.accountMasked}{status.hasApiKey ? " · API key saved" : ""}</span>}
          {status.storeMode === "local" && (
            <span style={{ color: "#92400E" }}>
              Local test mode: keys saved here stay on this computer (.data folder) and are not written to the live database.
            </span>
          )}
        </div>
      )}

      <form onSubmit={save} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "0.75rem", alignItems: "end" }}>
        <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <span className="label">S&amp;S account number</span>
          <input className="input" value={accountNumber} onChange={(e) => setAccountNumber(e.target.value)} placeholder={status?.accountMasked || "e.g. 123456"} autoComplete="off" required />
        </label>
        <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <span className="label">API key {status?.source === "settings" ? "(leave empty to keep)" : ""}</span>
          <span style={{ position: "relative", display: "block" }}>
            <input className="input" type={showKey ? "text" : "password"} value={apiKey} onChange={(e) => setApiKey(e.target.value)} placeholder={status?.source === "settings" ? "••••••••" : "API key"} autoComplete="new-password" style={{ width: "100%", paddingRight: 36 }} />
            <button type="button" onClick={() => setShowKey((v) => !v)} aria-label={showKey ? "Hide API key" : "Show API key"} style={{ position: "absolute", right: 6, top: "50%", transform: "translateY(-50%)", border: "none", background: "none", cursor: "pointer", color: "#64748B" }}>
              {showKey ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </span>
        </label>
        <div style={{ display: "flex", gap: "0.5rem" }}>
          <button type="submit" className="btn btn-primary" disabled={busy} style={{ display: "inline-flex", gap: "0.4rem", alignItems: "center" }}>
            {busy ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />} Check &amp; save
          </button>
          {status?.source === "settings" && (
            <button type="button" className="btn btn-secondary" disabled={busy} onClick={remove} aria-label="Remove saved S&S keys" style={{ display: "inline-flex", alignItems: "center" }}>
              <Trash2 size={16} />
            </button>
          )}
        </div>
      </form>

      {msg.text && (
        <div role={msg.type === "error" ? "alert" : "status"} style={{ fontSize: "0.85rem", padding: "0.6rem 0.8rem", borderRadius: 8, background: msg.type === "error" ? "#FEF2F2" : "#F0FDF4", color: msg.type === "error" ? "#991B1B" : "#166534" }}>
          {msg.text}
        </div>
      )}
      <p style={{ fontSize: "0.78rem", color: "#64748B", margin: 0, display: "flex", gap: 6, alignItems: "center" }}>
        <ShieldCheck size={14} /> Checked with S&amp;S before saving, stored encrypted (AES-256), never sent back to the browser.
      </p>
    </section>
  );
}
