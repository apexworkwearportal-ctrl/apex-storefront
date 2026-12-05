"use client";

// Live Merchant Center status (read-only from Google): every item's approval, issues, clicks,
// Google's price suggestions, and which website product it belongs to.
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AlertTriangle, CheckCircle2, ChevronDown, ChevronRight, Clock, ExternalLink, Link2, Loader2, RefreshCw, TrendingUp, XCircle } from "lucide-react";
import { adminFetch } from "@/lib/admin-fetch";

const card = { background: "#fff", border: "1px solid #E2E8F0", borderRadius: 12, padding: "1rem 1.1rem", display: "flex", flexDirection: "column", gap: "0.75rem" };
const hint = { fontSize: "0.82rem", color: "#64748B", margin: 0, lineHeight: 1.5 };
const SOURCE_LABEL = { ss: "S&S apparel", print: "Print", apparel: "Apparel Catalog" };
const STATUS = {
  approved: { label: "Approved", color: "#166534", bg: "#DCFCE7", Icon: CheckCircle2 },
  pending: { label: "Pending", color: "#92400E", bg: "#FEF3C7", Icon: Clock },
  disapproved: { label: "Disapproved", color: "#991B1B", bg: "#FEE2E2", Icon: XCircle },
  not_listed: { label: "Not showing", color: "#475569", bg: "#F1F5F9", Icon: AlertTriangle },
};
const SEVERITY = { DISAPPROVED: "#991B1B", DEMOTED: "#B45309", NOT_IMPACTED: "#64748B" };
const editHref = (m) => (!m ? null : m.source === "print" ? `/admin/products/${m.productId}` : m.source === "apparel" ? `/admin/apparel/${m.productId}` : "/admin/apparel/ss");
const money = (n, c) => (n === null || n === undefined ? "—" : `$${Number(n).toFixed(2)}${c && c !== "CAD" ? ` ${c}` : ""}`);
const pct = (f) => (f === null || f === undefined ? "" : `${f > 0 ? "+" : ""}${Math.round(f * 100)}%`);
const num = (n) => (n === null || n === undefined ? "—" : Number(n).toLocaleString("en-CA"));

function Badge({ status }) {
  const s = STATUS[status] || STATUS.not_listed;
  return (
    <span style={{ display: "inline-flex", gap: 4, alignItems: "center", fontSize: "0.75rem", fontWeight: 700, padding: "0.15rem 0.5rem", borderRadius: 99, background: s.bg, color: s.color, whiteSpace: "nowrap" }}>
      <s.Icon size={12} /> {s.label}
    </span>
  );
}

function Tile({ label, value, sub, color }) {
  return (
    <div style={{ border: "1px solid #E2E8F0", borderRadius: 10, padding: "0.65rem 0.8rem", minWidth: 120 }}>
      <div style={{ fontSize: "0.72rem", fontWeight: 700, color: "#64748B", textTransform: "uppercase" }}>{label}</div>
      <div style={{ fontSize: "1.35rem", fontWeight: 900, color: color || "#0F172A" }}>{value}</div>
      {sub && <div style={{ fontSize: "0.72rem", color: "#94A3B8" }}>{sub}</div>}
    </div>
  );
}

export default function MerchantLiveStatus() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState("");
  const [linking, setLinking] = useState("");
  const [note, setNote] = useState("");

  const load = useCallback(async (refresh) => {
    setLoading(true);
    setError("");
    try {
      const res = await adminFetch(`/api/admin/merchant/status${refresh ? "?refresh=1" : ""}`);
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Could not load Merchant Center.");
      setData(json);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  const linkAll = async () => {
    setLinking("__all");
    setNote("");
    try {
      const res = await adminFetch("/api/admin/merchant/status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "linkAll" }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Could not link.");
      setNote(`Linked ${json.linked} product${json.linked === 1 ? "" : "s"} to their Merchant Center listings.`);
      await load(true);
    } catch (e) {
      setError(e.message);
    } finally {
      setLinking("");
    }
  };


  useEffect(() => {
    Promise.resolve().then(() => load(false));
  }, [load]);

  const link = async (it) => {
    setLinking(it.offerId);
    try {
      const res = await adminFetch("/api/admin/merchant/status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "useId", source: it.match.source, productId: it.match.productId, offerId: it.offerId, price: it.price }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Could not link.");
      await load(true);
    } catch (e) {
      setError(e.message);
    } finally {
      setLinking("");
    }
  };

  const items = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (data?.items || []).filter((i) => {
      if (q && !`${i.title} ${i.offerId}`.toLowerCase().includes(q)) return false;
      switch (filter) {
        case "disapproved": return i.status === "disapproved";
        case "pending": return i.status === "pending";
        case "issues": return i.issues.length > 0;
        case "price": return Boolean(i.insight?.suggestedPrice);
        case "unlinked": return i.needsLink || !i.match;
        case "clicks": return (i.clicks || 0) > 0;
        default: return true;
      }
    }).sort((a, b) => (b.clicks || 0) - (a.clicks || 0) || (b.impressions || 0) - (a.impressions || 0));
  }, [data, filter, search]);

  if (!data && loading) return <section style={card}><Loader2 className="animate-spin" size={18} /></section>;
  if (data && !data.connected) {
    return (
      <section style={card}>
        <h2 style={{ fontSize: "1.05rem", fontWeight: 800, margin: 0 }}>Live status from Merchant Center</h2>
        <p style={hint}>
          {data.reason || "Not connected."} Upload the Google key in <Link href="/admin/settings" style={{ color: "#1D4ED8" }}>Admin → Settings</Link> to see
          each product&apos;s approval, issues, clicks and price suggestions here.
        </p>
      </section>
    );
  }

  const s = data?.summary;
  const filters = s ? [
    ["all", `All (${s.total})`], ["disapproved", `Disapproved (${s.disapproved})`], ["pending", `Pending (${s.pending})`],
    ["issues", `With issues (${s.withIssues})`], ["price", `Price tips (${s.priceTips})`], ["clicks", "Getting clicks"],
    ["unlinked", `Not linked (${s.needsLink})`],
  ] : [];

  return (
    <section style={card}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.5rem", flexWrap: "wrap" }}>
        <div>
          <h2 style={{ fontSize: "1.05rem", fontWeight: 800, margin: 0 }}>Live status from Merchant Center</h2>
          {data?.fetchedAt && <p style={hint}>Account {data.merchantId} · updated {new Date(data.fetchedAt).toLocaleString("en-CA")} · clicks for {data.period?.from} to {data.period?.to}</p>}
        </div>
        <button type="button" className="btn btn-secondary" onClick={() => load(true)} disabled={loading} style={{ padding: "0.35rem 0.6rem", fontSize: "0.8rem", display: "inline-flex", gap: 4, alignItems: "center" }}>
          {loading ? <Loader2 size={13} className="animate-spin" /> : <RefreshCw size={13} />} Refresh
        </button>
      </div>

      {(error || data?.error) && <div role="alert" style={{ fontSize: "0.85rem", padding: "0.6rem 0.8rem", borderRadius: 8, background: "#FEF2F2", color: "#991B1B" }}>{error || data.error}</div>}
      {data?.errors && Object.keys(data.errors).filter((k) => k !== "products").length > 0 && (
        <details style={{ fontSize: "0.8rem", color: "#92400E" }}>
          <summary style={{ cursor: "pointer" }}>Some details couldn&apos;t be loaded</summary>
          <ul style={{ margin: "0.35rem 0 0", paddingLeft: "1.1rem" }}>
            {Object.entries(data.errors).filter(([k]) => k !== "products").map(([k, v]) => <li key={k}><strong>{k}</strong>: {v}</li>)}
          </ul>
        </details>
      )}

      {s && (
        <>
          <div style={{ display: "flex", gap: "0.6rem", flexWrap: "wrap" }}>
            <Tile label="In Merchant Center" value={num(s.total)} />
            <Tile label="Approved" value={num(s.approved)} color="#166534" />
            <Tile label="Pending" value={num(s.pending)} color="#92400E" />
            <Tile label="Disapproved" value={num(s.disapproved)} color="#991B1B" sub={s.demoted ? `${s.demoted} demoted` : ""} />
            <Tile label="Clicks (30 days)" value={num(s.clicks)} sub={`${num(s.impressions)} impressions`} />
            <Tile label="Price tips" value={num(s.priceTips)} sub="Google suggests a price" />
            {s.notInGoogle > 0 && <Tile label="Not in Google yet" value={num(s.notInGoogle)} sub="website feed items" />}
          </div>
          <div style={{ display: "flex", gap: "0.75rem", alignItems: "center", flexWrap: "wrap", background: s.needsLink ? "#EFF6FF" : "#F0FDF4", border: `1px solid ${s.needsLink ? "#BFDBFE" : "#BBF7D0"}`, borderRadius: 10, padding: "0.6rem 0.8rem" }}>
            <span style={{ fontSize: "0.85rem", color: "#1E293B" }}>
              <strong>{num(s.linked)}</strong> of {num(s.total)} Google items are matched to products on this website (by SKU, feed or page link).
              {s.needsLink ? <> <strong>{num(s.needsLink)}</strong> still need linking (saves the item ID and Google&apos;s price in each product&apos;s Google Merchant tab).</> : " All linked."}
            </span>
            {s.needsLink > 0 && (
              <button type="button" className="btn btn-primary" disabled={Boolean(linking)} onClick={linkAll} style={{ padding: "0.35rem 0.75rem", fontSize: "0.82rem", display: "inline-flex", gap: 4, alignItems: "center" }}>
                {linking === "__all" ? <Loader2 size={13} className="animate-spin" /> : <Link2 size={13} />} Link all {num(s.needsLink)}
              </button>
            )}
            {note && <span role="status" style={{ fontSize: "0.82rem", color: "#166534" }}>{note}</span>}
          </div>
          {data.dataSources?.length > 0 && (
            <p style={hint}><strong>Data sources:</strong> {data.dataSources.map((d) => `${d.name} (${d.type}${d.input ? `, ${d.input.toLowerCase()}` : ""})`).join(" · ")}</p>
          )}

          <div style={{ display: "flex", gap: "0.4rem", flexWrap: "wrap", alignItems: "center" }}>
            {filters.map(([k, l]) => (
              <button key={k} type="button" onClick={() => setFilter(k)} style={{ fontSize: "0.78rem", padding: "0.3rem 0.65rem", borderRadius: 99, border: "1px solid #CBD5E1", background: filter === k ? "#1D4ED8" : "#fff", color: filter === k ? "#fff" : "#334155", cursor: "pointer" }}>{l}</button>
            ))}
            <input className="input" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search title or ID" style={{ maxWidth: 220, padding: "0.35rem 0.6rem", fontSize: "0.82rem" }} />
          </div>

          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.8rem" }}>
              <thead>
                <tr style={{ textAlign: "left", color: "#64748B" }}>
                  <th style={{ padding: "0.4rem" }} /><th style={{ padding: "0.4rem" }}>Product</th><th style={{ padding: "0.4rem" }}>Status</th>
                  <th style={{ padding: "0.4rem", textAlign: "right" }}>Clicks</th><th style={{ padding: "0.4rem", textAlign: "right" }}>Impr.</th>
                  <th style={{ padding: "0.4rem" }}>Price</th><th style={{ padding: "0.4rem" }}>Website</th>
                </tr>
              </thead>
              <tbody>
                {items.slice(0, 400).map((it) => {
                  const isOpen = open === it.offerId;
                  return [
                    <tr key={it.offerId} style={{ borderTop: "1px solid #F1F5F9", verticalAlign: "top" }}>
                      <td style={{ padding: "0.3rem" }}>{it.image ? <img src={it.image} alt="" width={40} height={40} style={{ objectFit: "cover", borderRadius: 4, background: "#F8FAFC" }} /> : null}</td>
                      <td style={{ padding: "0.4rem", maxWidth: 360 }}>
                        <button type="button" onClick={() => setOpen(isOpen ? "" : it.offerId)} style={{ border: "none", background: "none", padding: 0, textAlign: "left", cursor: "pointer", fontWeight: 700, color: "#0F172A", display: "flex", gap: 4 }}>
                          {isOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />} {it.title || it.offerId}
                        </button>
                        <div style={{ color: "#94A3B8", fontFamily: "monospace", fontSize: "0.72rem" }}>{it.offerId}{it.dataSource ? ` · ${it.dataSource}` : ""}</div>
                        {it.issues.length > 0 && <div style={{ color: "#B45309" }}>{it.issues.length} issue{it.issues.length === 1 ? "" : "s"}: {it.issues[0].description}</div>}
                      </td>
                      <td style={{ padding: "0.4rem" }}><Badge status={it.status} /></td>
                      <td style={{ padding: "0.4rem", textAlign: "right" }}>{num(it.clicks)}</td>
                      <td style={{ padding: "0.4rem", textAlign: "right" }}>{num(it.impressions)}</td>
                      <td style={{ padding: "0.4rem", whiteSpace: "nowrap" }}>
                        {money(it.price, it.currency)}
                        {it.insight?.suggestedPrice ? (
                          <div style={{ color: "#1D4ED8", display: "flex", gap: 3, alignItems: "center" }} title={`Google's prediction if you charge ${money(it.insight.suggestedPrice)}: clicks ${pct(it.insight.clicksChange)}, impressions ${pct(it.insight.impressionsChange)}, conversions ${pct(it.insight.conversionsChange)}`}>
                            <TrendingUp size={12} /> {money(it.insight.suggestedPrice)} {it.insight.clicksChange !== null ? `(${pct(it.insight.clicksChange)} clicks)` : ""}
                          </div>
                        ) : null}
                      </td>
                      <td style={{ padding: "0.4rem" }}>
                        {it.match ? (
                          <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                            <span style={{ display: "flex", gap: 6 }}>
                              <Link href={editHref(it.match)} style={{ color: "#1D4ED8" }}>{SOURCE_LABEL[it.match.source]}: edit</Link>
                              {it.link && <a href={it.link} target="_blank" rel="noreferrer" style={{ color: "#1D4ED8" }}>page <ExternalLink size={10} /></a>}
                            </span>
                            <span style={{ color: "#94A3B8" }}>matched by {it.match.how}</span>
                            {it.needsLink && (
                              <button type="button" className="btn btn-secondary" disabled={linking === it.offerId} onClick={() => link(it)} title="Saves this item ID (and Google's price if none is set) in the product's Google Merchant tab, so the website and Google refer to the same listing. Nothing is changed in Google."
                                style={{ padding: "0.2rem 0.5rem", fontSize: "0.75rem", display: "inline-flex", gap: 4, alignItems: "center", alignSelf: "flex-start" }}>
                                {linking === it.offerId ? <Loader2 size={12} className="animate-spin" /> : <Link2 size={12} />} Link to this product
                              </button>
                            )}
                          </div>
                        ) : <span style={{ color: "#B45309" }}>No matching page</span>}
                      </td>
                    </tr>,
                    isOpen && (
                      <tr key={`${it.offerId}-more`}>
                        <td />
                        <td colSpan={6} style={{ padding: "0.2rem 0.4rem 0.8rem" }}>
                          <div style={{ display: "grid", gap: "0.5rem", background: "#F8FAFC", borderRadius: 8, padding: "0.6rem 0.75rem" }}>
                            {it.destinations.length > 0 && (
                              <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
                                {it.destinations.map((d) => <span key={d.context}>{d.context}: <Badge status={d.state} /></span>)}
                              </div>
                            )}
                            {it.issues.map((iss, n) => (
                              <div key={n} style={{ borderLeft: `3px solid ${SEVERITY[iss.severity] || "#94A3B8"}`, paddingLeft: "0.5rem" }}>
                                <strong style={{ color: SEVERITY[iss.severity] || "#334155" }}>{iss.description}</strong>
                                {iss.attribute ? <span style={{ color: "#64748B" }}> · {iss.attribute}</span> : null}
                                {iss.context ? <span style={{ color: "#64748B" }}> · {iss.context}</span> : null}
                                {iss.detail && <div>{iss.detail}</div>}
                                {iss.resolution && <div style={{ color: "#64748B" }}>Fix: {iss.resolution}</div>}
                                {iss.documentation && <a href={iss.documentation} target="_blank" rel="noreferrer" style={{ color: "#1D4ED8" }}>Google&apos;s help <ExternalLink size={10} /></a>}
                              </div>
                            ))}
                            {it.checks.map((c, n) => <div key={n} style={{ color: "#92400E" }}>• {c}</div>)}
                            {it.insight?.suggestedPrice ? (
                              <div style={{ color: "#1E40AF" }}>
                                Google suggests {money(it.insight.suggestedPrice)} instead of {money(it.insight.price ?? it.price)}: predicted clicks {pct(it.insight.clicksChange) || "n/a"},
                                impressions {pct(it.insight.impressionsChange) || "n/a"}, conversions {pct(it.insight.conversionsChange) || "n/a"}
                                {it.insight.effectiveness ? ` (confidence: ${it.insight.effectiveness.toLowerCase()})` : ""}.
                              </div>
                            ) : null}
                            {!it.issues.length && !it.checks.length && !it.insight?.suggestedPrice && <div style={{ color: "#166534" }}>No issues reported.</div>}
                          </div>
                        </td>
                      </tr>
                    ),
                  ];
                })}
              </tbody>
            </table>
            {items.length > 400 && <p style={hint}>Showing 400 of {items.length}. Use the filters or search.</p>}
            {!items.length && <p style={hint}>No items match.</p>}
          </div>
        </>
      )}
    </section>
  );
}
