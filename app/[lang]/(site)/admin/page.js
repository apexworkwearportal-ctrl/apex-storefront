"use client";
// Admin dashboard: money and performance. Sales figures come worked out from the server
// (GET /api/admin/dashboard, lib/admin-dashboard.js), so the browser never downloads every order.
// The catalogue counts, sync status and "needs information" list that used to be here are on
// Admin → Sync operations (/admin/sync).
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, Loader2, RefreshCw, Search, TrendingDown, TrendingUp, Users } from "lucide-react";
import { adminFetch } from "@/lib/admin-fetch";
import ShippingAdjustmentsCard from "@/components/admin/ShippingAdjustmentsCard";

const RANGES = [7, 30, 90];

async function fetchJson(url, fallback) {
  const res = await adminFetch(url);
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || fallback);
  return json;
}
const PRINT = "hsl(var(--primary-hsl))";
const APPAREL = "hsl(var(--accent-hsl))";
const muted = { color: "hsl(var(--muted-hsl))" };
const label = { fontSize: "0.75rem", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em", ...muted };

const money = (n, dp = 0) => (Number(n) || 0).toLocaleString("en-CA", { style: "currency", currency: "CAD", minimumFractionDigits: dp, maximumFractionDigits: dp });
const shortDay = (key) => new Date(`${key}T12:00:00`).toLocaleDateString("en-CA", { month: "short", day: "numeric" });
// Order time in Toronto; "Today"/"Yesterday" by Toronto calendar day (the server sends the day keys).
const when = (o, data) => {
  const d = new Date(o.at);
  const time = d.toLocaleTimeString("en-CA", { timeZone: "America/Toronto", hour: "numeric", minute: "2-digit" });
  if (o.day === data.today) return `Today, ${time}`;
  if (o.day === data.yesterday) return `Yesterday, ${time}`;
  return d.toLocaleDateString("en-CA", { timeZone: "America/Toronto", month: "short", day: "numeric" });
};

function Change({ value, days }) {
  if (value === null || value === undefined) return <span style={{ ...muted, fontSize: "0.78rem" }}>No sales in the previous {days} days</span>;
  const up = value >= 0;
  const Icon = up ? TrendingUp : TrendingDown;
  return (
    <span style={{ fontSize: "0.78rem", fontWeight: 700, color: up ? "hsl(var(--success-hsl))" : "hsl(var(--destructive-hsl))", display: "inline-flex", alignItems: "center", gap: "0.25rem" }}>
      <Icon size={14} style={{ flexShrink: 0 }} /> {up ? "Up" : "Down"} {Math.abs(value)}% vs previous {days} days
    </span>
  );
}

function Kpi({ name, value, children }) {
  return (
    <div className="card" style={{ padding: "1.25rem", display: "flex", flexDirection: "column", gap: "0.35rem" }}>
      <span style={label}>{name}</span>
      <span style={{ fontSize: "1.9rem", fontWeight: 900, lineHeight: 1.1, fontVariantNumeric: "tabular-nums" }}>{value}</span>
      <div>{children}</div>
    </div>
  );
}

function RevenueChart({ series }) {
  const W = 720, H = 200;
  const max = Math.max(1, ...series.map((d) => d.print + d.apparel));
  const bw = W / series.length;
  const gap = Math.min(6, bw * 0.25);
  const [hover, setHover] = useState(null);
  const h = hover !== null ? series[hover] : null;
  return (
    <div style={{ position: "relative" }}>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label="Revenue by day, print and apparel" style={{ display: "block" }} onMouseLeave={() => setHover(null)}>
        {[0, 0.5, 1].map((t) => <line key={t} x1="0" x2={W} y1={1 + t * (H - 2)} y2={1 + t * (H - 2)} stroke="hsl(var(--border-hsl))" strokeWidth="1" />)}
        {series.map((d, i) => {
          const k = (H - 8) / max, a = d.apparel * k, p = d.print * k, x = i * bw + gap / 2, w = Math.max(1, bw - gap);
          return (
            <g key={d.day} onMouseEnter={() => setHover(i)}>
              <rect x={i * bw} y="0" width={bw} height={H} fill="transparent" />
              <rect x={x} y={H - 1 - p} width={w} height={p} fill={PRINT} opacity={hover === null || hover === i ? 1 : 0.45} />
              <rect x={x} y={H - 1 - p - a - (a && p ? 1 : 0)} width={w} height={a} fill={APPAREL} opacity={hover === null || hover === i ? 1 : 0.45} />
            </g>
          );
        })}
      </svg>
      <div style={{ position: "absolute", top: 4, left: 4, fontSize: "0.7rem", ...muted, background: "rgb(255 255 255 / 0.85)", padding: "0 0.25rem" }}>{money(max)} a day</div>
      <div style={{ display: "flex", justifyContent: "space-between", marginTop: "0.4rem", fontSize: "0.75rem", ...muted }}>
        <span>{shortDay(series[0].day)}</span><span>{shortDay(series[Math.floor(series.length / 2)].day)}</span><span>{shortDay(series[series.length - 1].day)}</span>
      </div>
      <div aria-live="polite" style={{ minHeight: "1.3rem", marginTop: "0.25rem", fontSize: "0.8rem", fontWeight: 600 }}>
        {h ? `${shortDay(h.day)}: ${money(h.print + h.apparel, 2)} (print ${money(h.print, 2)}, apparel ${money(h.apparel, 2)})` : <span style={muted}>Point at a day to see its sales.</span>}
      </div>
    </div>
  );
}

function Row({ children, href }) {
  const style = { display: "flex", justifyContent: "space-between", alignItems: "center", gap: "1rem", padding: "0.6rem 0", borderTop: "1px solid hsl(var(--border-hsl))", fontSize: "0.88rem", color: "inherit", textDecoration: "none" };
  return href ? <Link href={href} style={style}>{children}</Link> : <div style={style}>{children}</div>;
}

function PerfCard({ icon: Icon, name, connected, href, children }) {
  const body = (
    <>
      <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
        <Icon size={17} style={muted} /><strong style={{ fontSize: "0.95rem" }}>{name}</strong>
        {!connected && <span style={{ marginLeft: "auto", fontSize: "0.72rem", fontWeight: 700, padding: "0.15rem 0.5rem", borderRadius: 99, background: "hsl(var(--secondary-hsl))", ...muted }}>Not connected</span>}
      </div>
      {children}
    </>
  );
  const style = { padding: "1.1rem 1.25rem", display: "flex", flexDirection: "column", gap: "0.4rem", color: "inherit", textDecoration: "none" };
  return href ? <Link href={href} className="card" style={style}>{body}</Link> : <div className="card" style={style}>{body}</div>;
}

/** Search Console figures (Admin → Google Search); loads on its own. */
function PerformanceCards({ refreshKey, freshRef }) {
  const [perf, setPerf] = useState(null);
  useEffect(() => {
    let alive = true;
    fetchJson(`/api/admin/search-console?part=summary${freshRef.current ? "&fresh=1" : ""}`, "")
      .then((json) => { if (alive) setPerf(json); })
      .catch(() => { if (alive) setPerf({ failed: true }); });
    return () => { alive = false; };
  }, [refreshKey, freshRef]);
  const s = perf?.search;
  const clicksChange = s?.change?.clicks;
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))", gap: "1rem" }}>
      <PerfCard icon={Search} name="Google search" connected={s?.connected} href="/admin/search-console">
        {!perf ? <span style={{ ...muted, fontSize: "0.8rem" }}>Loading…</span> : s?.connected ? (
          <>
            <span style={{ fontSize: "1.5rem", fontWeight: 900 }}>{(s.clicks || 0).toLocaleString("en-CA")} <span style={{ fontSize: "0.85rem", fontWeight: 600, ...muted }}>clicks</span>{clicksChange !== null && clicksChange !== undefined && <span style={{ fontSize: "0.8rem", fontWeight: 700, marginLeft: "0.4rem", color: clicksChange >= 0 ? "hsl(var(--success-hsl))" : "hsl(var(--destructive-hsl))" }}>{clicksChange >= 0 ? "up" : "down"} {Math.abs(clicksChange)}%</span>}</span>
            <span style={{ ...muted, fontSize: "0.8rem" }}>{(s.impressions || 0).toLocaleString("en-CA")} times shown · position {s.position ?? "—"} · last {s.days} days vs the {s.days} before</span>
          </>
        ) : <p style={{ ...muted, fontSize: "0.8rem", margin: 0 }}>{perf.failed ? "Couldn't load." : s?.reason === "no_property" ? "Choose your Search Console property in Google Search → Settings." : "Search Console can't be read right now. Open Google Search for details."}</p>}
      </PerfCard>
      <PerfCard icon={Users} name="Visitors" connected={false}>
        <p style={{ ...muted, fontSize: "0.8rem", margin: 0 }}>Google Analytics: needs the property ID and read access for the site&apos;s Google account.</p>
      </PerfCard>
    </div>
  );
}

export default function AdminDashboardPage() {
  const [days, setDays] = useState(30);
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  // Loading is switched on by whatever asks for new figures (first view, period, refresh).
  const [reloadKey, setReloadKey] = useState(0);
  const freshRef = useRef(false); // set by the Refresh button for its own request only
  useEffect(() => {
    let alive = true;
    // The refresh button asks for new figures (fresh=1); the first view and period changes may use
    // the server's copy from the last minute.
    const fresh = freshRef.current;
    freshRef.current = false;
    fetchJson(`/api/admin/dashboard?days=${days}${fresh ? "&fresh=1" : ""}`, "Could not load the dashboard figures.")
      .then((json) => { if (alive) { setError(""); setData(json); } })
      .catch((e) => { if (alive) setError(e.message); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [days, reloadKey]);

  const todo = data?.todo;
  const todoRows = todo ? [
    ["Print orders in proof review", todo.proofs, "/admin/orders?type=print&tab=proofs"],
    ["Print orders not sent to SinaLite", todo.toSinalite, "/admin/orders?type=print&tab=unsubmitted"],
    ["Apparel orders waiting for blanks", todo.blanks, "/admin/orders?type=apparel"],
    ["Apparel orders open", todo.apparelOpen, "/admin/orders?type=apparel"],
    ["Abandoned checkouts, last 7 days", todo.abandoned, "/admin/orders?type=all&tab=abandoned"],
  ] : [];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", flexWrap: "wrap", gap: "1rem" }}>
        <div>
          <h1 style={{ fontSize: "2rem", fontWeight: 900, color: "hsl(var(--primary-hsl))", letterSpacing: "-0.02em", margin: 0 }}>Dashboard</h1>
          <p style={{ ...muted, fontSize: "0.9rem", margin: "0.25rem 0 0" }}>
            Sales and performance{data ? `, ${shortDay(data.from)} to ${shortDay(data.to)}` : ""}. Revenue is product sales after discounts, before shipping and tax.
          </p>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
          <div role="group" aria-label="Period" style={{ display: "flex", border: "1px solid hsl(var(--border-hsl))", borderRadius: "8px", overflow: "hidden" }}>
            {RANGES.map((r) => (
              <button key={r} type="button" aria-pressed={days === r} onClick={() => { if (r !== days) { setLoading(true); setDays(r); } }}
                style={{ padding: "0.5rem 0.85rem", border: "none", cursor: "pointer", fontSize: "0.82rem", fontWeight: 700, background: days === r ? "hsl(var(--primary-hsl))" : "white", color: days === r ? "white" : "hsl(var(--foreground-hsl))" }}>
                {r} days
              </button>
            ))}
          </div>
          <button type="button" onClick={() => { freshRef.current = true; setLoading(true); setReloadKey((k) => k + 1); }} className="btn btn-outline" aria-label="Refresh figures" style={{ padding: "0.5rem 0.65rem" }} disabled={loading}>
            {loading ? <Loader2 size={16} className="animate-spin" /> : <RefreshCw size={16} />}
          </button>
        </div>
      </div>

      {error && <div className="card" style={{ padding: "1rem", color: "hsl(var(--destructive-hsl))" }}>{error}</div>}
      {!data && !error && <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", padding: "3rem 0", justifyContent: "center", ...muted }}><Loader2 size={18} className="animate-spin" /> Loading sales figures…</div>}

      {data && (
        <>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: "1rem", opacity: loading ? 0.6 : 1 }}>
            <Kpi name="Revenue" value={money(data.revenue)}><Change value={data.change.revenue} days={data.days} /></Kpi>
            <Kpi name="Paid orders" value={data.orders}><Change value={data.change.orders} days={data.days} /></Kpi>
            <Kpi name="Average order" value={money(data.aov, 2)}><Change value={data.change.aov} days={data.days} /></Kpi>
            <Kpi name="Print · Apparel" value={<span style={{ fontSize: "1.35rem" }}>{money(data.print)} · {money(data.apparel)}</span>}>
              <span style={{ ...muted, fontSize: "0.78rem" }}>Plus {money(data.shipping, 2)} shipping and {money(data.tax, 2)} tax collected</span>
            </Kpi>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 2fr) minmax(260px, 1fr)", gap: "1rem" }} className="catalog-grid">
            <section className="card" style={{ padding: "1.25rem" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.5rem", marginBottom: "0.85rem" }}>
                <h2 style={{ fontSize: "1.05rem", fontWeight: 800, margin: 0 }}>Revenue by day</h2>
                <div style={{ display: "flex", gap: "1rem", fontSize: "0.8rem", ...muted }}>
                  <span style={{ display: "flex", alignItems: "center", gap: "0.35rem" }}><span style={{ width: 10, height: 10, borderRadius: 2, background: PRINT }} />Print</span>
                  <span style={{ display: "flex", alignItems: "center", gap: "0.35rem" }}><span style={{ width: 10, height: 10, borderRadius: 2, background: APPAREL }} />Apparel</span>
                </div>
              </div>
              <RevenueChart series={data.series} />
            </section>

            <section className="card" style={{ padding: "1.25rem" }}>
              <h2 style={{ fontSize: "1.05rem", fontWeight: 800, margin: "0 0 0.4rem" }}>Needs you</h2>
              {todoRows.map(([name, count, href]) => (
                <Row key={name} href={href}>
                  <span>{name}</span>
                  <span style={{ display: "flex", alignItems: "center", gap: "0.35rem", fontWeight: 800, color: count ? "hsl(var(--accent-hsl))" : "hsl(var(--muted-hsl))" }}>{count} <ArrowRight size={13} /></span>
                </Row>
              ))}
            </section>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 2fr) minmax(260px, 1fr)", gap: "1rem" }} className="catalog-grid">
            <section className="card" style={{ padding: "1.25rem", minWidth: 0 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: "0.5rem" }}>
                <h2 style={{ fontSize: "1.05rem", fontWeight: 800, margin: 0 }}>Recent orders</h2>
                <Link href="/admin/orders?type=print" style={{ fontSize: "0.82rem", fontWeight: 700, color: "hsl(var(--accent-hsl))" }}>All orders</Link>
              </div>
              {data.recent.length === 0 ? <p style={{ ...muted, margin: "1rem 0" }}>No paid orders yet.</p> : (
                <div style={{ overflowX: "auto" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.86rem", minWidth: 520 }}>
                    <thead>
                      <tr>{["Order", "Customer", "Type", "Total", "Placed"].map((h, i) => <th key={h} scope="col" style={{ ...label, textAlign: i === 3 ? "right" : "left", padding: "0.5rem 0.5rem 0.5rem 0", borderBottom: "1px solid hsl(var(--border-hsl))" }}>{h}</th>)}</tr>
                    </thead>
                    <tbody>
                      {data.recent.map((o) => (
                        <tr key={o.id}>
                          <td style={{ padding: "0.55rem 0.5rem 0.55rem 0", borderBottom: "1px solid hsl(var(--border-hsl))" }}><Link href={o.href} style={{ fontWeight: 700, color: "hsl(var(--primary-hsl))" }}>{o.code}</Link></td>
                          <td style={{ padding: "0.55rem 0.5rem 0.55rem 0", borderBottom: "1px solid hsl(var(--border-hsl))" }}>{o.customer}</td>
                          <td style={{ padding: "0.55rem 0.5rem 0.55rem 0", borderBottom: "1px solid hsl(var(--border-hsl))", ...muted }}>{o.kind}{o.status === "Done" ? " · done" : ""}</td>
                          <td style={{ padding: "0.55rem 0.5rem 0.55rem 0", borderBottom: "1px solid hsl(var(--border-hsl))", textAlign: "right", fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>{money(o.total, 2)}</td>
                          <td style={{ padding: "0.55rem 0", borderBottom: "1px solid hsl(var(--border-hsl))", ...muted, whiteSpace: "nowrap" }}>{when(o, data)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section className="card" style={{ padding: "1.25rem" }}>
              <h2 style={{ fontSize: "1.05rem", fontWeight: 800, margin: "0 0 0.4rem" }}>Best sellers</h2>
              {data.topProducts.length === 0 ? <p style={{ ...muted, margin: "0.5rem 0" }}>No sales in this period.</p> : data.topProducts.map((p) => (
                <Row key={p.name}>
                  <span style={{ minWidth: 0 }}><span style={{ fontWeight: 600 }}>{p.name}</span><br /><span style={{ ...muted, fontSize: "0.75rem" }}>{p.apparel ? "Apparel" : "Print"} · {p.quantity.toLocaleString("en-CA")} sold</span></span>
                  <span style={{ fontWeight: 800, fontVariantNumeric: "tabular-nums" }}>{money(p.revenue)}</span>
                </Row>
              ))}
            </section>
          </div>
          {data.testOrdersLeftOut > 0 && <p style={{ ...muted, fontSize: "0.78rem", margin: 0 }}>{data.testOrdersLeftOut} test order{data.testOrdersLeftOut === 1 ? "" : "s"} placed without payment in this period are left out of these figures.</p>}
        </>
      )}
      <section>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", flexWrap: "wrap", gap: "0.5rem", marginBottom: "0.75rem" }}>
          <h2 style={{ fontSize: "1.05rem", fontWeight: 800, margin: 0 }}>Search and visitors</h2>
          <Link href="/admin/search-console" style={{ fontSize: "0.82rem", fontWeight: 700, color: "hsl(var(--accent-hsl))" }}>Open Google Search →</Link>
        </div>
        <PerformanceCards refreshKey={reloadKey} freshRef={freshRef} />
      </section>
      {/* eShipper labels billed more or less than charged (admin only) */}
      <ShippingAdjustmentsCard refreshKey={reloadKey} />
    </div>
  );
}
