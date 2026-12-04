"use client";

// Admin → Settings: Google Merchant Center connection. The service-account key file is read in
// the browser, sent once to the server, checked with Google, then stored encrypted
// (app/api/admin/merchant/connection). It's never sent back to the browser.
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { FileKey2, Loader2, RefreshCw, Save, ShieldCheck, ShoppingCart, Trash2 } from "lucide-react";
import { adminFetch } from "@/lib/admin-fetch";

export default function GoogleMerchantCard() {
  const [status, setStatus] = useState(null);
  const [merchantId, setMerchantId] = useState("");
  const [keyFile, setKeyFile] = useState(null); // { name, text }
  const [busy, setBusy] = useState(false);
  const [needsRegistration, setNeedsRegistration] = useState(false);
  const [devEmail, setDevEmail] = useState("");
  const [msg, setMsg] = useState({ type: "", text: "" });
  const fileRef = useRef(null);

  const load = async (check = false) => {
    const res = await adminFetch(`/api/admin/merchant/connection${check ? "?check=1" : ""}`);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) { setMsg({ type: "error", text: data.error || "Could not load the Google connection." }); return; }
    setStatus(data);
    if (data.merchantId) setMerchantId((v) => v || data.merchantId);
    if (data.check) {
      setMsg({ type: data.check.ok ? "success" : "error", text: data.check.message });
      setNeedsRegistration(data.check.reason === "registration");
    }
  };

  const register = async () => {
    setBusy(true);
    setMsg({ type: "", text: "" });
    try {
      const res = await adminFetch("/api/admin/merchant/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ developerEmail: devEmail.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not register.");
      setNeedsRegistration(false);
      setMsg({ type: "success", text: data.message });
    } catch (err) {
      setMsg({ type: "error", text: err.message });
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    Promise.resolve().then(() => load(true)); // checks access when a key is saved
  }, []);

  const pickFile = async (e) => {
    const file = e.target.files?.[0];
    setMsg({ type: "", text: "" });
    if (!file) { setKeyFile(null); return; }
    if (file.size > 20000) { setMsg({ type: "error", text: "That file is too large to be a Google key file." }); return; }
    const text = await file.text();
    try {
      const j = JSON.parse(text);
      if (j.type !== "service_account" || !j.client_email) throw new Error();
      setKeyFile({ name: file.name, text, email: j.client_email });
    } catch {
      setKeyFile(null);
      setMsg({ type: "error", text: "That isn't a Google Cloud service-account key file (.json)." });
    }
  };

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    setMsg({ type: "", text: "" });
    try {
      const res = await adminFetch("/api/admin/merchant/connection", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ merchantId: merchantId.trim(), ...(keyFile ? { keyFile: keyFile.text } : {}) }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not save.");
      setStatus(data);
      setKeyFile(null);
      if (fileRef.current) fileRef.current.value = "";
      setNeedsRegistration(data.check?.reason === "registration");
      setMsg({ type: data.check?.ok ? "success" : "error", text: data.check?.ok ? `Key saved. ${data.check.message}` : `Key saved, but: ${data.check?.message || "Merchant Center couldn't be reached."}` });
    } catch (err) {
      setMsg({ type: "error", text: err.message });
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!window.confirm("Remove the saved Google key? The Merchant Center dashboard stops until it's uploaded again. (The website feed keeps working.)")) return;
    setBusy(true);
    try {
      const res = await adminFetch("/api/admin/merchant/connection", { method: "DELETE" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not remove the key.");
      setStatus(data);
      setMsg({ type: "success", text: "Google key removed." });
    } catch (err) {
      setMsg({ type: "error", text: err.message });
    } finally {
      setBusy(false);
    }
  };

  const connected = status?.connected;

  return (
    <section style={{ backgroundColor: "#FFFFFF", border: "1px solid #E2E8F0", borderRadius: 12, padding: "1.5rem", boxShadow: "0 1px 3px rgba(0,0,0,0.05)", display: "flex", flexDirection: "column", gap: "1rem" }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: "1rem", flexWrap: "wrap" }}>
        <div>
          <h2 style={{ fontSize: "1.1rem", fontWeight: 800, margin: 0, display: "flex", alignItems: "center", gap: "0.5rem" }}>
            <ShoppingCart size={18} style={{ color: "#2563EB" }} /> Google Merchant Center
          </h2>
          <p style={{ fontSize: "0.85rem", color: "#64748B", margin: "0.3rem 0 0", maxWidth: 660 }}>
            Read-only connection for the <Link href="/admin/merchant" style={{ color: "#1D4ED8" }}>Google Merchant dashboard</Link>: product status, issues,
            clicks and Google&apos;s price suggestions. Upload the service-account key (.json) from Google Cloud and enter your Merchant Center
            account ID (top right in Merchant Center). The service account&apos;s email must be added in Merchant Center → People and access.
          </p>
        </div>
        {status && (
          <span style={{ alignSelf: "flex-start", fontSize: "0.75rem", fontWeight: 700, padding: "0.3rem 0.65rem", borderRadius: 99, background: connected ? "#DCFCE7" : "#FEE2E2", color: connected ? "#166534" : "#991B1B" }}>
            {connected ? "Key saved" : status.unreadable ? "Key unreadable" : "Not connected"}
          </span>
        )}
      </div>

      {status && (connected || status.unreadable) && (
        <div style={{ fontSize: "0.85rem", color: "#334155", display: "grid", gap: 4 }}>
          {status.clientEmail && <span><strong>Service account:</strong> {status.clientEmail}</span>}
          {status.merchantId && <span><strong>Merchant Center ID:</strong> {status.merchantId}</span>}
          {status.unreadable && <span style={{ color: "#991B1B" }}>The saved key can&apos;t be read (the server&apos;s encryption key changed). Upload the file again.</span>}
        </div>
      )}
      {status?.storeMode === "local" && (
        <span style={{ fontSize: "0.85rem", color: "#92400E" }}>
          Local test mode: the key saved here stays on this computer (.data folder, encrypted) and is not written to the live database.
        </span>
      )}

      <form onSubmit={save} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "0.75rem", alignItems: "end" }}>
        <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <span className="label">Merchant Center account ID</span>
          <input className="input" value={merchantId} onChange={(e) => setMerchantId(e.target.value.replace(/\D/g, ""))} inputMode="numeric" placeholder="e.g. 123456789" autoComplete="off" required />
        </label>
        <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <span className="label">Key file (.json) {connected ? "(leave empty to keep)" : ""}</span>
          <input ref={fileRef} className="input" type="file" accept=".json,application/json" onChange={pickFile} />
        </label>
        <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
          <button type="submit" className="btn btn-primary" disabled={busy || (!connected && !keyFile)} style={{ display: "inline-flex", gap: "0.4rem", alignItems: "center" }}>
            {busy ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />} Check &amp; save
          </button>
          {connected && (
            <>
              <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => load(true)} style={{ display: "inline-flex", gap: "0.35rem", alignItems: "center" }}>
                <RefreshCw size={15} /> Test
              </button>
              <button type="button" className="btn btn-secondary" disabled={busy} onClick={remove} aria-label="Remove saved Google key" style={{ display: "inline-flex", alignItems: "center" }}>
                <Trash2 size={16} />
              </button>
            </>
          )}
        </div>
      </form>
      {keyFile && (
        <span style={{ fontSize: "0.82rem", color: "#334155", display: "flex", gap: 6, alignItems: "center" }}>
          <FileKey2 size={14} /> {keyFile.name} · {keyFile.email}
        </span>
      )}

      {msg.text && (
        <div role={msg.type === "error" ? "alert" : "status"} style={{ fontSize: "0.85rem", padding: "0.6rem 0.8rem", borderRadius: 8, background: msg.type === "error" ? "#FEF2F2" : "#F0FDF4", color: msg.type === "error" ? "#991B1B" : "#166534" }}>
          {msg.text}
        </div>
      )}
      {connected && needsRegistration && (
        <div style={{ border: "1px solid #FCD34D", background: "#FFFBEB", borderRadius: 10, padding: "0.85rem 1rem", display: "flex", flexDirection: "column", gap: "0.6rem" }}>
          <strong style={{ fontSize: "0.9rem" }}>One-time step: register this Cloud project{status?.projectId ? ` (${status.projectId})` : ""} with Merchant Center</strong>
          <ol style={{ margin: 0, paddingLeft: "1.2rem", fontSize: "0.84rem", color: "#334155", display: "flex", flexDirection: "column", gap: 3 }}>
            <li>In Merchant Center → Settings → People and access, change <strong>{status?.clientEmail}</strong> to <strong>Admin</strong> access (Google requires Admin for this step only).</li>
            <li>Click <strong>Register this Cloud project</strong> below.</li>
            <li>Wait about 5 minutes, then click <strong>Test</strong>. Once it says Connected, you can set the service account back to <strong>Standard</strong> (keep &quot;Performance and insights&quot; on).</li>
          </ol>
          <label style={{ display: "flex", flexDirection: "column", gap: 4, maxWidth: 420 }}>
            <span className="label">Your Google account email for API notices (optional)</span>
            <input className="input" type="email" value={devEmail} onChange={(e) => setDevEmail(e.target.value)} placeholder="you@gmail.com" autoComplete="off" />
          </label>
          <div>
            <button type="button" className="btn btn-primary" disabled={busy} onClick={register} style={{ display: "inline-flex", gap: "0.4rem", alignItems: "center" }}>
              {busy ? <Loader2 size={16} className="animate-spin" /> : <ShieldCheck size={16} />} Register this Cloud project
            </button>
          </div>
          <span style={{ fontSize: "0.78rem", color: "#64748B" }}>
            This only links the project to your account so the dashboard can read data. It doesn&apos;t change products or settings.
          </span>
        </div>
      )}

      <p style={{ fontSize: "0.78rem", color: "#64748B", margin: 0, display: "flex", gap: 6, alignItems: "center" }}>
        <ShieldCheck size={14} /> Checked with Google before saving, stored encrypted (AES-256), never sent back to the browser. It only reads from Merchant Center (apart from the one-time registration you click yourself).
      </p>
    </section>
  );
}
