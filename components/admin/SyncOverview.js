"use client";
// Top of Admin → Sync operations: every sync (SinaLite catalogue, daily price check, S&S apparel,
// live S&S stock) with when it runs and how it last went, and the catalogue figures that used to
// be on the dashboard. Data: GET /api/admin/operations (read only).
import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Clock, RefreshCw } from "lucide-react";
import { adminFetch } from "@/lib/admin-fetch";
import { Button, Card, CardHead, ErrorState, Pill, Skeleton } from "@/components/admin/ui";
import s from "./SyncOverview.module.css";

const when = (v) => (v ? new Date(v).toLocaleString("en-CA", { timeZone: "America/Toronto", weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "Never");
const ago = (v) => {
  if (!v) return "never";
  const d = Math.round((Date.now() - new Date(v).getTime()) / 86400000);
  return d <= 0 ? "today" : d === 1 ? "yesterday" : `${d} days ago`;
};

const TONE_CLASS = { bad: "ax-bad", warn: "ax-warn", good: "ax-ok" };
const STATE_PILL = { good: ["ready", "Up to date"], warn: ["prod", "Needs a look"], bad: ["cancel", "Problem"] };

function Stat({ name, value, tone }) {
  return (
    <div className={s.stat}>
      <span>{name}</span>
      <b className={TONE_CLASS[tone]}>{value}</b>
    </div>
  );
}

function StatusCard({ id, title, schedule, state, stateLabel, children, action, delay }) {
  const [tone, label] = STATE_PILL[state] || STATE_PILL.good;
  return (
    <Card id={id} className={`${s.card} ax-lift ax-rise ${delay}`}>
      <div className={s.cardTop}>
        <h2 className="ax-cap" style={{ margin: 0 }}>{title}</h2>
        <Pill tone={tone}>{stateLabel || label}</Pill>
      </div>
      <p className={s.when} style={{ margin: 0 }}><Clock size={13} aria-hidden="true" /> {schedule}</p>
      <div className={s.stats}>{children}</div>
      {action}
    </Card>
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

  if (error) return <Card><ErrorState title="Could not load the sync status" onRetry={load}>{error}</ErrorState></Card>;
  if (!data) {
    return (
      <div className={s.cards} aria-busy="true" aria-label="Loading sync status…">
        {Array.from({ length: 4 }, (_, i) => <Skeleton key={i} h={190} r={14} />)}
        <span className="ax-sr">Loading sync status…</span>
      </div>
    );
  }

  const { schedules, sinalite, prices, ss, catalog } = data;
  const run = sinalite?.lastRun;
  const runState = sinalite?.error ? "bad" : !run ? "warn" : run.status === "success" ? "good" : run.status === "partial_success" ? "warn" : "bad";
  const priceState = prices?.error ? "bad" : prices.missing > 0 || prices.stale ? "warn" : "good";
  const ssState = ss?.error ? "bad" : !ss.connected ? "bad" : ss.olderThanWeek > 0 ? "warn" : "good";
  const local = (mode) => (mode === "local" ? " (this computer: local test file)" : "");

  return (
    <div className="ax-col" style={{ gap: 16 }}>
      <div className={s.cards}>
        <StatusCard id="sinalite-catalogue" delay="d1" title="SinaLite catalogue" schedule={`${schedules.catalogue.every} · next ${when(schedules.catalogue.next)}`} state={runState}
          action={<a href="#sinalite-sync" className={s.link}>Sync now and run history ↓</a>}>
          {sinalite?.error ? <Stat name="Status" value={sinalite.error} tone="bad" /> : !run ? <Stat name="Last run" value="No runs recorded" tone="warn" /> : <>
            <Stat name="Last run" value={when(run.startedAt)} />
            <Stat name="Result" value={run.status.replace("_", " ")} tone={runState} />
            <Stat name="Products processed" value={`${run.processed}${run.failed ? `, ${run.failed} failed` : ""}`} tone={run.failed ? "warn" : undefined} />
            {run.seconds !== null && <Stat name="Took" value={`${run.seconds}s`} />}
          </>}
        </StatusCard>

        <StatusCard id="price-check" delay="d2" title="Print prices (daily check)" schedule={`${schedules.prices.every} · next ${when(schedules.prices.next)}`} state={priceState}
          action={<a href="#starting-prices" className={s.link}>Run price calculation ↓</a>}>
          {prices?.error ? <Stat name="Status" value={prices.error} tone="bad" /> : <>
            <Stat name="Last priced" value={prices.priced.newest ? `${when(prices.priced.newest)}${local(prices.storeMode)}` : "Never"} tone={prices.stale ? "warn" : undefined} />
            <Stat name="Products with a starting price" value={prices.saved} />
            <Stat name="Visible products without one" value={prices.missing} tone={prices.missing ? "warn" : "good"} />
            <Stat name="Cheapest option searched over a week ago" value={prices.olderThanWeek} />
          </>}
        </StatusCard>

        <StatusCard id="ss-catalogue" delay="d3" title="S&S apparel (costs, colours, sizes)" schedule="Not automatic: refreshed when you refresh a product" state={ssState}
          action={<Link href="/admin/apparel/ss" className={s.link}>Open S&S Catalog <ArrowRight size={13} aria-hidden="true" /></Link>}>
          {ss?.error ? <Stat name="Status" value={ss.error} tone="bad" /> : <>
            <Stat name="S&S account" value={ss.connected ? "Connected" : "No API keys"} tone={ss.connected ? "good" : "bad"} />
            <Stat name="Products added" value={`${ss.products} (${ss.visible} visible)${local(ss.storeMode)}`} />
            <Stat name="Oldest refresh" value={ss.refreshed.oldest ? ago(ss.refreshed.oldest) : "Never"} tone={ss.olderThanWeek ? "warn" : undefined} />
            <Stat name="Not refreshed for over a week" value={ss.olderThanWeek} tone={ss.olderThanWeek ? "warn" : "good"} />
          </>}
        </StatusCard>

        <StatusCard id="ss-stock" delay="d4" title="S&S stock" schedule="Live: checked when a customer prices or orders, reused for 15 minutes" state="good" stateLabel="Live">
          <Stat name="Source" value="S&S API, read only" />
          <Stat name="Too few in stock" value="Customer is told before paying" />
        </StatusCard>
      </div>

      <Card id="catalogue-health" className={`${s.health} ax-rise d5`}>
        <CardHead
          title="Print catalogue"
          sub="Moved here from the dashboard"
          right={<Button variant="ghost" size="sm" icon={RefreshCw} onClick={load}>Refresh figures</Button>}
        />
        {catalog?.error ? <div className="ax-card-body ax-bad">{catalog.error}</div> : <>
          <div className={s.tiles}>
            {[
              ["Products", catalog.products, `${catalog.synced} synced · ${catalog.custom} custom`, "/admin/products?type=synced"],
              ["Visible", catalog.visible, `${catalog.hidden} hidden`, "/admin/products?type=synced"],
              ["Need info", catalog.needsAttention, catalog.products ? `${Math.round(((catalog.products - catalog.needsAttention) / catalog.products) * 100)}% complete` : "", "/admin/products?attention=true"],
              ["Categories", catalog.categories, `${catalog.parents} top · ${catalog.subs} sub · ${catalog.leafs} third level`, "/admin/categories?tab=taxonomy"],
            ].map(([name, value, sub, href]) => (
              <Link key={name} href={href} className={s.tile}>
                <span className="ax-cap">{name}</span>
                <b className="ax-num">{value}</b>
                <small>{sub}</small>
              </Link>
            ))}
          </div>
          {catalog.attention.length > 0 && (
            <div style={{ borderTop: "1px solid var(--sep)" }}>
              <div className="ax-cap" style={{ padding: "12px 16px 4px" }}>Products that need information ({catalog.needsAttention})</div>
              {catalog.attention.map((p) => (
                <div key={p.id} className="ax-lrow">
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ fontWeight: 600, fontSize: 13.5 }}>{p.name}</div>
                    <div className="ax-ter ax-small">{[p.sku && `SKU ${p.sku}`, p.category].filter(Boolean).join(" · ")}</div>
                  </div>
                  <Button variant="ghost" size="sm" href={`/admin/products/${p.id}`}>Add info</Button>
                </div>
              ))}
              {catalog.needsAttention > catalog.attention.length && (
                <div style={{ padding: "4px 16px 14px" }}>
                  <Link href="/admin/products?attention=true" className={s.link}>View all {catalog.needsAttention} →</Link>
                </div>
              )}
            </div>
          )}
        </>}
      </Card>
    </div>
  );
}
