"use client";

// Admin → Settings: shipping for apparel and in-house print carts (SinaLite print carts keep
// SinaLite's own rates). Local cities get the shipping classes set further down this page (Custom
// Products / Custom Apparel shipping classes); everywhere else gets live eShipper rates (cheapest +
// fastest) with a markup. Saved by app/api/admin/shipping-zones.
import { useEffect, useState } from "react";
import { Loader2, Save, Truck } from "lucide-react";
import { adminFetch } from "@/lib/admin-fetch";
import { localFsasFor } from "@/lib/local-fsa";

const toForm = (s) => ({
  localCities: (s.localCities || []).join("\n"),
  small: String(s.boxLimitsKg?.small ?? ""),
  medium: String(s.boxLimitsKg?.medium ?? ""),
  large: String(s.boxLimitsKg?.large ?? ""),
  markupPercent: String(s.markupPercent ?? ""),
  localCourierCost: String(s.localCourierCost ?? ""),
});

const labelStyle = { fontSize: "0.72rem", fontWeight: 700, color: "#64748B", display: "block", marginBottom: 4 };

export default function ShippingZonesCard() {
  const [form, setForm] = useState(null);
  const [info, setInfo] = useState(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState({ type: "", text: "" });

  const load = async () => {
    const res = await adminFetch("/api/admin/shipping-zones");
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setMsg({ type: "error", text: data.error || "Could not load the shipping settings." });
      return;
    }
    setForm(toForm(data.settings));
    setInfo({ eshipperConfigured: Boolean(data.eshipperConfigured), store: data.store, updatedAt: data.settings?.updatedAt || null, defaults: data.defaults });
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, []);

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    setMsg({ type: "", text: "" });
    try {
      const res = await adminFetch("/api/admin/shipping-zones", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          localCities: form.localCities,
          boxLimitsKg: { small: form.small, medium: form.medium, large: form.large },
          markupPercent: form.markupPercent,
          localCourierCost: form.localCourierCost,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not save.");
      setForm(toForm(data.settings));
      setInfo((i) => ({ ...i, updatedAt: data.settings?.updatedAt || null }));
      setMsg({ type: "success", text: data.store === "local" ? "Saved on this computer only (not the live site)." : "Saved." });
    } catch (err) {
      setMsg({ type: "error", text: err.message });
    } finally {
      setBusy(false);
    }
  };

  const cityLines = form ? form.localCities.split(/\r?\n/).filter((l) => l.trim()) : [];
  const cityCount = cityLines.length;
  // Which postal-code areas count as local for these cities (lib/local-fsa.js), shown read-only.
  const localArea = localFsasFor(cityLines);

  return (
    <section style={{ backgroundColor: "#FFFFFF", border: "1px solid #E2E8F0", borderRadius: 12, padding: "1.5rem", boxShadow: "0 1px 3px rgba(0,0,0,0.05)", display: "flex", flexDirection: "column", gap: "1rem" }}>
      <div>
        <h2 style={{ fontSize: "1.1rem", fontWeight: 800, margin: 0, display: "flex", alignItems: "center", gap: "0.5rem" }}>
          <Truck size={18} style={{ color: "#2563EB" }} /> Local delivery &amp; live rates
        </h2>
        <p style={{ fontSize: "0.8rem", color: "#64748B", margin: "0.25rem 0 0" }}>
          For apparel and in-house print orders. Carts with a SinaLite print product keep SinaLite&apos;s own rates; store pickup is unchanged.
          Ontario addresses whose postal code is in a local city&apos;s area (its first three characters, listed under the cities) get the shipping classes below (Custom Products Shipping Classes for in-house print,
          Custom Apparel Shipping Classes for apparel; a cart with both uses the Custom Products classes when any is active). Everywhere else gets two live eShipper
          rates (the cheapest and the fastest), each the courier&apos;s price before tax plus the markup.
        </p>
      </div>

      {info && (
        <div style={{ fontSize: "0.8rem", padding: "0.6rem 0.8rem", borderRadius: 8, backgroundColor: info.eshipperConfigured ? "#F0FDF4" : "#FEF2F2", color: info.eshipperConfigured ? "#166534" : "#991B1B", border: `1px solid ${info.eshipperConfigured ? "#BBF7D0" : "#FECACA"}` }}>
          eShipper account: {info.eshipperConfigured
            ? "login saved (Integrations card below, or the server's environment)."
            : "not set up. Add the eShipper username and password in the Integrations card below; until then, customers outside the local cities can't get a shipping rate for apparel / in-house print (they can still choose pickup)."}
        </div>
      )}

      {!form && !msg.text && <div style={{ fontSize: "0.85rem", color: "#64748B", display: "flex", alignItems: "center", gap: 6 }}><Loader2 size={14} className="animate-spin" /> Loading…</div>}

      {form && (
        <form onSubmit={save} style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: "0.75rem" }}>
            <div>
              <label style={labelStyle}>Live rate markup (%)</label>
              <input className="input" type="number" min="0" max="100" step="0.1" value={form.markupPercent} onChange={set("markupPercent")} required />
            </div>
            <div>
              <label style={labelStyle}>Local courier cost per delivery ($)</label>
              <input className="input" type="number" min="0" max="500" step="0.01" value={form.localCourierCost} onChange={set("localCourierCost")} placeholder="7.00" />
              <span style={{ fontSize: "0.7rem", color: "#94A3B8" }}>Your cost, for order profit only (never shown to customers).</span>
            </div>
          </div>

          <div>
            <label style={labelStyle}>Box weight limits (kg): the cart goes in the smallest box its total weight fits</label>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: "0.75rem" }}>
              <div>
                <span style={{ fontSize: "0.72rem", color: "#64748B" }}>Small 12 x 9 x 3 in</span>
                <input className="input" type="number" min="0.1" max="70" step="0.1" value={form.small} onChange={set("small")} required />
              </div>
              <div>
                <span style={{ fontSize: "0.72rem", color: "#64748B" }}>Medium 12 x 9 x 9 in</span>
                <input className="input" type="number" min="0.1" max="70" step="0.1" value={form.medium} onChange={set("medium")} required />
              </div>
              <div>
                <span style={{ fontSize: "0.72rem", color: "#64748B" }}>Large 12 x 18 x 9 in</span>
                <input className="input" type="number" min="0.1" max="70" step="0.1" value={form.large} onChange={set("large")} required />
              </div>
            </div>
            <p style={{ fontSize: "0.72rem", color: "#64748B", margin: "0.35rem 0 0" }}>
              Heavier than the large limit: several large boxes, weight split evenly (32 boxes at most).
            </p>
          </div>

          <div>
            <label style={labelStyle}>Local cities ({cityCount}), one per line</label>
            <textarea className="input" rows={10} value={form.localCities} onChange={set("localCities")} style={{ fontFamily: "inherit", resize: "vertical" }} />
            <p style={{ fontSize: "0.72rem", color: "#64748B", margin: "0.35rem 0 0" }}>
              Local is decided by the customer&apos;s postal code, not the city they type: an address counts as local when the first three characters of its postal code belong to one of these cities. A city typed with a postal code from somewhere else (e.g. &quot;Toronto&quot; with a Windsor N9A code) gets live rates. Rural codes (a 0 as the second character, e.g. N0B, L0R) cover many villages, so they only count when the customer also types one of these cities (or one of its own villages, e.g. Binbrook for Hamilton): Elora with N0B gets live rates.
            </p>
            <div style={{ fontSize: "0.72rem", color: "#334155", margin: "0.5rem 0 0", padding: "0.5rem 0.65rem", backgroundColor: "#F8FAFC", border: "1px solid #E2E8F0", borderRadius: 8 }}>
              <strong>Local postal codes ({localArea.fsas.length}):</strong>{" "}
              {localArea.fsas.length ? localArea.fsas.map((f) => (f.length === 1 ? `every ${f} code` : f)).join(", ") : "none"}
              {localArea.unmapped.length > 0 && (
                <div style={{ color: "#B45309", marginTop: 4 }}>
                  No postal codes known for: {localArea.unmapped.join(", ")}. Addresses there get live rates until the city is added to lib/local-fsa.js (ask your developer).
                </div>
              )}
            </div>
          </div>

          {msg.text && (
            <div style={{ fontSize: "0.82rem", color: msg.type === "error" ? "#B91C1C" : "#166534" }}>{msg.text}</div>
          )}

          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "1rem", flexWrap: "wrap" }}>
            <span style={{ fontSize: "0.72rem", color: "#94A3B8" }}>
              {info?.updatedAt ? `Last saved ${new Date(info.updatedAt).toLocaleString()}` : "Using the default settings (not saved yet)"}
              {info?.store === "local" ? " · this computer only" : ""}
            </span>
            <button type="submit" className="btn btn-primary" disabled={busy} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
              {busy ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />} {busy ? "Saving…" : "Save shipping settings"}
            </button>
          </div>
        </form>
      )}
      {!form && msg.text && <div style={{ fontSize: "0.82rem", color: "#B91C1C" }}>{msg.text}</div>}
    </section>
  );
}
