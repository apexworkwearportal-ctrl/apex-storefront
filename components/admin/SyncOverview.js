"use client";
// Top of Admin → Sync operations: every sync (SinaLite catalogue, daily price check, S&S apparel,
// live S&S stock) with when it runs and how it last went, and the catalogue figures that used to
// be on the dashboard. Data: GET /api/admin/operations (read only).
import { useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowRight, CheckCircle2, Clock, Loader2, RefreshCw } from "lucide-react";
import { adminFetch } from "@/lib/admin-fetch";

const when = (v) => (v ? new Date(v).toLocaleString("en-CA", { timeZone: "America/Toronto", weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "Never");
const ago = (v) => {
  if (!v) return "never";
  const d = Math.round((Date.now() - new Date(v).getTime()) / 86400000);
  return d <= 0 ? "today" : d === 1 ? "yesterday" : `${d} days ago`;
};

const muted = { color: "hsl(var(--muted-hsl))" };
const label = { fontSize: "0.72rem", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em", ...muted };

function Stat({ name, value, tone }) {
  const color = tone === "bad" ? "hsl(var(--destructive-hsl))" : tone === "warn" ? "#B45309" : tone === "good" ? "hsl(var(--success-hsl))" : undefined;
  return (
    <div style={{ display: "flex", justifyContent: "space-between", gap: "1rem", padding: "0.45rem 0", borderTop: "1px solid hsl(var(--border-hsl))", fontSize: "0.85rem" }}>
      <span style={{ ...muted, flexShrink: 0 }}>{name}</span>
      <span style={{ fontWeight: 700, color, textAlign: "right" }}>{value}</span>
    </div>
  );
}

function Card({ id, title, schedule, state, children, action }) {
  const icon = state === "bad" ? <AlertTriangle size={18} style={{ color: "hsl(var(--destructive-hsl))" }} />
    : state === "warn" ? <AlertTriangle size={18} style={{ color: "#B45309" }} />
    : <CheckCircle2 size={18} style={{ color: "hsl(var(--success-hsl))" }} />;
  return (
    <section id={id} className="card" style={{ padding: "1.25rem", display: "flex", flexDirection: "column", gap: "0.5rem", scrollMarginTop: "80px" }}>
      <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>{icon}<h2 style={{ fontSize: "1.05rem", fontWeight: 800, margin: 0 }}>{title}</h2></div>
      <p style={{ ...muted, fontSize: "0.8rem", display: "flex", alignItems: "center", gap: "0.35rem", margin: 0 }}><Clock size={13} style={{ flexShrink: 0 }} /> {schedule}</p>
      <div>{children}</div>
      {action}
    </section>
  );
}

export default function SyncOverview({ refreshKey = 0 }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [ownKey, setOwnKey] = useState(0);
  const load = () => setOwnKey((k) => k + 1);
  useEffect(() => {
    let alive = true;
    // After a sync run or a refresh click, ask the server to read everything again.
    adminFetch(`/api/admin/operations${refreshKey || ownKey ? "?fresh=1" : ""}`)
      .then(async (res) => {
        const json = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(json.error || "Could not load the sync figures.");
        return json;
      })
      .then((json) => { if (alive) { setError(""); setData(json); } })
      .catch((e) => { if (alive) setError(e.message); });
    return () => { alive = false; };
  }, [refreshKey, ownKey]);

  if (error) return <div className="card" style={{ padding: "1rem", color: "hsl(var(--destructive-hsl))", marginBottom: "2rem" }}>{error} <button type="button" className="btn btn-outline" onClick={load} style={{ marginLeft: "0.75rem", padding: "0.3rem 0.75rem" }}>Try again</button></div>;
  if (!data) return <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", padding: "1.5rem 0", ...muted }}><Loader2 size={16} className="animate-spin" /> Loading sync status…</div>;

  const { schedules, sinalite, prices, ss, catalog } = data;
  const run = sinalite?.lastRun;
  const runState = sinalite?.error ? "bad" : !run ? "warn" : run.status === "success" ? "good" : run.status === "partial_success" ? "warn" : "bad";
  const priceState = prices?.error ? "bad" : prices.missing > 0 || prices.stale ? "warn" : "good";
  const ssState = ss?.error ? "bad" : !ss.connected ? "bad" : ss.olderThanWeek > 0 ? "warn" : "good";
  const local = (mode) => (mode === "local" ? " (this computer: local test file)" : "");

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1.5rem", marginBottom: "2.5rem" }}>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(420px, 100%), 1fr))", gap: "1rem" }}>
        <Card id="sinalite-catalogue" title="SinaLite catalogue" schedule={`${schedules.catalogue.every} · next ${when(schedules.catalogue.next)}`} state={runState}
          action={<a href="#sinalite-sync" style={{ fontSize: "0.82rem", fontWeight: 700, color: "hsl(var(--accent-hsl))" }}>Sync now and run history ↓</a>}>
          {sinalite?.error ? <Stat name="Status" value={sinalite.error} tone="bad" /> : !run ? <Stat name="Last run" value="No runs recorded" tone="warn" /> : <>
            <Stat name="Last run" value={when(run.startedAt)} />
            <Stat name="Result" value={run.status.replace("_", " ")} tone={runState} />
            <Stat name="Products processed" value={`${run.processed}${run.failed ? `, ${run.failed} failed` : ""}`} tone={run.failed ? "warn" : undefined} />
            {run.seconds !== null && <Stat name="Took" value={`${run.seconds}s`} />}
          </>}
        </Card>

        <Card id="price-check" title="Print prices (daily check)" schedule={`${schedules.prices.every} · next ${when(schedules.prices.next)}`} state={priceState}
          action={<a href="#starting-prices" style={{ fontSize: "0.82rem", fontWeight: 700, color: "hsl(var(--accent-hsl))" }}>Run price calculation ↓</a>}>
          {prices?.error ? <Stat name="Status" value={prices.error} tone="bad" /> : <>
            <Stat name="Last priced" value={prices.priced.newest ? `${when(prices.priced.newest)}${local(prices.storeMode)}` : "Never"} tone={prices.stale ? "warn" : undefined} />
            <Stat name="Products with a starting price" value={prices.saved} />
            <Stat name="Visible products without one" value={prices.missing} tone={prices.missing ? "warn" : "good"} />
            <Stat name="Cheapest option searched over a week ago" value={prices.olderThanWeek} />
          </>}
        </Card>

        <Card id="ss-catalogue" title="S&S apparel (costs, colours, sizes)" schedule="Not automatic: refreshed when you refresh a product" state={ssState}
          action={<Link href="/admin/apparel/ss" style={{ fontSize: "0.82rem", fontWeight: 700, color: "hsl(var(--accent-hsl))", display: "inline-flex", alignItems: "center", gap: "0.25rem" }}>Open S&S Catalog <ArrowRight size={13} /></Link>}>
          {ss?.error ? <Stat name="Status" value={ss.error} tone="bad" /> : <>
            <Stat name="S&S account" value={ss.connected ? "Connected" : "No API keys"} tone={ss.connected ? "good" : "bad"} />
            <Stat name="Products added" value={`${ss.products} (${ss.visible} visible)${local(ss.storeMode)}`} />
            <Stat name="Oldest refresh" value={ss.refreshed.oldest ? ago(ss.refreshed.oldest) : "Never"} tone={ss.olderThanWeek ? "warn" : undefined} />
            <Stat name="Not refreshed for over a week" value={ss.olderThanWeek} tone={ss.olderThanWeek ? "warn" : "good"} />
          </>}
        </Card>

        <Card id="ss-stock" title="S&S stock" schedule="Live: checked when a customer prices or orders, reused for 15 minutes" state="good">
          <Stat name="Source" value="S&S API, read only" />
          <Stat name="Too few in stock" value="Customer is told before paying" />
        </Card>
      </div>

      <section id="catalogue-health" className="card" style={{ padding: "1.25rem", display: "flex", flexDirection: "column", gap: "1rem", scrollMarginTop: "80px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", flexWrap: "wrap", gap: "0.5rem" }}>
          <h2 style={{ fontSize: "1.05rem", fontWeight: 800, margin: 0 }}>Print catalogue</h2>
          <span style={{ ...muted, fontSize: "0.8rem" }}>Moved here from the dashboard</span>
        </div>
        {catalog?.error ? <p style={{ color: "hsl(var(--destructive-hsl))", margin: 0 }}>{catalog.error}</p> : <>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: "0.75rem" }}>
            {[
              ["Products", catalog.products, `${catalog.synced} synced · ${catalog.custom} custom`, "/admin/products?type=synced"],
              ["Visible", catalog.visible, `${catalog.hidden} hidden`, "/admin/products?type=synced"],
              ["Need info", catalog.needsAttention, catalog.products ? `${Math.round(((catalog.products - catalog.needsAttention) / catalog.products) * 100)}% complete` : "", "/admin/products?attention=true"],
              ["Categories", catalog.categories, `${catalog.parents} top · ${catalog.subs} sub · ${catalog.leafs} third level`, "/admin/categories?tab=taxonomy"],
            ].map(([name, value, sub, href]) => (
              <Link key={name} href={href} style={{ textDecoration: "none", color: "inherit", padding: "0.85rem 1rem", borderRadius: "10px", backgroundColor: "hsl(var(--secondary-hsl) / 0.35)" }}>
                <div style={label}>{name}</div>
                <div style={{ fontSize: "1.6rem", fontWeight: 900, lineHeight: 1.2 }}>{value}</div>
                <div style={{ ...muted, fontSize: "0.75rem" }}>{sub}</div>
              </Link>
            ))}
          </div>
          {catalog.attention.length > 0 && (
            <div>
              <div style={{ ...label, marginBottom: "0.25rem" }}>Products that need information ({catalog.needsAttention})</div>
              {catalog.attention.map((p) => (
                <div key={p.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "1rem", padding: "0.55rem 0", borderTop: "1px solid hsl(var(--border-hsl))" }}>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 700, fontSize: "0.88rem" }}>{p.name}</div>
                    <div style={{ ...muted, fontSize: "0.75rem" }}>{[p.sku && `SKU ${p.sku}`, p.category].filter(Boolean).join(" · ")}</div>
                  </div>
                  <Link href={`/admin/products/${p.id}`} className="btn btn-outline" style={{ padding: "0.35rem 0.75rem", fontSize: "0.75rem", whiteSpace: "nowrap" }}>Add info</Link>
                </div>
              ))}
              {catalog.needsAttention > catalog.attention.length && (
                <Link href="/admin/products?attention=true" style={{ display: "inline-block", marginTop: "0.5rem", fontSize: "0.82rem", fontWeight: 700, color: "hsl(var(--accent-hsl))" }}>View all {catalog.needsAttention} →</Link>
              )}
            </div>
          )}
        </>}
      </section>
      <button type="button" onClick={load} className="btn btn-outline" style={{ alignSelf: "flex-start", display: "flex", alignItems: "center", gap: "0.4rem", padding: "0.4rem 0.85rem", fontSize: "0.8rem" }}><RefreshCw size={14} /> Refresh figures</button>
    </div>
  );
}
