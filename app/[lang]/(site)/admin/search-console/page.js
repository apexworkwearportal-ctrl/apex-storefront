"use client";
// Admin → Google Search: how the live site does in Google Search (Search Console), and which
// property to read. Data: /api/admin/search-console (read only).
import { useEffect, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, Loader2, Package, RefreshCw, Search, Send, Settings } from "lucide-react";
import { adminFetch } from "@/lib/admin-fetch";

const muted = { color: "hsl(var(--muted-hsl))" };
const label = { fontSize: "0.75rem", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em", ...muted };
const num = (n) => (Number(n) || 0).toLocaleString("en-CA");
const pctText = (r) => `${((Number(r) || 0) * 100).toFixed(1)}%`;
const day = (key) => new Date(`${key}T12:00:00`).toLocaleDateString("en-CA", { month: "short", day: "numeric" });
const when = (iso) => (iso ? new Date(iso).toLocaleString("en-CA", { timeZone: "America/Toronto", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "never");

async function api(url, options) {
  const res = await adminFetch(url, options);
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || "Something went wrong.");
  return json;
}

function Change({ value, unit = "%", better = "up" }) {
  if (value === null || value === undefined) return <span style={{ ...muted, fontSize: "0.78rem" }}>No earlier figures</span>;
  const good = better === "up" ? value >= 0 : value <= 0;
  const text = unit === "places" ? `${value >= 0 ? "Up" : "Down"} ${Math.abs(value)} place${Math.abs(value) === 1 ? "" : "s"}` : `${value >= 0 ? "Up" : "Down"} ${Math.abs(value)}%`;
  return <span style={{ fontSize: "0.78rem", fontWeight: 700, color: good ? "hsl(var(--success-hsl))" : "hsl(var(--destructive-hsl))" }}>{text} vs previous period</span>;
}

function Kpi({ name, value, children }) {
  return (
    <div className="card" style={{ padding: "1.1rem 1.25rem", display: "flex", flexDirection: "column", gap: "0.3rem" }}>
      <span style={label}>{name}</span>
      <span style={{ fontSize: "1.75rem", fontWeight: 900, lineHeight: 1.1, fontVariantNumeric: "tabular-nums" }}>{value}</span>
      <div>{children}</div>
    </div>
  );
}

function ClicksChart({ series }) {
  const W = 720, H = 170;
  const max = Math.max(1, ...series.map((d) => d.clicks));
  const bw = W / series.length;
  const [hover, setHover] = useState(null);
  const h = hover !== null ? series[hover] : null;
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label="Clicks from Google by day" onMouseLeave={() => setHover(null)} style={{ display: "block" }}>
        <title>Clicks from Google by day</title>
        <line x1="0" x2={W} y1={H - 1} y2={H - 1} stroke="hsl(var(--border-hsl))" />
        {series.map((d, i) => {
          const bh = (d.clicks / max) * (H - 8);
          return (
            <g key={d.day} onMouseEnter={() => setHover(i)} onFocus={() => setHover(i)} onBlur={() => setHover(null)} tabIndex={0} role="img" aria-label={`${day(d.day)}: ${num(d.clicks)} clicks, ${num(d.impressions)} impressions`} style={{ outline: "none" }}>
              <rect x={i * bw} y="0" width={bw} height={H} fill="transparent" />
              <rect x={i * bw + bw * 0.15} y={H - 1 - bh} width={Math.max(1, bw * 0.7)} height={bh} fill="#1A73E8" opacity={hover === null || hover === i ? 1 : 0.45} />
            </g>
          );
        })}
      </svg>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.75rem", marginTop: "0.35rem", ...muted }}>
        <span>{day(series[0].day)}</span><span>{day(series.at(-1).day)}</span>
      </div>
      <div aria-live="polite" style={{ minHeight: "1.2rem", fontSize: "0.8rem", fontWeight: 600, marginTop: "0.2rem" }}>
        {h ? `${day(h.day)}: ${num(h.clicks)} clicks, ${num(h.impressions)} impressions` : <span style={muted}>Point at a day to see its figures.</span>}
      </div>
    </div>
  );
}

function Table({ head, rows }) {
  return (
    <div style={{ overflowX: "auto" }}>
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.84rem" }}>
        <thead><tr>{head.map((h, i) => <th key={h} scope="col" style={{ ...label, textAlign: i ? "right" : "left", padding: "0.45rem 0.4rem", borderBottom: "1px solid hsl(var(--border-hsl))" }}>{h}</th>)}</tr></thead>
        <tbody>{rows}</tbody>
      </table>
    </div>
  );
}
const td = (right) => ({ padding: "0.5rem 0.4rem", borderBottom: "1px solid hsl(var(--border-hsl))", textAlign: right ? "right" : "left", fontVariantNumeric: "tabular-nums" });

function Notice({ tone = "warn", children }) {
  const c = tone === "bad" ? ["#FEF2F2", "#FECACA", "#991B1B"] : ["#FFFBEB", "#FDE68A", "#92400E"];
  return <div style={{ background: c[0], border: `1px solid ${c[1]}`, color: c[2], borderRadius: 10, padding: "0.75rem 1rem", fontSize: "0.86rem", display: "flex", gap: "0.5rem", alignItems: "flex-start" }}><AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 2 }} /><div>{children}</div></div>;
}

function SearchSection({ search, onSetup }) {
  if (!search?.connected) {
    return (
      <section className="card" style={{ padding: "1.25rem", display: "flex", flexDirection: "column", gap: "0.75rem" }}>
        <h2 style={{ fontSize: "1.1rem", fontWeight: 800, margin: 0, display: "flex", gap: "0.5rem", alignItems: "center" }}><Search size={18} /> Google Search</h2>
        {search?.reason === "no_property"
          ? <p style={{ margin: 0, fontSize: "0.9rem" }}>Not connected yet. Choose your Search Console property in <button type="button" onClick={onSetup} className="btn-link" style={{ background: "none", border: 0, padding: 0, color: "hsl(var(--accent-hsl))", fontWeight: 700, cursor: "pointer" }}>Settings</button> below.</p>
          : <Notice tone="bad">{search?.error || "Couldn't read Search Console."}</Notice>}
      </section>
    );
  }
  return (
    <section style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", flexWrap: "wrap", gap: "0.5rem" }}>
        <h2 style={{ fontSize: "1.1rem", fontWeight: 800, margin: 0, display: "flex", gap: "0.5rem", alignItems: "center" }}><Search size={18} /> Google Search, last {search.days} days</h2>
        <span style={{ ...muted, fontSize: "0.8rem" }}>{day(search.from)} to {day(search.to)} · {search.property} · newest days can still change</span>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", gap: "1rem" }}>
        <Kpi name="Clicks" value={num(search.clicks)}><Change value={search.change.clicks} /></Kpi>
        <Kpi name="Impressions" value={num(search.impressions)}><Change value={search.change.impressions} /></Kpi>
        <Kpi name="Click rate" value={pctText(search.ctr)}><Change value={search.change.ctr} /></Kpi>
        <Kpi name="Average position" value={search.position ?? "—"}><Change value={search.change.position} unit="places" /></Kpi>
      </div>
      <section className="card" style={{ padding: "1.25rem" }}>
        <h3 style={{ fontSize: "1rem", fontWeight: 800, margin: "0 0 0.75rem" }}>Clicks from Google by day</h3>
        <ClicksChart series={search.series} />
      </section>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(340px, 1fr))", gap: "1rem" }}>
        <section className="card" style={{ padding: "1.25rem", minWidth: 0 }}>
          <h3 style={{ fontSize: "1rem", fontWeight: 800, margin: "0 0 0.5rem" }}>Top searches</h3>
          {search.topQueries.length ? <Table head={["Search", "Clicks", "Shown", "Position"]} rows={search.topQueries.map((q) => (
            <tr key={q.key}><td style={td()}>{q.key}</td><td style={td(1)}>{num(q.clicks)}</td><td style={td(1)}>{num(q.impressions)}</td><td style={td(1)}>{q.position}</td></tr>
          ))} /> : <p style={{ ...muted, margin: 0 }}>No searches yet.</p>}
        </section>
        <section className="card" style={{ padding: "1.25rem", minWidth: 0 }}>
          <h3 style={{ fontSize: "1rem", fontWeight: 800, margin: "0 0 0.5rem" }}>Top pages</h3>
          {search.topPages.length ? <Table head={["Page", "Clicks", "Shown", "Position"]} rows={search.topPages.map((p) => {
            let path = p.key;
            try { const u = new URL(p.key); path = `${u.hostname === "www.apexworkwear.ca" ? "" : u.hostname}${u.pathname}${u.search}`; } catch { /* keep */ }
            return <tr key={p.key}><td style={{ ...td(), maxWidth: 260, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}><a href={p.key} target="_blank" rel="noreferrer" style={{ color: "hsl(var(--primary-hsl))" }}>{path}</a></td><td style={td(1)}>{num(p.clicks)}</td><td style={td(1)}>{num(p.impressions)}</td><td style={td(1)}>{p.position}</td></tr>;
          })} /> : <p style={{ ...muted, margin: 0 }}>No pages yet.</p>}
        </section>
      </div>
      <section className="card" style={{ padding: "1.25rem" }}>
        <h3 style={{ fontSize: "1rem", fontWeight: 800, margin: "0 0 0.5rem" }}>Clicks by device</h3>
        <div style={{ display: "flex", gap: "1.5rem", flexWrap: "wrap", fontSize: "0.86rem" }}>
          {search.devices.map((d) => <span key={d.key}><strong style={{ textTransform: "capitalize" }}>{d.key.toLowerCase()}</strong>: {num(d.clicks)} clicks ({pctText(search.clicks ? d.clicks / search.clicks : 0)})</span>)}
        </div>
      </section>
    </section>
  );
}

// ---------------------------------------------------------------------------------------------
// Product pages in Google
// ---------------------------------------------------------------------------------------------
const STATUS = {
  on_google: { text: "On Google", color: "#0F9D58", help: "In Google Search. People can find it." },
  unknown: { text: "Google hasn't found it", color: "#D93025", help: "Google hasn't come across this address yet. Sending the sitemaps and linking to the page fixes this over days or weeks." },
  discovered: { text: "Found, not read yet", color: "#E37400", help: "Google knows the address but hasn't visited it yet. Usually clears on its own; a newer site waits longer." },
  crawled: { text: "Read, not shown", color: "#E37400", help: "Google visited the page but chose not to list it for now, often because it looks too similar to other pages or has little unique text." },
  excluded: { text: "Left out", color: "#D93025", help: "Left out for a specific reason (see the reason column): for example a duplicate of another address, a redirect, or not found." },
  unchecked: { text: "Not checked yet", color: "#94A3B8", help: "The site hasn't asked Google about this page yet. Pages are checked daily, a few hundred at a time." },
};
const FILTERS = [["all", "All"], ["on_google", "On Google"], ["not", "Not on Google"], ["unchecked", "Not checked yet"]];
const PAGE_SIZE = 50;

function StatusPill({ status }) {
  const s = STATUS[status] || STATUS.unchecked;
  return <span title={s.help} style={{ display: "inline-flex", alignItems: "center", gap: "0.35rem", fontWeight: 700, fontSize: "0.78rem", color: s.color, whiteSpace: "nowrap" }}><span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: 99, background: s.color }} />{s.text}</span>;
}

function CountCard({ name, value, total, color, active, onClick }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={active} className="card" style={{ padding: "1rem 1.1rem", textAlign: "left", cursor: "pointer", border: active ? `2px solid ${color}` : undefined, display: "flex", flexDirection: "column", gap: "0.2rem", font: "inherit", color: "inherit" }}>
      <span style={label}>{name}</span>
      <span style={{ fontSize: "1.7rem", fontWeight: 900, color, fontVariantNumeric: "tabular-nums" }}>{num(value)}</span>
      {total ? <span style={{ ...muted, fontSize: "0.76rem" }}>{Math.round((value / total) * 100)}% of {num(total)} product pages</span> : null}
    </button>
  );
}

function SitemapBox({ idx, busy, onSend, onRemove }) {
  const missing = idx.sitemaps.ours.filter((s) => !s.google);
  const allowed = idx.canSend && idx.sendFromHere;
  return (
    <section className="card" style={{ padding: "1.25rem", display: "flex", flexDirection: "column", gap: "0.6rem" }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: "1rem", flexWrap: "wrap", alignItems: "center" }}>
        <div>
          <h3 style={{ fontSize: "1rem", fontWeight: 800, margin: 0 }}>Sitemaps: the list of pages Google reads</h3>
          <p style={{ ...muted, fontSize: "0.8rem", margin: "0.2rem 0 0" }}>The site keeps these lists up to date by itself. Sending them tells Google to read them; Google then visits new pages over the following days.</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={onSend} disabled={!!busy || !allowed} style={{ display: "inline-flex", gap: "0.4rem", alignItems: "center" }}>
          {busy === "send" ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />} {missing.length ? "Send sitemaps to Google" : "Send sitemaps again"}
        </button>
      </div>
      {!idx.sendFromHere && <Notice>Sending and removing sitemaps works on the live site only, so testing on this computer never changes the real Search Console.</Notice>}
      {idx.permissionError && <Notice>Couldn&apos;t check the site&apos;s access in Search Console: {idx.permissionError}</Notice>}
      {!idx.permissionError && !idx.canSend && <Notice>To let the site send sitemaps, Google needs &quot;Full&quot; access: in Search Console → Settings → Users and permissions, change {idx.clientEmail || "the site's Google account"} from {idx.permissionLevel === "siteRestrictedUser" ? "Restricted" : "its current access"} to Full. Reading figures works either way.</Notice>}
      {idx.sitemapError && <Notice>{idx.sitemapError}</Notice>}
      {idx.sitemaps.ours.map((s) => (
        <div key={s.url} style={{ display: "flex", justifyContent: "space-between", gap: "1rem", flexWrap: "wrap", fontSize: "0.84rem", padding: "0.45rem 0", borderTop: "1px solid hsl(var(--border-hsl))" }}>
          <a href={s.url} target="_blank" rel="noreferrer" style={{ color: "hsl(var(--primary-hsl))" }}>{s.url.replace("https://www.apexworkwear.ca", "")}</a>
          {s.google
            ? <span style={muted}>{num(s.google.submitted)} pages · sent {when(s.google.lastSubmitted)} · read by Google {when(s.google.lastDownloaded)}{s.google.errors ? ` · ${s.google.errors} errors` : ""}{s.google.isPending ? " · waiting for Google" : ""}</span>
            : <span style={{ color: "#D93025", fontWeight: 700 }}>Google doesn&apos;t have this one yet</span>}
        </div>
      ))}
      {idx.sitemaps.others.map((s) => (
        <div key={s.path} style={{ display: "flex", justifyContent: "space-between", gap: "1rem", flexWrap: "wrap", alignItems: "center", fontSize: "0.84rem", padding: "0.45rem 0", borderTop: "1px solid hsl(var(--border-hsl))" }}>
          <span>{s.path} <span style={{ ...muted, fontSize: "0.76rem" }}>(old, not one of the site&apos;s sitemaps · {num(s.submitted)} pages · read {when(s.lastDownloaded)})</span></span>
          {allowed && <button type="button" className="btn btn-outline" onClick={() => onRemove(s.path)} disabled={!!busy} style={{ padding: "0.25rem 0.6rem", fontSize: "0.76rem" }}>{busy === s.path ? "Removing…" : "Remove from Google's list"}</button>}
        </div>
      ))}
    </section>
  );
}

function ProductPagesSection({ reloadKey, freshRef }) {
  const [idx, setIdx] = useState(null);
  const [error, setError] = useState("");
  const [inner, setInner] = useState(0);
  const [filter, setFilter] = useState("all");
  const [kind, setKind] = useState("all");
  const [q, setQ] = useState("");
  const [sort, setSort] = useState("clicks");
  const [shown, setShown] = useState(PAGE_SIZE);
  const [busy, setBusy] = useState(null); // "check" | "send" | <sitemap path> | null
  const [msg, setMsg] = useState(null);
  const freshInner = useRef(false);

  useEffect(() => {
    let alive = true;
    const fresh = freshRef.current || freshInner.current;
    freshInner.current = false;
    api(`/api/admin/search-console?part=index${fresh ? "&fresh=1" : ""}`)
      .then((json) => { if (alive) { setError(""); setIdx(json); } })
      .catch((e) => { if (alive) setError(e.message); });
    return () => { alive = false; };
  }, [reloadKey, inner, freshRef]);

  const refresh = () => { freshInner.current = true; setInner((k) => k + 1); };
  const post = async (what, body, toMsg) => {
    setBusy(what); setMsg(null);
    try {
      const r = await api("/api/admin/search-console", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      setMsg(toMsg(r));
      refresh();
    } catch (e) { setMsg({ error: e.message }); } finally { setBusy(null); }
  };
  const check = () => post("check", { action: "check" }, (r) => {
    if (!r.checked) return r.error ? { error: r.error } : { ok: "Nothing to check." };
    const text = `Asked Google about ${num(r.checked)} pages.${r.notChecked ? ` ${num(r.notChecked)} still to check; the daily job carries on, or press again.` : " Every product page has been checked."}${r.failed ? ` ${r.failed} couldn't be checked.` : ""}${r.stopped === "time" ? " Stopped to stay within the time limit." : ""}`;
    return r.error ? { error: `${text} Then it stopped: ${r.error}` } : { ok: text };
  });
  const send = () => {
    if (!window.confirm("Send the site's two sitemaps to Google Search Console? This tells Google to read them; nothing on the website changes.")) return;
    post("send", { action: "sendSitemaps" }, () => ({ ok: "Sitemaps sent. Google usually reads them within a day or two; new pages then appear over the following days or weeks." }));
  };
  const remove = (path) => {
    if (!window.confirm(`Take ${path} off Google's sitemap list? Pages already in Google stay there.`)) return;
    post(path, { action: "removeSitemap", path }, () => ({ ok: "Removed from Google's list." }));
  };

  if (error) return <section className="card" style={{ padding: "1.25rem" }}><h2 style={{ fontSize: "1.1rem", fontWeight: 800, margin: "0 0 0.5rem" }}>Product pages in Google</h2><Notice tone="bad">{error}</Notice></section>;
  if (!idx) return <section className="card" style={{ padding: "1.25rem", ...muted, display: "flex", gap: "0.5rem", alignItems: "center" }}><Loader2 size={16} className="animate-spin" /> Loading product pages… (asks Google for clicks on every page)</section>;
  if (!idx.connected) return null;

  const c = idx.counts;
  const needle = q.trim().toLowerCase();
  const rows = idx.rows
    .filter((r) => filter === "all" || (filter === "not" ? r.status !== "on_google" && r.status !== "unchecked" : r.status === filter))
    .filter((r) => kind === "all" || r.kind === kind)
    .filter((r) => !needle || r.name.toLowerCase().includes(needle) || r.path.toLowerCase().includes(needle))
    .sort((a, b) => (sort === "name" ? a.name.localeCompare(b.name) : sort === "impressions" ? b.impressions - a.impressions : b.clicks - a.clicks || b.impressions - a.impressions));
  const notReasons = ["unknown", "discovered", "crawled", "excluded"].filter((s) => c[s] > 0);

  return (
    <section style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.75rem" }}>
        <div>
          <h2 style={{ fontSize: "1.1rem", fontWeight: 800, margin: 0, display: "flex", gap: "0.5rem", alignItems: "center" }}><Package size={18} /> Product pages in Google</h2>
          <p style={{ ...muted, fontSize: "0.82rem", margin: "0.2rem 0 0" }}>Checked with Google every day. Last check: {when(idx.lastCheck)}.{idx.clicksFrom ? ` Clicks: ${day(idx.clicksFrom)} to ${day(idx.clicksTo)}.` : ""}</p>
        </div>
        <button type="button" className="btn btn-outline" onClick={check} disabled={!!busy || idx.running} style={{ display: "inline-flex", gap: "0.4rem", alignItems: "center" }}>
          {busy === "check" || idx.running ? <Loader2 size={16} className="animate-spin" /> : <RefreshCw size={16} />} {busy === "check" || idx.running ? "Checking… about a minute" : "Check now"}
        </button>
      </div>
      {msg && (msg.error ? <Notice tone="bad">{msg.error}</Notice> : <div role="status" style={{ color: "hsl(var(--success-hsl))", fontWeight: 700, fontSize: "0.86rem", display: "flex", gap: "0.35rem", alignItems: "center" }}><CheckCircle2 size={16} /> {msg.ok}</div>)}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", gap: "1rem" }}>
        <CountCard name="On Google" value={c.on_google} total={c.total} color="#0F9D58" active={filter === "on_google"} onClick={() => { setFilter("on_google"); setShown(PAGE_SIZE); }} />
        <CountCard name="Not on Google" value={c.not_on_google} total={c.total} color="#D93025" active={filter === "not"} onClick={() => { setFilter("not"); setShown(PAGE_SIZE); }} />
        <CountCard name="Not checked yet" value={c.unchecked} total={c.total} color="#64748B" active={filter === "unchecked"} onClick={() => { setFilter("unchecked"); setShown(PAGE_SIZE); }} />
        <div className="card" style={{ padding: "1rem 1.1rem", display: "flex", flexDirection: "column", gap: "0.2rem" }}>
          <span style={label}>Clicks to product pages</span>
          <span style={{ fontSize: "1.7rem", fontWeight: 900, fontVariantNumeric: "tabular-nums" }}>{num(idx.clicks)}</span>
          <span style={{ ...muted, fontSize: "0.76rem" }}>{num(idx.impressions)} times shown · last 28 days</span>
        </div>
      </div>
      {idx.clicksError && <Notice>Clicks per page couldn&apos;t be read: {idx.clicksError}</Notice>}
      {notReasons.length > 0 && (
        <section className="card" style={{ padding: "1rem 1.25rem" }}>
          <h3 style={{ fontSize: "0.95rem", fontWeight: 800, margin: "0 0 0.4rem" }}>Why pages aren&apos;t on Google</h3>
          {c.via_shopping > 0 && <p style={{ fontSize: "0.82rem", margin: "0 0 0.5rem", color: "#1A73E8" }}><strong>{num(c.via_shopping)}</strong> of these still get shown in Google through your Google Merchant listings (Shopping results). Their clicks are counted below.</p>}
          {notReasons.map((s) => <div key={s} style={{ display: "flex", gap: "0.75rem", padding: "0.35rem 0", fontSize: "0.84rem", alignItems: "baseline" }}><span style={{ minWidth: 190 }}><StatusPill status={s} /> <strong>{num(c[s])}</strong></span><span style={muted}>{STATUS[s].help}</span></div>)}
        </section>
      )}
      <SitemapBox idx={idx} busy={busy} onSend={send} onRemove={remove} />
      <section className="card" style={{ padding: "1.25rem", minWidth: 0, display: "flex", flexDirection: "column", gap: "0.75rem" }}>
        <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", alignItems: "center" }}>
          <div role="group" aria-label="Show" style={{ display: "flex", gap: "0.35rem", flexWrap: "wrap" }}>
            {FILTERS.map(([k, t]) => <button key={k} type="button" aria-pressed={filter === k} onClick={() => { setFilter(k); setShown(PAGE_SIZE); }} className={filter === k ? "btn btn-primary" : "btn btn-outline"} style={{ padding: "0.3rem 0.7rem", fontSize: "0.78rem" }}>{t}</button>)}
          </div>
          <select aria-label="Product type" className="input" value={kind} onChange={(e) => { setKind(e.target.value); setShown(PAGE_SIZE); }} style={{ width: "auto", padding: "0.3rem 0.5rem", fontSize: "0.82rem" }}>
            <option value="all">Print and apparel</option><option value="print">Print</option><option value="apparel">Apparel</option>
          </select>
          <select aria-label="Sort by" className="input" value={sort} onChange={(e) => setSort(e.target.value)} style={{ width: "auto", padding: "0.3rem 0.5rem", fontSize: "0.82rem" }}>
            <option value="clicks">Most clicks</option><option value="impressions">Most shown</option><option value="name">Name</option>
          </select>
          <input aria-label="Find a product" className="input" value={q} onChange={(e) => { setQ(e.target.value); setShown(PAGE_SIZE); }} placeholder="Find a product…" style={{ flex: "1 1 180px", padding: "0.35rem 0.6rem", fontSize: "0.84rem" }} />
        </div>
        <span style={{ ...muted, fontSize: "0.78rem" }}>{num(rows.length)} page{rows.length === 1 ? "" : "s"}</span>
        <Table head={["Product", "In Google", "Google's reason", "Google last visited", "Clicks", "Shown", "Position"]} rows={rows.slice(0, shown).map((r) => (
          <tr key={r.path}>
            <td style={{ ...td(), maxWidth: 300 }}><a href={`https://www.apexworkwear.ca${r.path}`} target="_blank" rel="noreferrer" style={{ fontWeight: 700, color: "hsl(var(--primary-hsl))" }}>{r.name}</a><div style={{ ...muted, fontSize: "0.72rem" }}>{r.path} · {r.kind}</div></td>
            <td style={td()}><StatusPill status={r.status} />{r.viaShopping && <div title="Google shows this product from your Google Merchant listing (Shopping results), even though the page itself isn't in normal search results yet." style={{ fontSize: "0.72rem", color: "#1A73E8", fontWeight: 600, marginTop: 2 }}>Shown via Google Shopping</div>}</td>
            <td style={{ ...td(), ...muted, fontSize: "0.78rem", maxWidth: 220 }}>{r.status === "unchecked" ? "" : r.coverage}{r.googleCanonical && r.googleCanonical !== `https://www.apexworkwear.ca${r.path}` ? <div>Google uses: {r.googleCanonical.replace("https://www.apexworkwear.ca", "")}</div> : null}</td>
            <td style={{ ...td(), fontSize: "0.78rem" }}>{r.status === "unchecked" ? "" : r.lastCrawl ? when(r.lastCrawl) : "never"}</td>
            <td style={td(1)}>{num(r.clicks)}</td>
            <td style={td(1)}>{num(r.impressions)}</td>
            <td style={td(1)}>{r.position ?? "—"}</td>
          </tr>
        ))} />
        {rows.length > shown && <button type="button" className="btn btn-outline" onClick={() => setShown((n) => n + PAGE_SIZE)} style={{ alignSelf: "center" }}>Show {Math.min(PAGE_SIZE, rows.length - shown)} more</button>}
        <p style={{ ...muted, fontSize: "0.76rem", margin: 0 }}>Google has no button for adding a product page instantly (its instant-indexing tool is only allowed for job ads and livestreams). Pages get in through the sitemaps and links, which Google reads on its own schedule.</p>
      </section>
    </section>
  );
}

function SettingsSection({ settings, onSaved, sectionRef }) {
  const [site, setSite] = useState(settings.searchConsoleSite || "");
  const [sites, setSites] = useState(null);
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(null); // "find" | "save" | null
  const findSites = async () => {
    setBusy("find"); setMsg(null);
    try { setSites(await api("/api/admin/search-console?part=sites")); } catch (e) { setMsg({ error: e.message }); } finally { setBusy(null); }
  };
  const save = async () => {
    setBusy("save"); setMsg(null);
    try {
      const json = await api("/api/admin/search-console", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ searchConsoleSite: site }) });
      setSite(json.settings?.searchConsoleSite ?? site); // show the value as stored
      setMsg({ ok: "Saved." });
      onSaved();
    } catch (e) { setMsg({ error: e.message }); } finally { setBusy(null); }
  };
  return (
    <section ref={sectionRef} className="card" style={{ padding: "1.25rem", display: "flex", flexDirection: "column", gap: "0.75rem", scrollMarginTop: 80, maxWidth: 640 }}>
      <h2 style={{ fontSize: "1.1rem", fontWeight: 800, margin: 0, display: "flex", gap: "0.5rem", alignItems: "center" }}><Settings size={18} /> Settings</h2>
      <label htmlFor="sc-site" style={{ fontWeight: 700, fontSize: "0.88rem" }}>Search Console property</label>
      <input id="sc-site" className="input" value={site} onChange={(e) => setSite(e.target.value)} placeholder="https://www.apexworkwear.ca/ or sc-domain:apexworkwear.ca" />
      <button type="button" className="btn btn-outline" onClick={findSites} disabled={!!busy} style={{ alignSelf: "flex-start", padding: "0.35rem 0.75rem", fontSize: "0.8rem" }}>{busy === "find" ? "Looking…" : "Find properties the site can read"}</button>
      {sites && (sites.sites.length
        ? <div style={{ display: "flex", flexDirection: "column", gap: "0.3rem" }}>{sites.sites.map((s) => <button key={s.siteUrl} type="button" onClick={() => setSite(s.siteUrl)} className="btn btn-outline" style={{ justifyContent: "flex-start", fontSize: "0.8rem", padding: "0.3rem 0.6rem" }}>{s.siteUrl} <span style={{ ...muted, marginLeft: "auto" }}>{s.permissionLevel.replace("site", "").replace("User", " user")}</span></button>)}</div>
        : <Notice>The site&apos;s Google account ({sites.clientEmail}) can&apos;t see any property yet. In Search Console → Settings → Users and permissions → Add user, enter that email with Restricted access, then try again.</Notice>)}
      <p style={{ ...muted, fontSize: "0.76rem", margin: 0 }}>Uses the Google key already saved for Google Merchant (Admin Settings). Read only: nothing is changed in Search Console.</p>
      <div style={{ display: "flex", gap: "0.75rem", alignItems: "center", flexWrap: "wrap" }}>
        <button type="button" className="btn btn-primary" onClick={save} disabled={!!busy}>{busy === "save" ? "Saving…" : "Save"}</button>
        {msg?.ok && <span role="status" style={{ color: "hsl(var(--success-hsl))", fontWeight: 700, fontSize: "0.86rem" }}>{msg.ok}</span>}
        {msg?.error && <span role="alert" style={{ color: "hsl(var(--destructive-hsl))", fontSize: "0.86rem" }}>{msg.error}</span>}
      </div>
    </section>
  );
}

export default function GoogleSearchPage() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [loading, setLoading] = useState(true);
  const freshRef = useRef(false);
  const settingsRef = useRef(null);

  useEffect(() => {
    let alive = true;
    const fresh = freshRef.current;
    freshRef.current = false;
    api(`/api/admin/search-console?part=full${fresh ? "&fresh=1" : ""}`)
      .then((json) => { if (alive) { setError(""); setData(json); } })
      .catch((e) => { if (alive) setError(e.message); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [reloadKey]);

  const reload = (fresh) => { freshRef.current = fresh; setLoading(true); setReloadKey((k) => k + 1); };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", flexWrap: "wrap", gap: "1rem" }}>
        <div>
          <h1 style={{ fontSize: "2rem", fontWeight: 900, margin: 0 }}>Google Search</h1>
          <p style={{ ...muted, fontSize: "0.9rem", margin: "0.25rem 0 0" }}>How people find the live site on Google, and which product pages Google has.</p>
        </div>
        <button type="button" className="btn btn-outline" onClick={() => reload(true)} disabled={loading} style={{ display: "inline-flex", gap: "0.4rem", alignItems: "center" }}>
          {loading ? <Loader2 size={16} className="animate-spin" /> : <RefreshCw size={16} />} Refresh
        </button>
      </div>
      {error && <Notice tone="bad">{error}</Notice>}
      {!data && !error && <div style={{ display: "flex", gap: "0.5rem", alignItems: "center", ...muted, padding: "2rem 0", justifyContent: "center" }}><Loader2 size={18} className="animate-spin" /> Loading…</div>}
      {data && (
        <>
          <SearchSection search={data.search} onSetup={() => settingsRef.current?.scrollIntoView({ behavior: "smooth" })} />
          {data.settings.searchConsoleSite && <ProductPagesSection reloadKey={reloadKey} freshRef={freshRef} />}
          <SettingsSection settings={data.settings} onSaved={() => reload(true)} sectionRef={settingsRef} />
        </>
      )}
    </div>
  );
}
