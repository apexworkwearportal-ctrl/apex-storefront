"use client";

// Admin → Settings → Sales tax: the rate for each province, the collect switches for BC PST,
// Manitoba RST, Quebec QST and Saskatchewan PST, and Apex's tax registration numbers. Saved by
// app/api/admin/tax-settings (checked strictly by lib/tax-admin.js). Checkout, the cart, emails and
// the footer use these within a minute of saving.
import { useEffect, useState } from "react";
import { Landmark, Loader2, RotateCcw, Save } from "lucide-react";
import { adminFetch } from "@/lib/admin-fetch";
import { DEFAULT_PROVINCE_TAX, PROVINCE_CODES } from "@/lib/tax";
import { REGISTRATION_FIELDS } from "@/lib/tax-admin";

const labelStyle = { fontSize: "0.72rem", fontWeight: 700, color: "#64748B", display: "block", marginBottom: 4 };
const cell = { padding: "0.4rem 0.5rem", borderBottom: "1px solid #F1F5F9", fontSize: "0.82rem", verticalAlign: "middle" };

export default function TaxSettingsCard() {
  const [form, setForm] = useState(null);
  const [info, setInfo] = useState(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState({ type: "", text: "" });

  const take = (data) => {
    setForm(data.form);
    setInfo({ official: data.official, store: data.store, updatedAt: data.updatedAt, updatedBy: data.updatedBy, hasDocument: data.hasDocument, ratesVersion: data.effective?.ratesVersion });
  };

  useEffect(() => {
    let alive = true;
    (async () => {
      const res = await adminFetch("/api/admin/tax-settings");
      const data = await res.json().catch(() => ({}));
      if (!alive) return;
      if (!res.ok) setMsg({ type: "error", text: data.error || "Could not load the tax settings." });
      else take(data);
    })();
    return () => { alive = false; };
  }, []);

  const setRate = (code) => (e) => setForm((f) => ({ ...f, provinces: { ...f.provinces, [code]: { ...f.provinces[code], ratePercent: e.target.value } } }));
  const setCollect = (code) => (e) => setForm((f) => ({ ...f, provinces: { ...f.provinces, [code]: { ...f.provinces[code], collect: e.target.checked } } }));
  const setReg = (key) => (e) => setForm((f) => ({ ...f, registration: { ...f.registration, [key]: e.target.value } }));

  const resetRates = () => {
    if (!info?.official) return;
    // Keeps the registration numbers typed here; nothing is saved until "Save tax settings".
    setForm((f) => ({ ...info.official, registration: f.registration }));
    setMsg({ type: "info", text: "Official rates filled in. Press Save tax settings to use them." });
  };

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    setMsg({ type: "", text: "" });
    try {
      const res = await adminFetch("/api/admin/tax-settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not save.");
      take(data);
      setMsg({ type: "success", text: data.store === "local" ? "Saved on this computer only (not the live site)." : "Saved. Checkout uses the new settings within a minute." });
    } catch (err) {
      setMsg({ type: "error", text: err.message });
    } finally {
      setBusy(false);
    }
  };

  const official = (code) => {
    const d = DEFAULT_PROVINCE_TAX[code];
    if (d.kind === "hst") return `HST ${d.hstRate / 1000}%`;
    if (d.kind === "gst+") return `GST + ${d.provincialCode} ${d.provincialRate / 1000}%`;
    return "GST only";
  };

  return (
    <section style={{ backgroundColor: "#FFFFFF", border: "1px solid #E2E8F0", borderRadius: 12, padding: "1.5rem", boxShadow: "0 1px 3px rgba(0,0,0,0.05)", display: "flex", flexDirection: "column", gap: "1rem" }}>
      <div>
        <h2 style={{ fontSize: "1.1rem", fontWeight: 800, margin: 0, display: "flex", alignItems: "center", gap: "0.5rem" }}>
          <Landmark size={18} style={{ color: "#2563EB" }} /> Sales tax
        </h2>
        <p style={{ fontSize: "0.8rem", color: "#64748B", margin: "0.25rem 0 0" }}>
          Tax is charged by the shipping province (store pickup is Ontario) on the products after any discount plus shipping.
          Each line is saved on the order. Rates are percentages from 0 to 20 with up to 3 decimals (Quebec QST is 9.975).
          Turning a provincial tax off charges only the GST in that province. HST provinces have no switch.
          Changes apply to new checkouts only; past orders keep the tax they were charged.
        </p>
      </div>

      {info && (
        <div style={{ fontSize: "0.78rem", color: "#475569" }}>
          {info.hasDocument
            ? <>Last saved {info.updatedAt ? new Date(info.updatedAt).toLocaleString("en-CA", { timeZone: "America/Toronto" }) : "(unknown time)"}{info.updatedBy ? ` by ${info.updatedBy}` : ""}. Rates version: {info.ratesVersion}.</>
            : <>Using the official rates built into the site (never saved here). Rates version: {info.ratesVersion}.</>}
          {info.store === "local" && <span style={{ color: "#B45309" }}> On this computer, saving writes a local file only, never the live site.</span>}
        </div>
      )}

      {!form && !msg.text && <div style={{ fontSize: "0.85rem", color: "#64748B", display: "flex", alignItems: "center", gap: 6 }}><Loader2 size={14} className="animate-spin" /> Loading…</div>}

      {form && (
        <form onSubmit={save} style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
          <div style={{ maxWidth: 220 }}>
            <label style={labelStyle}>Federal GST rate (%)</label>
            <input className="input" inputMode="decimal" value={form.gstRatePercent} onChange={(e) => setForm((f) => ({ ...f, gstRatePercent: e.target.value }))} required />
          </div>

          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 520 }}>
              <thead>
                <tr style={{ textAlign: "left", fontSize: "0.7rem", textTransform: "uppercase", color: "#64748B" }}>
                  <th style={cell}>Province / territory</th>
                  <th style={cell}>Official</th>
                  <th style={cell}>Rate (%)</th>
                  <th style={cell}>Collect provincial tax</th>
                </tr>
              </thead>
              <tbody>
                {PROVINCE_CODES.map((code) => {
                  const d = DEFAULT_PROVINCE_TAX[code];
                  const p = form.provinces[code];
                  return (
                    <tr key={code}>
                      <td style={cell}><strong>{code}</strong> {d.name}</td>
                      <td style={{ ...cell, color: "#64748B" }}>{official(code)}</td>
                      <td style={cell}>
                        {d.kind === "gst" ? <span style={{ color: "#64748B" }}>GST only</span> : (
                          <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                            <span style={{ fontSize: "0.75rem", color: "#64748B", width: 34 }}>{d.kind === "hst" ? "HST" : d.provincialCode}</span>
                            <input className="input" inputMode="decimal" style={{ width: 90 }} value={p?.ratePercent ?? ""} onChange={setRate(code)} required aria-label={`${d.name} rate`} />
                          </span>
                        )}
                      </td>
                      <td style={cell}>
                        {d.kind === "gst+" ? (
                          <label style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                            <input type="checkbox" checked={p?.collect !== false} onChange={setCollect(code)} /> {p?.collect !== false ? `Collect ${d.provincialCode}` : "Off: GST only"}
                          </label>
                        ) : <span style={{ color: "#94A3B8" }}>—</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div>
            <h3 style={{ fontSize: "0.9rem", fontWeight: 800, margin: "0 0 0.25rem" }}>Registration numbers</h3>
            <p style={{ fontSize: "0.75rem", color: "#64748B", margin: "0 0 0.5rem" }}>
              The GST/HST number is shown in the site footer, on order emails and on the Stripe payment page.
              A provincial number is shown on an order&apos;s email only when that tax was charged. Leave blank if not registered.
            </p>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "0.75rem" }}>
              {REGISTRATION_FIELDS.map((f) => (
                <div key={f.key}>
                  <label style={labelStyle}>{f.label}</label>
                  <input className="input" value={form.registration?.[f.key] || ""} onChange={setReg(f.key)} placeholder={f.example} />
                </div>
              ))}
            </div>
          </div>

          {msg.text && (
            <div style={{ fontSize: "0.82rem", fontWeight: 600, color: msg.type === "error" ? "#B91C1C" : msg.type === "success" ? "#15803D" : "#1D4ED8" }}>{msg.text}</div>
          )}

          <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap", justifyContent: "flex-end" }}>
            <button type="button" className="btn btn-outline" onClick={resetRates} disabled={busy} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
              <RotateCcw size={16} /> Reset to official rates
            </button>
            <button type="submit" className="btn btn-primary" disabled={busy} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
              {busy ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />} {busy ? "Saving…" : "Save tax settings"}
            </button>
          </div>
        </form>
      )}

      {!form && msg.text && <div style={{ fontSize: "0.82rem", fontWeight: 600, color: "#B91C1C" }}>{msg.text}</div>}
    </section>
  );
}
