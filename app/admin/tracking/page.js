"use client";
// Admin → Tracking: is Google Ads purchase tracking set up, a dry run of what a purchase sends,
// and the last 50 checkouts reported to Google Ads. Nothing here sends anything to Google.
// How it works: docs/conversion-tracking.md. Data: /api/admin/tracking (read only).
import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, ExternalLink, FlaskConical, Loader2, RefreshCw, Target } from "lucide-react";
import { adminFetch } from "@/lib/admin-fetch";
import { previewPurchaseEvents } from "@/lib/analytics";

const muted = { color: "hsl(var(--muted-hsl))" };
const card = { background: "white", border: "1px solid hsl(var(--border-hsl))", borderRadius: "12px", padding: "1.1rem 1.25rem", marginBottom: "1rem" };
const th = { padding: "0.45rem 0.6rem", fontSize: "0.7rem", textTransform: "uppercase", letterSpacing: "0.04em", textAlign: "left", borderBottom: "1px solid hsl(var(--border-hsl))", ...muted };
const td = { padding: "0.45rem 0.6rem", fontSize: "0.82rem", borderBottom: "1px solid hsl(var(--border-hsl) / 0.6)" };
const pre = { background: "#0F172A", color: "#E2E8F0", borderRadius: "8px", padding: "0.75rem", fontSize: "0.75rem", overflowX: "auto", whiteSpace: "pre-wrap", wordBreak: "break-word" };
const money = (n, c = "CAD") => `$${(Number(n) || 0).toFixed(2)} ${c}`;

function Check({ ok, warn = false, label, children }) {
  const color = ok ? "#047857" : warn ? "#B45309" : "#B91C1C";
  const Icon = ok ? CheckCircle2 : AlertTriangle;
  return (
    <div style={{ display: "flex", gap: "0.6rem", alignItems: "flex-start", padding: "0.5rem 0" }}>
      <Icon size={18} style={{ color, flexShrink: 0, marginTop: 1 }} />
      <div>
        <div style={{ fontWeight: 700, color: ok ? "inherit" : color }}>{label}</div>
        <div style={{ fontSize: "0.82rem", ...muted }}>{children}</div>
      </div>
    </div>
  );
}

export default function TrackingAdminPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [sim, setSim] = useState(null);
  const [simLoading, setSimLoading] = useState(false);

  const load = useCallback(async (simulate = false) => {
    if (simulate) setSimLoading(true); else setLoading(true);
    setError("");
    try {
      const res = await adminFetch(`/api/admin/tracking${simulate ? "?simulate=1" : ""}`);
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Could not load the tracking status.");
      setData(json);
      if (simulate && json.simulation) {
        const s = json.simulation;
        // The exact builder the order confirmation page uses, on the made-up order. Not sent.
        const events = previewPurchaseEvents(
          { ...(s.payload || {}), report: s.wouldReport, purchase: s.wouldSendPurchase },
          s.orders,
          s.orders[0]?.adAttribution || null,
        );
        setSim({ ...s, events });
      }
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
      setSimLoading(false);
    }
  }, []);

  useEffect(() => {
    // Load once on open (the request is async; state is set after it answers).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load(false);
  }, [load]);

  const st = data?.status;
  return (
    <div style={{ maxWidth: 1000 }}>
      <div style={{ display: "flex", alignItems: "center", gap: "0.75rem", marginBottom: "1rem", flexWrap: "wrap" }}>
        <Target size={24} />
        <h1 style={{ fontSize: "1.5rem", margin: 0, flex: 1 }}>Conversion Tracking</h1>
        <button type="button" className="btn btn-outline" onClick={() => load(false)} disabled={loading}>
          {loading ? <Loader2 size={16} className="animate-spin" /> : <RefreshCw size={16} />} Refresh
        </button>
      </div>
      {error && <div style={{ ...card, borderColor: "#FCA5A5", background: "#FEF2F2", color: "#B91C1C" }}>{error}</div>}

      <section style={card}>
        <h2 style={{ fontSize: "1.05rem", marginTop: 0 }}>Status</h2>
        {!st ? <p style={muted}>Loading...</p> : (
          <>
            <Check ok={!st.adsIdInvalid} label={`Google Ads account: ${st.adsId}`}>
              {st.adsIdInvalid
                ? "GOOGLE_ADS_ID is set but is not a valid AW-… id, so the default account id is used."
                : st.adsIdFromEnv ? "From GOOGLE_ADS_ID." : "Default id (GOOGLE_ADS_ID is not set, which is fine)."}
            </Check>
            {st.labelSet ? (
              <Check ok label="Purchase conversion label: set">
                Paid orders are reported to <code>{st.sendTo}</code> once each, with the order value (products after discounts, no tax or shipping).
              </Check>
            ) : (
              <div style={{ border: "2px solid #DC2626", background: "#FEF2F2", borderRadius: 10, padding: "0.75rem 0.9rem", margin: "0.4rem 0" }}>
                <div style={{ display: "flex", gap: "0.5rem", alignItems: "center", color: "#B91C1C", fontWeight: 800 }}>
                  <AlertTriangle size={18} /> Purchase conversion label: {st.labelInvalid ? "INVALID" : "MISSING"}
                </div>
                <p style={{ margin: "0.4rem 0 0", fontSize: "0.85rem", color: "#7F1D1D" }}>
                  Google Ads receives NO purchase conversions from this site until GOOGLE_ADS_PURCHASE_LABEL is set in the
                  server settings (Vercel) and the site is redeployed. See docs/conversion-tracking.md.
                </p>
              </div>
            )}
            <Check ok label={`Google tags loaded once: ${st.tagsLoaded.join(" and ")}`}>
              One gtag.js loader. {st.merchantTagId} is the Merchant Center Google tag (gets the &quot;purchase&quot; event).
            </Check>
            <Check ok label="Old thank-you page retired">
              {st.oldThankYouPage}. Set the old &quot;page view&quot; conversion in Google Ads to Secondary.
            </Check>
          </>
        )}
      </section>

      <section style={card}>
        <h2 style={{ fontSize: "1.05rem", marginTop: 0 }}>Test without sending anything</h2>
        <p style={{ fontSize: "0.88rem", ...muted }}>
          Test mode is for one browser tab: Google tags and Clarity are not loaded at all, and a panel lists every event
          the site would send. A real or test order confirmed in test mode is checked as a dry run: nothing is marked and nothing is sent.
        </p>
        <div style={{ display: "flex", gap: "0.6rem", flexWrap: "wrap" }}>
          <a className="btn btn-outline" href="/?tracking_test=1" target="_blank" rel="noopener">
            <ExternalLink size={16} /> Open the site in test mode
          </a>
          <button type="button" className="btn btn-primary" onClick={() => load(true)} disabled={simLoading}>
            {simLoading ? <Loader2 size={16} className="animate-spin" /> : <FlaskConical size={16} />} Simulate a purchase (dry run)
          </button>
        </div>
        {sim && (
          <div style={{ marginTop: "1rem" }}>
            <p style={{ fontSize: "0.88rem" }}>
              Made-up order <strong>{sim.payload?.transactionId}</strong>: print part $100 + apparel part $50, 10% off ($15), $12 shipping, Ontario HST.
              Expected value <strong>$135.00</strong> (products after discounts, no tax or shipping).
            </p>
            <p style={{ fontSize: "0.88rem", fontWeight: 700, color: sim.wouldReport ? "#047857" : "#B91C1C" }}>
              {sim.wouldReport ? "A real order like this WOULD be reported to Google Ads." : "A real order like this would NOT be reported to Google Ads:"}
            </p>
            {!sim.wouldReport && <ul style={{ fontSize: "0.85rem", color: "#7F1D1D" }}>{sim.reasons.map((r) => <li key={r}>{r}</li>)}</ul>}
            <div style={{ fontSize: "0.8rem", fontWeight: 700, margin: "0.5rem 0 0.25rem" }}>Events the browser would send (not sent):</div>
            {sim.events.length === 0
              ? <p style={muted}>None.</p>
              : sim.events.map(([name, params]) => (
                <div key={name} style={{ marginBottom: "0.5rem" }}>
                  <code style={{ fontWeight: 700 }}>gtag(&quot;event&quot;, &quot;{name}&quot;, …)</code>
                  <pre style={pre}>{JSON.stringify(params, null, 2)}</pre>
                </div>
              ))}
          </div>
        )}
      </section>

      <section style={card}>
        <h2 style={{ fontSize: "1.05rem", marginTop: 0 }}>Last 50 purchases reported to Google Ads</h2>
        {data?.conversionsError && <p style={{ color: "#B91C1C" }}>{data.conversionsError}</p>}
        {data && !data.conversions.length && !data.conversionsError && <p style={muted}>None yet.</p>}
        {data?.conversions?.length > 0 && (
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead>
                <tr><th style={th}>Time</th><th style={th}>Order</th><th style={{ ...th, textAlign: "right" }}>Value</th><th style={th}>Had gclid</th><th style={th}>Ad click</th></tr>
              </thead>
              <tbody>
                {data.conversions.map((c) => (
                  <tr key={c.id}>
                    <td style={td}>{c.createdAt ? new Date(c.createdAt).toLocaleString("en-CA", { timeZone: "America/Toronto" }) : "-"}</td>
                    <td style={{ ...td, fontFamily: "monospace" }}>{c.orderCode || c.id}</td>
                    <td style={{ ...td, textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{money(c.value, c.currency)}</td>
                    <td style={td}>{c.hadGclid ? "Yes" : "No"}</td>
                    <td style={td}>{c.hadAdClick ? "Yes" : "No"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
