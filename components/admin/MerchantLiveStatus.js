"use client";

// Live Merchant Center status (read-only from Google): every item's approval, issues, clicks,
// Google's price suggestions, and which website product it belongs to.
// Admin → Google → Merchant status (app/[lang]/(site)/admin/merchant, ?tab=status).
import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ChevronDown, ChevronRight, ExternalLink, Link2, RefreshCw, Search, TrendingUp } from "lucide-react";
import { adminFetch } from "@/lib/admin-fetch";
import { Button, Card, CardHead, Chip, Input, Note, PageHeader, Pill, SkeletonCard, Stat, Table, cx } from "@/components/admin/ui";
import styles from "@/app/[lang]/(site)/admin/merchant/merchant.module.css";

const SOURCE_LABEL = { ss: "S&S apparel", print: "Print", apparel: "Apparel Catalog" };
const STATUS = {
  approved: { label: "Approved", tone: "ready" },
  pending: { label: "Pending", tone: "pending" },
  disapproved: { label: "Disapproved", tone: "cancel" },
  not_listed: { label: "Not showing", tone: "done" },
};
const SEVERITY = { DISAPPROVED: styles.sevDisapproved, DEMOTED: styles.sevDemoted, NOT_IMPACTED: styles.sevNone };
const editHref = (m) => (!m ? null : m.source === "print" ? `/admin/products/${m.productId}` : m.source === "apparel" ? `/admin/apparel/${m.productId}` : "/admin/apparel/ss");
const money = (n, c) => (n === null || n === undefined ? "—" : `$${Number(n).toFixed(2)}${c && c !== "CAD" ? ` ${c}` : ""}`);
const pct = (f) => (f === null || f === undefined ? "" : `${f > 0 ? "+" : ""}${Math.round(f * 100)}%`);
const num = (n) => (n === null || n === undefined ? "—" : Number(n).toLocaleString("en-CA"));
const TITLE = "Merchant status";
const SUBTITLE = "Live status of every product in Google Merchant Center, with the reason when one is held back.";

function Badge({ status }) {
  const s = STATUS[status] || STATUS.not_listed;
  return <Pill tone={s.tone} style={{ whiteSpace: "nowrap" }}>{s.label}</Pill>;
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

  const refreshBtn = <Button variant="ghost" icon={RefreshCw} onClick={() => load(true)} loading={loading}>Refresh</Button>;

  if (!data && loading) return <><PageHeader title={TITLE} subtitle={SUBTITLE} actions={refreshBtn} /><SkeletonCard rows={6} /></>;
  if (data && !data.connected) {
    return (
      <>
        <PageHeader title={TITLE} subtitle={SUBTITLE} actions={refreshBtn} />
        <Note tone="warn" title="Live status from Merchant Center" action={<Button variant="ghost" href="/admin/settings?tab=integrations">Open integrations</Button>}>
          {data.reason || "Not connected."} Upload the Google key in Settings › Integrations to see
          each product&apos;s approval, issues, clicks and price suggestions here.
        </Note>
      </>
    );
  }

  const s = data?.summary;
  const filters = s ? [
    ["all", "All", s.total], ["disapproved", "Disapproved", s.disapproved], ["pending", "Pending", s.pending],
    ["issues", "With issues", s.withIssues], ["price", "Price tips", s.priceTips], ["clicks", "Getting clicks", null],
    ["unlinked", "Not linked", s.needsLink],
  ] : [];

  return (
    <>
      <PageHeader title={TITLE} subtitle={SUBTITLE} actions={refreshBtn}>
        {data?.fetchedAt && <p className="ax-ter ax-small" style={{ margin: "4px 0 0" }}>Account {data.merchantId} · updated {new Date(data.fetchedAt).toLocaleString("en-CA")} · clicks for {data.period?.from} to {data.period?.to}</p>}
      </PageHeader>

      {(error || data?.error) && <Note tone="bad">{error || data.error}</Note>}
      {data?.errors && Object.keys(data.errors).filter((k) => k !== "products").length > 0 && (
        <Note tone="warn">
          <details>
            <summary style={{ cursor: "pointer" }}>Some details couldn&apos;t be loaded</summary>
            <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>
              {Object.entries(data.errors).filter(([k]) => k !== "products").map(([k, v]) => <li key={k}><strong>{k}</strong>: {v}</li>)}
            </ul>
          </details>
        </Note>
      )}

      {s && (
        <>
          <div className="ax-grid4">
            <Stat className="d1" label="In Merchant Center" value={num(s.total)} foot="Items Google has" />
            <Stat className="d2" label="Approved" value={num(s.approved)} foot="Showing on Google" tone="up" />
            <Stat className="d3" label="Pending" value={num(s.pending)} foot="Waiting for Google" />
            <Stat className="d4" label="Disapproved" value={num(s.disapproved)} foot={s.demoted ? `${s.demoted} demoted` : "Not showing"} tone={s.disapproved ? "down" : undefined} />
            <Stat className="d5" label="Clicks (30 days)" value={num(s.clicks)} foot={`${num(s.impressions)} impressions`} />
            <Stat className="d6" label="Price tips" value={num(s.priceTips)} foot="Google suggests a price" />
            {s.notInGoogle > 0 && <Stat className="d6" label="Not in Google yet" value={num(s.notInGoogle)} foot="website feed items" />}
          </div>

          <Note tone={s.needsLink ? "info" : "ok"}>
            <div className={styles.linkBanner}>
              <span style={{ flex: "1 1 300px" }}>
                <strong>{num(s.linked)}</strong> of {num(s.total)} Google items are matched to products on this website (by SKU, feed or page link).
                {s.needsLink ? <> <strong>{num(s.needsLink)}</strong> still need linking (saves the item ID and Google&apos;s price in each product&apos;s Google Merchant tab).</> : " All linked."}
              </span>
              {s.needsLink > 0 && (
                <Button variant="primary" size="sm" icon={Link2} loading={linking === "__all"} disabled={Boolean(linking)} onClick={linkAll}>Link all {num(s.needsLink)}</Button>
              )}
              {note && <span role="status" className="ax-ok" style={{ fontWeight: 600 }}>{note}</span>}
            </div>
          </Note>

          <Card className="ax-rise d4" style={{ overflow: "hidden" }}>
            <CardHead
              title="Items in Merchant Center"
              sub={data.dataSources?.length > 0 ? <><strong>Data sources:</strong> {data.dataSources.map((d) => `${d.name} (${d.type}${d.input ? `, ${d.input.toLowerCase()}` : ""})`).join(" · ")}</> : null}
            />
            <div className="ax-card-body">
              <div className={styles.toolbar}>
                {filters.map(([k, l, n]) => <Chip key={k} on={filter === k} count={n ?? undefined} onClick={() => setFilter(k)}>{l}</Chip>)}
                <span className={styles.search} style={{ marginLeft: "auto" }}>
                  <Search size={14} aria-hidden="true" />
                  <Input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search title or ID" aria-label="Search title or ID" />
                </span>
              </div>
            </div>
            <Table className={styles.wideTbl} head={["", "Product", "Status", { label: "Clicks", right: true }, { label: "Impr.", right: true }, "Price", "Website"]}>
              {items.slice(0, 400).map((it) => {
                const isOpen = open === it.offerId;
                return (
                  <Fragment key={it.offerId}>
                    <tr style={{ verticalAlign: "top" }}>
                      <td>{it.image ? <img src={it.image} alt="" width={40} height={40} className={styles.thumb} /> : null}</td>
                      <td style={{ maxWidth: 360 }}>
                        <button type="button" className={styles.titleBtn} aria-expanded={isOpen} onClick={() => setOpen(isOpen ? "" : it.offerId)}>
                          {isOpen ? <ChevronDown size={15} aria-hidden="true" /> : <ChevronRight size={15} aria-hidden="true" />} {it.title || it.offerId}
                        </button>
                        <div className={styles.mono}>{it.offerId}{it.dataSource ? ` · ${it.dataSource}` : ""}</div>
                        {it.issues.length > 0 && <div className="ax-warn ax-small">{it.issues.length} issue{it.issues.length === 1 ? "" : "s"}: {it.issues[0].description}</div>}
                      </td>
                      <td><Badge status={it.status} /></td>
                      <td className="r ax-num">{num(it.clicks)}</td>
                      <td className="r ax-num">{num(it.impressions)}</td>
                      <td style={{ whiteSpace: "nowrap" }}>
                        <span className="ax-num">{money(it.price, it.currency)}</span>
                        {it.insight?.suggestedPrice ? (
                          <div className="ax-acc ax-small" style={{ display: "flex", gap: 3, alignItems: "center" }} title={`Google's prediction if you charge ${money(it.insight.suggestedPrice)}: clicks ${pct(it.insight.clicksChange)}, impressions ${pct(it.insight.impressionsChange)}, conversions ${pct(it.insight.conversionsChange)}`}>
                            <TrendingUp size={12} aria-hidden="true" /> {money(it.insight.suggestedPrice)} {it.insight.clicksChange !== null ? `(${pct(it.insight.clicksChange)} clicks)` : ""}
                          </div>
                        ) : null}
                      </td>
                      <td>
                        {it.match ? (
                          <div className="ax-col" style={{ gap: 3, alignItems: "flex-start" }}>
                            <span className="ax-row" style={{ gap: 8 }}>
                              <Link href={editHref(it.match)} className="ax-acc" style={{ fontWeight: 600 }}>{SOURCE_LABEL[it.match.source]}: edit</Link>
                              {it.link && <a href={it.link} target="_blank" rel="noreferrer" className="ax-acc">page <ExternalLink size={10} aria-hidden="true" /></a>}
                            </span>
                            <span className="ax-ter ax-small">matched by {it.match.how}</span>
                            {it.needsLink && (
                              <Button variant="ghost" size="sm" icon={Link2} loading={linking === it.offerId} disabled={linking === it.offerId} onClick={() => link(it)} title="Saves this item ID (and Google's price if none is set) in the product's Google Merchant tab, so the website and Google refer to the same listing. Nothing is changed in Google.">
                                Link to this product
                              </Button>
                            )}
                          </div>
                        ) : <span className="ax-warn">No matching page</span>}
                      </td>
                    </tr>
                    {isOpen && (
                      <tr>
                        <td data-label="" />
                        <td data-label="" colSpan={6}>
                          <div className={styles.more}>
                            {it.destinations.length > 0 && (
                              <div className="ax-row">
                                {it.destinations.map((d) => <span key={d.context} className="ax-row" style={{ gap: 4 }}>{d.context}: <Badge status={d.state} /></span>)}
                              </div>
                            )}
                            {it.issues.map((iss, n) => (
                              <div key={n} className={cx(styles.issue, SEVERITY[iss.severity])}>
                                <strong>{iss.description}</strong>
                                {iss.attribute ? <span className="ax-sub"> · {iss.attribute}</span> : null}
                                {iss.context ? <span className="ax-sub"> · {iss.context}</span> : null}
                                {iss.detail && <div>{iss.detail}</div>}
                                {iss.resolution && <div className="ax-sub">Fix: {iss.resolution}</div>}
                                {iss.documentation && <a href={iss.documentation} target="_blank" rel="noreferrer" className="ax-acc">Google&apos;s help <ExternalLink size={10} aria-hidden="true" /></a>}
                              </div>
                            ))}
                            {it.checks.map((c, n) => <div key={n} className="ax-warn">• {c}</div>)}
                            {it.insight?.suggestedPrice ? (
                              <div className="ax-acc">
                                Google suggests {money(it.insight.suggestedPrice)} instead of {money(it.insight.price ?? it.price)}: predicted clicks {pct(it.insight.clicksChange) || "n/a"},
                                impressions {pct(it.insight.impressionsChange) || "n/a"}, conversions {pct(it.insight.conversionsChange) || "n/a"}
                                {it.insight.effectiveness ? ` (confidence: ${it.insight.effectiveness.toLowerCase()})` : ""}.
                              </div>
                            ) : null}
                            {!it.issues.length && !it.checks.length && !it.insight?.suggestedPrice && <div className="ax-ok">No issues reported.</div>}
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </Table>
            {items.length > 400 && <p className="ax-ter ax-small" style={{ margin: 0, padding: "10px 16px" }}>Showing 400 of {items.length}. Use the filters or search.</p>}
            {!items.length && <p className="ax-ter ax-small" style={{ margin: 0, padding: "10px 16px 16px" }}>No items match.</p>}
          </Card>
        </>
      )}
    </>
  );
}
