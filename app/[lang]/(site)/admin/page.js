"use client";
// Admin dashboard: money and performance. Sales figures come worked out from the server
// (GET /api/admin/dashboard, lib/admin-dashboard.js), so the browser never downloads every order.
// The catalogue counts, sync status and "needs information" list that used to be here are on
// Admin → Sync operations (/admin/sync). Design: docs/admin-redesign Dashboard.html, PhoneDashboard.html.
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Box, ChevronRight, Inbox, Plus, Printer, RefreshCw, Search, Shirt, ShoppingCart, TrendingDown, TrendingUp, Users } from "lucide-react";
import { adminFetch } from "@/lib/admin-fetch";
import { useAuth } from "@/lib/auth-context";
import { Button, Card, CardHead, ErrorState, PageHeader, Pill, Segmented, Skeleton, SkeletonCard, Stat, Table } from "@/components/admin/ui";
import ShippingAdjustmentsCard from "@/components/admin/ShippingAdjustmentsCard";
import s from "./page.module.css";

const RANGES = [7, 30, 90];

async function fetchJson(url, fallback) {
  const res = await adminFetch(url);
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || fallback);
  return json;
}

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
  if (value === null || value === undefined) return <span className="ax-ter">No sales in the previous {days} days</span>;
  const up = value >= 0;
  const Icon = up ? TrendingUp : TrendingDown;
  return (
    <span className={up ? "ax-ok" : "ax-bad"} style={{ display: "inline-flex", alignItems: "center", gap: 4, fontWeight: 600 }}>
      <Icon size={14} aria-hidden="true" style={{ flexShrink: 0 }} /> {up ? "Up" : "Down"} {Math.abs(value)}%<span className="ax-ter" style={{ fontWeight: 400 }}>&nbsp;vs previous {days} days</span>
    </span>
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
    <div className={s.chart}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Revenue by day, print and apparel" onMouseLeave={() => setHover(null)}>
        {[0, 0.5, 1].map((t) => <line key={t} x1="0" x2={W} y1={1 + t * (H - 2)} y2={1 + t * (H - 2)} stroke="var(--sep)" strokeWidth="1" />)}
        {series.map((d, i) => {
          const k = (H - 8) / max, a = d.apparel * k, p = d.print * k, x = i * bw + gap / 2, w = Math.max(1, bw - gap);
          return (
            <g key={d.day} onMouseEnter={() => setHover(i)} onClick={() => setHover(i)}>
              <rect x={i * bw} y="0" width={bw} height={H} fill="transparent" />
              <rect className={s.print} x={x} y={H - 1 - p} width={w} height={p} rx="2" opacity={hover === null || hover === i ? 1 : 0.45} />
              <rect className={s.apparel} x={x} y={H - 1 - p - a - (a && p ? 1 : 0)} width={w} height={a} rx="2" opacity={hover === null || hover === i ? 1 : 0.45} />
            </g>
          );
        })}
      </svg>
      <div className={s.scale}>{money(max)} a day</div>
      <div className={s.axis}>
        <span>{shortDay(series[0].day)}</span><span>{shortDay(series[Math.floor(series.length / 2)].day)}</span><span>{shortDay(series[series.length - 1].day)}</span>
      </div>
      <div aria-live="polite" className={s.readout}>
        {h ? `${shortDay(h.day)}: ${money(h.print + h.apparel, 2)} (print ${money(h.print, 2)}, apparel ${money(h.apparel, 2)})` : <span className="ax-ter" style={{ fontWeight: 400 }}>Point at a day to see its sales.</span>}
      </div>
    </div>
  );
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
  const sc = perf?.search;
  const clicksChange = sc?.change?.clicks;
  return (
    <>
      <Card pad className="ax-rise d5">
        <Link href="/admin/search-console" className={s.perf}>
          <div className="ax-spread">
            <span className="ax-row" style={{ fontWeight: 600 }}><Search size={16} aria-hidden="true" className="ax-sub" />Google search</span>
            {perf && !sc?.connected ? <Pill tone="done" dot={false}>Not connected</Pill> : <span className="ax-acc ax-small" style={{ fontWeight: 600 }}>Open</span>}
          </div>
          {!perf ? <span className="ax-ter ax-small">Loading…</span> : sc?.connected ? (
            <>
              <span className={`${s.big} ax-num`}>{(sc.clicks || 0).toLocaleString("en-CA")} <span className="ax-sub" style={{ fontSize: 13, fontWeight: 500 }}>clicks</span>{clicksChange !== null && clicksChange !== undefined && <span className={clicksChange >= 0 ? "ax-ok" : "ax-bad"} style={{ fontSize: 13, fontWeight: 600, marginLeft: 6 }}>{clicksChange >= 0 ? "up" : "down"} {Math.abs(clicksChange)}%</span>}</span>
              <span className="ax-ter ax-small">{(sc.impressions || 0).toLocaleString("en-CA")} times shown · position {sc.position ?? "—"} · last {sc.days} days vs the {sc.days} before</span>
            </>
          ) : <span className="ax-sub ax-small">{perf.failed ? "Couldn't load." : sc?.reason === "no_property" ? "Choose your Search Console property in Google Search → Settings." : "Search Console can't be read right now. Open Google Search for details."}</span>}
        </Link>
      </Card>
      <Card pad className="ax-rise d6">
        <div className={s.perf}>
          <div className="ax-spread">
            <span className="ax-row" style={{ fontWeight: 600 }}><Users size={16} aria-hidden="true" className="ax-sub" />Visitors</span>
            <Pill tone="done" dot={false}>Not connected</Pill>
          </div>
          <span className="ax-sub ax-small">Google Analytics: needs the property ID and read access for the site&apos;s Google account.</span>
        </div>
      </Card>
    </>
  );
}

/** Add product: custom print product or apparel product (full admins only). */
function AddProductMenu() {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    const onKey = (e) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("pointerdown", onDown); document.removeEventListener("keydown", onKey); };
  }, [open]);
  return (
    <div className={s.addWrap} ref={ref}>
      <Button variant="primary" icon={Plus} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((v) => !v)}>Add product</Button>
      {open ? (
        <div className={s.addMenu} role="menu">
          <Link role="menuitem" href="/admin/products/new" onClick={() => setOpen(false)}>Add custom print product</Link>
          <Link role="menuitem" href="/admin/apparel/new" onClick={() => setOpen(false)}>Add apparel product</Link>
        </div>
      ) : null}
    </div>
  );
}

export default function AdminDashboardPage() {
  const { isAdmin } = useAuth();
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
    ["Print orders pending", "Check artwork and start", Printer, todo.toSinalite, "/admin/orders?type=print"],
    ["Apparel waiting for blanks", "Send the S&S order", Box, todo.blanks, "/admin/orders?type=apparel"],
    ["Apparel orders open", "In production or ready", Shirt, todo.apparelOpen, "/admin/orders?type=apparel"],
    ["Print orders at SinaLite", "Submitted, proofs reviewed there", Inbox, todo.proofs, "/admin/orders?type=print&tab=sinalite"],
    ["Abandoned checkouts", `Last ${data?.days || days} days`, ShoppingCart, todo.abandoned, `/admin/orders?type=all&tab=abandoned&days=${data?.days || days}`],
  ] : [];
  const toDo = todo ? [todo.toSinalite, todo.blanks].filter((n) => n > 0).length : 0;

  const refresh = () => { freshRef.current = true; setLoading(true); setReloadKey((k) => k + 1); };
  const pickDays = (r) => { if (r !== days) { setLoading(true); setDays(r); } };

  return (
    <>
      <PageHeader
        title="Dashboard"
        subtitle={`${data ? `${shortDay(data.from)} to ${shortDay(data.to)} · ` : "Sales and performance. "}Revenue is product sales after discounts, before shipping and tax.`}
        actions={<>
          <Segmented label="Period" value={days} onChange={pickDays} options={RANGES.map((r) => ({ value: r, label: `${r} days` }))} />
          <Button variant="ghost" icon={RefreshCw} loading={loading} disabled={loading} onClick={refresh} aria-label="Refresh figures" title="Refresh figures" />
          {isAdmin ? <AddProductMenu /> : null}
        </>}
      />

      {error ? <Card><ErrorState title="Could not load the dashboard">{error}</ErrorState></Card> : null}
      {!data && !error ? (
        <div className="ax-col" style={{ gap: 14 }} aria-busy="true">
          <span className="ax-sr">Loading sales figures…</span>
          <div className="ax-grid4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} h={96} r={14} />)}</div>
          <div className={s.row3}><SkeletonCard rows={5} /><div className={s.span2}><SkeletonCard rows={6} /></div></div>
        </div>
      ) : null}

      {data && (
        <>
          <section className={`ax-grid4${loading ? ` ${s.dim}` : ""}`} aria-label="Sales figures">
            <Stat className="d1" label="Revenue" value={money(data.revenue)} foot={<Change value={data.change.revenue} days={data.days} />} />
            <Stat className="d2" label="Paid orders" value={data.orders} foot={<Change value={data.change.orders} days={data.days} />} />
            <Stat className="d3" label="Average order" value={money(data.aov, 2)} foot={<Change value={data.change.aov} days={data.days} />} />
            <Stat className="d4" label="Print · Apparel" value={<span style={{ fontSize: 22 }}>{money(data.print)} <span className="ax-ter">·</span> {money(data.apparel)}</span>} foot={`Plus ${money(data.shipping, 2)} shipping and ${money(data.tax, 2)} tax collected`} />
          </section>

          <section className={s.row3}>
            <Card className="ax-rise d2" style={{ overflow: "hidden" }}>
              <CardHead title="Needs you" right={toDo ? <Pill tone="prod" dot={false}>{toDo} to do</Pill> : null} />
              <div>
                {todoRows.map(([name, hint, Icon, count, href]) => (
                  <Link key={name} href={href} className="ax-lrow" style={{ minHeight: 52 }}>
                    <span className="ax-ico"><Icon size={15} aria-hidden="true" /></span>
                    <span className={s.rowText}><span>{name}</span><span className="ax-ter ax-small">{hint}</span></span>
                    <span className={`${s.count} ax-num${count ? ` ${s.hot}` : " ax-ter"}`}>{count}</span>
                    <ChevronRight size={15} aria-hidden="true" className="ax-ter" />
                  </Link>
                ))}
              </div>
            </Card>

            <Card pad className={`${s.span2} ax-rise d3`}>
              <div className="ax-spread" style={{ marginBottom: 12 }}>
                <h2 className="ax-t3">Revenue by day</h2>
                <div className={s.legend}>
                  <span><i className={`${s.sw} ${s.print}`} aria-hidden="true" />Print {money(data.print)}</span>
                  <span><i className={`${s.sw} ${s.apparel}`} aria-hidden="true" />Apparel {money(data.apparel)}</span>
                </div>
              </div>
              <RevenueChart series={data.series} />
            </Card>
          </section>

          <section className={s.row3}>
            <Card className={`${s.span2} ax-rise d4`} style={{ overflow: "hidden" }}>
              <CardHead title="Recent orders" right={<Button variant="plain" size="sm" href="/admin/needs-action">All orders</Button>} />
              {data.recent.length === 0 ? <p className="ax-sub" style={{ margin: 0, padding: "8px 16px 18px" }}>No paid orders yet.</p> : (
                <Table head={["Order", "Customer", "Type", { label: "Total", right: true }, "Placed"]}>
                  {data.recent.map((o) => (
                    <tr key={o.id}>
                      <td><Link href={o.href} className="ax-code ax-acc" style={{ textDecoration: "none" }}>{o.code}</Link></td>
                      <td>{o.customer}</td>
                      <td className="ax-sub">{o.kind}{o.status === "Done" ? " · done" : ""}</td>
                      <td className="r ax-num" style={{ fontWeight: 600 }}>{money(o.total, 2)}</td>
                      <td className="ax-sub" style={{ whiteSpace: "nowrap" }}>{when(o, data)}</td>
                    </tr>
                  ))}
                </Table>
              )}
              {data.testOrdersLeftOut > 0 && <p className="ax-ter ax-small" style={{ margin: 0, padding: "10px 16px 14px", borderTop: "1px solid var(--sep)" }}>{data.testOrdersLeftOut} test order{data.testOrdersLeftOut === 1 ? "" : "s"} placed without payment in this period are left out of these figures.</p>}
            </Card>

            <Card className="ax-rise d5" style={{ overflow: "hidden" }}>
              <CardHead title="Best sellers" />
              {data.topProducts.length === 0 ? <p className="ax-sub" style={{ margin: 0, padding: "8px 16px 18px" }}>No sales in this period.</p> : data.topProducts.map((p, i) => (
                <div key={p.name} className="ax-lrow">
                  <span className={`${s.rank} ax-num ax-ter`}>{i + 1}</span>
                  <span className={s.rowText}><span style={{ fontWeight: 500 }}>{p.name}</span><span className="ax-ter ax-small">{p.apparel ? "Apparel" : "Print"} · {p.quantity.toLocaleString("en-CA")} sold</span></span>
                  <span className="ax-num" style={{ fontWeight: 600 }}>{money(p.revenue)}</span>
                </div>
              ))}
            </Card>
          </section>
        </>
      )}

      <section className="ax-col" style={{ gap: 10 }} aria-label="Search, visitors and shipping">
        <div className="ax-spread">
          <h2 className="ax-t3">Search and visitors</h2>
          <Button variant="plain" size="sm" href="/admin/search-console">Open Google Search →</Button>
        </div>
        <div className="ax-grid2">
          <PerformanceCards refreshKey={reloadKey} freshRef={freshRef} />
        </div>
        {/* eShipper labels billed more or less than charged (admin only), full width as before */}
        <ShippingAdjustmentsCard refreshKey={reloadKey} />
      </section>
    </>
  );
}
