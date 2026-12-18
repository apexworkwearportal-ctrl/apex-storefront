"use client";

// Admin → Settings: logins and keys for outside services (eShipper live rates, Google address
// suggestions on the cart). Saved encrypted on the server by app/api/admin/integrations; the browser
// never gets them back, only "saved, ending in ••••abcd". Also the "Live eShipper labels" switch:
// off (the default) = Generate Label on the order page runs in test mode; on = real, billed labels.
// And the Backblaze B2 settings for customer artwork uploads (the Application Key is write-only: the
// page only ever sees its last 4 characters), with a read-only "Test B2 connection".
import { useEffect, useState } from "react";
import { AlertTriangle, KeyRound, Loader2, Plug, Save, ShieldCheck, Trash2 } from "lucide-react";
import { adminFetch } from "@/lib/admin-fetch";

const FIELDS = [
  { key: "eshipperUsername", label: "eShipper username", type: "text", placeholder: "Your eShipper login", autoComplete: "off" },
  { key: "eshipperPassword", label: "eShipper password", type: "password", placeholder: "Your eShipper password", autoComplete: "new-password" },
  { key: "googlePlacesKey", label: "Google Places API key", type: "password", placeholder: "AIza…", autoComplete: "off" },
  { key: "b2KeyId", label: "B2 Key ID", type: "text", placeholder: "004a1b2c3d4e5f60000000001", autoComplete: "off", group: "b2" },
  { key: "b2ApplicationKey", label: "B2 Application Key", type: "password", placeholder: "K004…", autoComplete: "new-password", group: "b2" },
  { key: "b2Bucket", label: "B2 bucket name", type: "text", placeholder: "apex-customer-artwork", autoComplete: "off", group: "b2" },
  { key: "b2Endpoint", label: "B2 S3 endpoint", type: "text", placeholder: "https://s3.us-west-004.backblazeb2.com", autoComplete: "off", group: "b2" },
  { key: "b2Region", label: "B2 region", type: "text", placeholder: "us-west-004", autoComplete: "off", group: "b2" },
];

const EMPTY = Object.fromEntries(FIELDS.map((f) => [f.key, ""]));

const labelStyle = { fontSize: "0.72rem", fontWeight: 700, color: "#64748B", display: "block", marginBottom: 4 };

function statusText(s, group) {
  if (!s) return "";
  if (s.source === "settings" && s.ignored) return group === "b2" ? "Saved here, but not used until all five B2 settings are saved here" : "Saved here, but not used until the eShipper username and password are both saved here";
  const shown = s.display ? `: ${s.display}` : `, ending in ${s.ending}`;
  if (s.source === "settings") return `Saved here (encrypted)${shown}`;
  if (s.source === "env") return `From the server's environment${shown}`;
  if (s.source === "unreadable") return "Saved, but can't be read (the server's encryption key changed). Enter it again.";
  return "Not set";
}

export default function IntegrationsCard() {
  const [status, setStatus] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState({ type: "", text: "" });

  const load = async () => {
    const res = await adminFetch("/api/admin/integrations");
    const data = await res.json().catch(() => ({}));
    if (res.ok) setStatus(data);
    else setMsg({ type: "error", text: data.error || "Could not load the integration settings." });
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, []);

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const save = async (e) => {
    e.preventDefault();
    const changes = Object.fromEntries(Object.entries(form).filter(([, v]) => v !== ""));
    if (!Object.keys(changes).length) {
      setMsg({ type: "error", text: "Enter a value to save." });
      return;
    }
    setBusy("save");
    setMsg({ type: "", text: "" });
    try {
      const res = await adminFetch("/api/admin/integrations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(changes),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not save.");
      setStatus(data);
      setForm(EMPTY);
      setMsg({ type: "success", text: data.store === "local" ? "Saved on this computer only (not the live site)." : "Saved." });
    } catch (err) {
      setMsg({ type: "error", text: err.message });
    } finally {
      setBusy("");
    }
  };

  const clear = async (field, label) => {
    if (!window.confirm(`Clear the saved ${label}?`)) return;
    setBusy(`clear-${field}`);
    setMsg({ type: "", text: "" });
    try {
      const res = await adminFetch(`/api/admin/integrations?field=${encodeURIComponent(field)}`, { method: "DELETE" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not clear it.");
      setStatus(data);
      setMsg({ type: "success", text: `${label} cleared.` });
    } catch (err) {
      setMsg({ type: "error", text: err.message });
    } finally {
      setBusy("");
    }
  };

  // Signs in to eShipper once with the saved login (no quote, no shipment).
  const testLogin = async () => {
    setBusy("test");
    setMsg({ type: "", text: "" });
    try {
      const res = await adminFetch("/api/admin/integrations/eshipper-test", { method: "POST" });
      const data = await res.json().catch(() => ({}));
      setMsg({ type: data.ok ? "success" : "error", text: data.message || data.error || (data.ok ? "eShipper accepted the login." : "The test failed.") });
    } catch {
      setMsg({ type: "error", text: "The test could not be run." });
    } finally {
      setBusy("");
    }
  };

  // One read-only HeadBucket call with the B2 settings in use (nothing written).
  const testB2 = async () => {
    setBusy("b2test");
    setMsg({ type: "", text: "" });
    try {
      const res = await adminFetch("/api/admin/integrations/b2-test", { method: "POST" });
      const data = await res.json().catch(() => ({}));
      setMsg({ type: data.ok ? "success" : "error", text: data.message || data.error || (data.ok ? "Connected." : "The test failed.") });
    } catch {
      setMsg({ type: "error", text: "The test could not be run." });
    } finally {
      setBusy("");
    }
  };

  // "Live eShipper labels": turning it on is confirmed, because labels then cost real money.
  const setLiveLabels = async (on) => {
    if (on && !window.confirm("Turn on Live eShipper labels?\n\nFrom now on, Generate Label on an order creates a REAL eShipper shipment that eShipper charges your account for, and books a real pickup.")) return;
    setBusy("live");
    setMsg({ type: "", text: "" });
    try {
      const res = await adminFetch("/api/admin/integrations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ eshipperLiveLabels: on }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not save the switch.");
      setStatus(data);
      setMsg({ type: "success", text: on ? "Live eShipper labels are ON: Generate Label now creates real, billed shipments." : "Live eShipper labels are OFF: Generate Label runs in test mode." });
    } catch (err) {
      setMsg({ type: "error", text: err.message });
    } finally {
      setBusy("");
    }
  };

  // The test signs in with the login eShipper actually uses: both saved here, else the environment's.
  const eshipperReady = status?.eshipperLogin === "settings" || status?.eshipperLogin === "env";

  return (
    <section style={{ backgroundColor: "#FFFFFF", border: "1px solid #E2E8F0", borderRadius: 12, padding: "1.5rem", boxShadow: "0 1px 3px rgba(0,0,0,0.05)", display: "flex", flexDirection: "column", gap: "1rem" }}>
      <div>
        <h2 style={{ fontSize: "1.1rem", fontWeight: 800, margin: 0, display: "flex", alignItems: "center", gap: "0.5rem" }}>
          <Plug size={18} style={{ color: "#2563EB" }} /> Integrations
        </h2>
        <p style={{ fontSize: "0.8rem", color: "#64748B", margin: "0.25rem 0 0" }}>
          eShipper login for live courier rates (apparel and in-house print orders outside the local cities), and a Google Places API key for address
          suggestions on the cart. Saved encrypted on the server and never shown again; leave a box empty to keep what is saved. Without a Google key the cart
          shows the plain address boxes.
        </p>
      </div>

      {!status && !msg.text && <div style={{ fontSize: "0.85rem", color: "#64748B", display: "flex", alignItems: "center", gap: 6 }}><Loader2 size={14} className="animate-spin" /> Loading…</div>}

      {status && (
        <form onSubmit={save} style={{ display: "flex", flexDirection: "column", gap: "0.9rem" }} autoComplete="off">
          {FIELDS.map((f, idx) => {
            const s = status[f.key];
            const firstB2 = f.group === "b2" && FIELDS[idx - 1]?.group !== "b2";
            return (
              <div key={f.key}>
                {firstB2 && (
                  <div style={{ borderTop: "1px solid #E2E8F0", paddingTop: "0.8rem", marginBottom: "0.6rem" }}>
                    <div style={{ fontWeight: 800, fontSize: "0.9rem" }}>Backblaze B2 (customer uploads)</div>
                    <div style={{ fontSize: "0.74rem", color: "#64748B", marginTop: 2 }}>
                      Where customers&apos; artwork files are stored (a private bucket). Use an application key restricted to that one bucket. The Application Key is never shown again after saving.
                      {status.b2 === "invalid" ? " A B2 setting doesn't look right: uploads are off until it is fixed." : status.b2 === "none" ? " Not set up yet: customers are asked to email their files." : ""}
                    </div>
                  </div>
                )}
                <label style={labelStyle} htmlFor={`integration-${f.key}`}>{f.label}</label>
                <div style={{ display: "flex", gap: "0.5rem", alignItems: "center", flexWrap: "wrap" }}>
                  <input
                    id={`integration-${f.key}`}
                    className="input"
                    type={f.type}
                    value={form[f.key]}
                    onChange={set(f.key)}
                    placeholder={s?.configured ? "Leave empty to keep the saved value" : f.placeholder}
                    autoComplete={f.autoComplete}
                    maxLength={200}
                    spellCheck={false}
                    style={{ flex: "1 1 220px" }}
                  />
                  {s?.source === "settings" && (
                    <button type="button" className="btn btn-outline" onClick={() => clear(f.key, f.label)} disabled={Boolean(busy)} style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: "0.8rem" }}>
                      {busy === `clear-${f.key}` ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />} Clear
                    </button>
                  )}
                </div>
                <div style={{ fontSize: "0.72rem", marginTop: 4, color: s?.ignored ? "#B45309" : s?.configured ? "#166534" : s?.source === "unreadable" ? "#B91C1C" : "#64748B", display: "flex", alignItems: "center", gap: 4 }}>
                  {s?.configured ? <ShieldCheck size={12} /> : <KeyRound size={12} />} {statusText(s, f.group)}
                </div>
              </div>
            );
          })}

          <div style={{ border: `1px solid ${status.eshipperLiveLabels ? "#FCA5A5" : "#E2E8F0"}`, background: status.eshipperLiveLabels ? "#FEF2F2" : "#F8FAFC", borderRadius: 8, padding: "0.7rem 0.8rem", display: "flex", alignItems: "center", justifyContent: "space-between", gap: "0.75rem", flexWrap: "wrap" }}>
            <div style={{ flex: "1 1 260px" }}>
              <div style={{ fontWeight: 800, fontSize: "0.86rem", display: "flex", alignItems: "center", gap: 6, color: status.eshipperLiveLabels ? "#B91C1C" : "#0F172A" }}>
                {status.eshipperLiveLabels && <AlertTriangle size={14} />} Live eShipper labels: {status.eshipperLiveLabels ? "ON" : "OFF (test mode)"}
              </div>
              <div style={{ fontSize: "0.74rem", color: "#64748B", marginTop: 2 }}>
                {status.eshipperLiveLabels
                  ? "Generate Label on an order creates a real eShipper shipment (charged to your eShipper account) and books the pickup."
                  : "Generate Label on an order only shows what would be sent and saves a test record. No shipment, no charge, no pickup."}
                {status.store === "local" ? " On this computer the shipment records stay on this computer, but a live label is still a real eShipper shipment." : ""}
              </div>
            </div>
            <button type="button" className={status.eshipperLiveLabels ? "btn btn-outline" : "btn btn-primary"} onClick={() => setLiveLabels(!status.eshipperLiveLabels)} disabled={Boolean(busy)} style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: "0.8rem" }}>
              {busy === "live" && <Loader2 size={14} className="animate-spin" />} {status.eshipperLiveLabels ? "Turn off (test mode)" : "Turn on live labels"}
            </button>
          </div>

          {msg.text && (
            <div style={{ fontSize: "0.82rem", color: msg.type === "error" ? "#B91C1C" : "#166534" }}>{msg.text}</div>
          )}

          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "1rem", flexWrap: "wrap" }}>
            <span style={{ fontSize: "0.72rem", color: "#94A3B8" }}>
              {status.updatedAt ? `Last saved ${new Date(status.updatedAt).toLocaleString()}` : "Nothing saved here yet"}
              {status.store === "local" ? " · this computer only" : ""}
            </span>
            <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
              <button type="button" className="btn btn-outline" onClick={testB2} disabled={Boolean(busy) || !(status?.b2 === "settings" || status?.b2 === "env")} title="One read-only check that B2 accepts the key and can see the bucket; nothing is written" style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                {busy === "b2test" ? <Loader2 size={14} className="animate-spin" /> : <ShieldCheck size={14} />} Test B2 connection
              </button>
              <button type="button" className="btn btn-outline" onClick={testLogin} disabled={Boolean(busy) || !eshipperReady} title={eshipperReady ? `Signs in to eShipper once with the ${status?.eshipperLogin === "settings" ? "login saved here" : "server's environment login"}; no quote or shipment is made` : "Save the eShipper username and password first"} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                {busy === "test" ? <Loader2 size={14} className="animate-spin" /> : <ShieldCheck size={14} />} Test eShipper login
              </button>
              <button type="submit" className="btn btn-primary" disabled={Boolean(busy)} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                {busy === "save" ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />} {busy === "save" ? "Saving…" : "Save integrations"}
              </button>
            </div>
          </div>
        </form>
      )}
      {!status && msg.text && <div style={{ fontSize: "0.82rem", color: "#B91C1C" }}>{msg.text}</div>}
    </section>
  );
}
