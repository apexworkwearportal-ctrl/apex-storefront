"use client";
// Admin → Google → Search Console: how the live site does in Google Search (Search Console), and
// which property to read. Data: /api/admin/search-console (read only; sitemaps send/remove are the
// only actions that change anything at Google, and only on the live site).
import { useEffect, useRef, useState } from "react";
import { Package, RefreshCw, Search, Send } from "lucide-react";
import { adminFetch } from "@/lib/admin-fetch";
import { Button, Card, CardHead, Input, Label, Note, PageHeader, Pill, Select, SkeletonPage, Stat, Table, cx, useConfirm } from "@/components/admin/ui";
import styles from "./page.module.css";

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
  if (value === null || value === undefined) return <span className="ax-ter">No earlier figures</span>;
  const good = better === "up" ? value >= 0 : value <= 0;
  const text = unit === "places" ? `${value >= 0 ? "Up" : "Down"} ${Math.abs(value)} place${Math.abs(value) === 1 ? "" : "s"}` : `${value >= 0 ? "Up" : "Down"} ${Math.abs(value)}%`;
  return <span className={good ? "ax-ok" : "ax-bad"} style={{ fontWeight: 600 }}>{text} vs previous period</span>;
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
        <line x1="0" x2={W} y1={H - 1} y2={H - 1} style={{ stroke: "var(--sep)" }} />
        {series.map((d, i) => {
          const bh = (d.clicks / max) * (H - 8);
          return (
            <g key={d.day} onMouseEnter={() => setHover(i)} onFocus={() => setHover(i)} onBlur={() => setHover(null)} tabIndex={0} role="img" aria-label={`${day(d.day)}: ${num(d.clicks)} clicks, ${num(d.impressions)} impressions`} style={{ outline: "none" }}>
              <rect x={i * bw} y="0" width={bw} height={H} fill="transparent" />
              <rect x={i * bw + bw * 0.15} y={H - 1 - bh} width={Math.max(1, bw * 0.7)} height={bh} rx={Math.min(3, bw * 0.2)} style={{ fill: hover === i ? "var(--acc)" : "var(--blue)" }} opacity={hover === null || hover === i ? 1 : 0.45} />
            </g>
          );
        })}
      </svg>
      <div className="ax-spread ax-ter ax-small" style={{ marginTop: 6 }}>
        <span>{day(series[0].day)}</span><span>{day(series.at(-1).day)}</span>
      </div>
      <div aria-live="polite" className="ax-small" style={{ minHeight: 18, fontWeight: 600, marginTop: 4 }}>
        {h ? `${day(h.day)}: ${num(h.clicks)} clicks, ${num(h.impressions)} impressions` : <span className="ax-ter" style={{ fontWeight: 400 }}>Point at a day to see its figures.</span>}
      </div>
    </div>
  );
}

function SearchSection({ search, onSetup }) {
  if (!search?.connected) {
    return (
      <Card pad className="ax-rise d1 ax-col" style={{ gap: 10 }}>
        <h2 className="ax-t3 ax-row"><Search size={17} aria-hidden="true" /> Google Search</h2>
        {search?.reason === "no_property"
          ? <Note tone="info">Not connected yet. Choose your Search Console property in <Button variant="plain" size="sm" onClick={onSetup}>Property</Button> below.</Note>
          : <Note tone="bad">{search?.error || "Couldn't read Search Console."}</Note>}
      </Card>
    );
  }
  return (
    <section className="ax-col" style={{ gap: 14 }}>
      <div className="ax-spread" style={{ alignItems: "baseline" }}>
        <h2 className="ax-t3 ax-row"><Search size={17} aria-hidden="true" /> Google Search, last {search.days} days</h2>
        <span className="ax-ter ax-small">{day(search.from)} to {day(search.to)} · {search.property} · newest days can still change</span>
      </div>
      <div className="ax-grid4">
        <Stat className="d1" label="Clicks" value={num(search.clicks)} foot={<Change value={search.change.clicks} />} />
        <Stat className="d2" label="Times shown" value={num(search.impressions)} foot={<Change value={search.change.impressions} />} />
        <Stat className="d3" label="Click rate" value={pctText(search.ctr)} foot={<Change value={search.change.ctr} />} />
        <Stat className="d4" label="Average position" value={search.position ?? "—"} foot={<Change value={search.change.position} unit="places" />} />
      </div>
      <Card pad className="ax-rise d2 ax-col" style={{ gap: 10 }}>
        <h3 className="ax-t3">Clicks from Google by day</h3>
        <ClicksChart series={search.series} />
      </Card>
      <div className="ax-grid2">
        <Card className="ax-rise d3" style={{ minWidth: 0, overflow: "hidden" }}>
          <CardHead title="Top searches" />
          {search.topQueries.length ? (
            <Table head={["Search", { label: "Clicks", right: true }, { label: "Shown", right: true }, { label: "Position", right: true }]}>
              {search.topQueries.map((q) => (
                <tr key={q.key}><td>{q.key}</td><td className="r ax-num">{num(q.clicks)}</td><td className="r ax-num">{num(q.impressions)}</td><td className="r ax-num">{q.position}</td></tr>
              ))}
            </Table>
          ) : <p className="ax-card-body ax-ter" style={{ margin: 0 }}>No searches yet.</p>}
        </Card>
        <Card className="ax-rise d3" style={{ minWidth: 0, overflow: "hidden" }}>
          <CardHead title="Top pages" />
          {search.topPages.length ? (
            <Table head={["Page", { label: "Clicks", right: true }, { label: "Shown", right: true }, { label: "Position", right: true }]}>
              {search.topPages.map((p) => {
                let path = p.key;
                try { const u = new URL(p.key); path = `${u.hostname === "www.apexworkwear.ca" ? "" : u.hostname}${u.pathname}${u.search}`; } catch { /* keep */ }
                return <tr key={p.key}><td style={{ maxWidth: 260, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}><a href={p.key} target="_blank" rel="noreferrer" className="ax-acc">{path}</a></td><td className="r ax-num">{num(p.clicks)}</td><td className="r ax-num">{num(p.impressions)}</td><td className="r ax-num">{p.position}</td></tr>;
              })}
            </Table>
          ) : <p className="ax-card-body ax-ter" style={{ margin: 0 }}>No pages yet.</p>}
        </Card>
      </div>
      <Card pad className="ax-rise d4 ax-col" style={{ gap: 8 }}>
        <h3 className="ax-t3">Clicks by device</h3>
        <div className="ax-row" style={{ gap: 20, fontSize: 13 }}>
          {search.devices.map((d) => <span key={d.key}><strong style={{ textTransform: "capitalize" }}>{d.key.toLowerCase()}</strong>: {num(d.clicks)} clicks ({pctText(search.clicks ? d.clicks / search.clicks : 0)})</span>)}
        </div>
      </Card>
    </section>
  );
}

// ---------------------------------------------------------------------------------------------
// Product pages in Google
// ---------------------------------------------------------------------------------------------
const STATUS = {
  on_google: { text: "On Google", tone: "ready", help: "In Google Search. People can find it." },
  unknown: { text: "Google hasn't found it", tone: "cancel", help: "Google hasn't come across this address yet. Sending the sitemaps and linking to the page fixes this over days or weeks." },
  discovered: { text: "Found, not read yet", tone: "prod", help: "Google knows the address but hasn't visited it yet. Usually clears on its own; a newer site waits longer." },
  crawled: { text: "Read, not shown", tone: "prod", help: "Google visited the page but chose not to list it for now, often because it looks too similar to other pages or has little unique text." },
  excluded: { text: "Left out", tone: "cancel", help: "Left out for a specific reason (see the reason column): for example a duplicate of another address, a redirect, or not found." },
  unchecked: { text: "Not checked yet", tone: "done", help: "The site hasn't asked Google about this page yet. Pages are checked daily, a few hundred at a time." },
};
const FILTERS = [["all", "All"], ["on_google", "On Google"], ["not", "Not on Google"], ["unchecked", "Not checked yet"]];
const PAGE_SIZE = 50;

function StatusPill({ status }) {
  const s = STATUS[status] || STATUS.unchecked;
  return <Pill tone={s.tone} title={s.help} style={{ whiteSpace: "nowrap" }}>{s.text}</Pill>;
}

const TONE_VAR = { green: "var(--green)", red: "var(--red)", gray: "var(--gray)" };
function CountCard({ name, value, total, color, active, onClick }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={active} className="ax-card ax-lift ax-rise"
      style={{ padding: "16px 18px", textAlign: "left", cursor: "pointer", border: 0, boxShadow: active ? `inset 0 0 0 2px ${TONE_VAR[color]}, var(--sh)` : undefined, display: "flex", flexDirection: "column", gap: 6, font: "inherit", color: "inherit" }}>
      <span className="ax-cap">{name}</span>
      <span className="ax-num" style={{ fontSize: 28, lineHeight: "34px", fontWeight: 700, color: TONE_VAR[color] }}>{num(value)}</span>
      {total ? <span className="ax-ter ax-small">{Math.round((value / total) * 100)}% of {num(total)} product pages</span> : null}
    </button>
  );
}

function SitemapBox({ idx, busy, onSend, onRemove }) {
  const missing = idx.sitemaps.ours.filter((s) => !s.google);
  const allowed = idx.canSend && idx.sendFromHere;
  return (
    <Card className="ax-rise d3" style={{ minWidth: 0 }}>
      <CardHead
        title="Sitemaps"
        sub="The list of pages Google reads. The site keeps these lists up to date by itself. Sending them tells Google to read them; Google then visits new pages over the following days."
        right={<Button variant="primary" size="sm" icon={Send} onClick={onSend} loading={busy === "send"} disabled={!!busy || !allowed}>{missing.length ? "Send sitemaps to Google…" : "Send sitemaps again…"}</Button>}
      />
      <div className="ax-card-body ax-col" style={{ gap: 8 }}>
        {!idx.sendFromHere && <Note tone="warn">Sending and removing sitemaps works on the live site only, so testing on this computer never changes the real Search Console.</Note>}
        {idx.permissionError && <Note tone="warn">Couldn&apos;t check the site&apos;s access in Search Console: {idx.permissionError}</Note>}
        {!idx.permissionError && !idx.canSend && <Note tone="warn">To let the site send sitemaps, Google needs &quot;Full&quot; access: in Search Console → Settings → Users and permissions, change {idx.clientEmail || "the site's Google account"} from {idx.permissionLevel === "siteRestrictedUser" ? "Restricted" : "its current access"} to Full. Reading figures works either way.</Note>}
        {idx.sitemapError && <Note tone="warn">{idx.sitemapError}</Note>}
        {idx.sitemaps.ours.map((s) => (
          <div key={s.url} className="ax-spread ax-small" style={{ padding: "8px 0", borderTop: "1px solid var(--sep)" }}>
            <a href={s.url} target="_blank" rel="noreferrer" className="ax-acc" style={{ fontWeight: 600 }}>{s.url.replace("https://www.apexworkwear.ca", "")}</a>
            {s.google
              ? <span className="ax-ter">{num(s.google.submitted)} pages · sent {when(s.google.lastSubmitted)} · read by Google {when(s.google.lastDownloaded)}{s.google.errors ? ` · ${s.google.errors} errors` : ""}{s.google.isPending ? " · waiting for Google" : ""}</span>
              : <span className="ax-bad" style={{ fontWeight: 600 }}>Google doesn&apos;t have this one yet</span>}
          </div>
        ))}
        {idx.sitemaps.others.map((s) => (
          <div key={s.path} className="ax-spread ax-small" style={{ padding: "8px 0", borderTop: "1px solid var(--sep)" }}>
            <span>{s.path} <span className="ax-ter">(old, not one of the site&apos;s sitemaps · {num(s.submitted)} pages · read {when(s.lastDownloaded)})</span></span>
            {allowed && <Button variant="ghost" size="sm" onClick={() => onRemove(s.path)} disabled={!!busy}>{busy === s.path ? "Removing…" : "Remove from Google's list…"}</Button>}
          </div>
        ))}
      </div>
    </Card>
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
  const confirmAsk = useConfirm();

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
  const send = async () => {
    if (!(await confirmAsk({ title: "Send the sitemaps to Google?", body: "Send the site's two sitemaps to Google Search Console? This tells Google to read them; nothing on the website changes.", confirmLabel: "Send sitemaps" }))) return;
    post("send", { action: "sendSitemaps" }, () => ({ ok: "Sitemaps sent. Google usually reads them within a day or two; new pages then appear over the following days or weeks." }));
  };
  const remove = async (path) => {
    if (!(await confirmAsk({ title: "Remove this sitemap?", body: `Take ${path} off Google's sitemap list? Pages already in Google stay there.`, confirmLabel: "Remove", danger: true }))) return;
    post(path, { action: "removeSitemap", path }, () => ({ ok: "Removed from Google's list." }));
  };

  if (error) return <Card pad className="ax-col" style={{ gap: 10 }}><h2 className="ax-t3">Product pages in Google</h2><Note tone="bad">{error}</Note></Card>;
  if (!idx) return <Card pad className="ax-row ax-ter" aria-busy="true"><RefreshCw size={15} aria-hidden="true" style={{ animation: "ax-spin 1s linear infinite" }} /> Loading product pages… (asks Google for clicks on every page)</Card>;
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
    <section className="ax-col" style={{ gap: 14 }}>
      <div className="ax-spread">
        <div>
          <h2 className="ax-t3 ax-row"><Package size={17} aria-hidden="true" /> Product pages in Google</h2>
          <p className="ax-ter ax-small" style={{ margin: "2px 0 0" }}>Checked with Google every day. Last check: {when(idx.lastCheck)}.{idx.clicksFrom ? ` Clicks: ${day(idx.clicksFrom)} to ${day(idx.clicksTo)}.` : ""}</p>
        </div>
        <Button variant="ghost" icon={RefreshCw} onClick={check} loading={busy === "check" || idx.running} disabled={!!busy || idx.running}>
          {busy === "check" || idx.running ? "Checking… about a minute" : "Check now"}
        </Button>
      </div>
      {msg && (msg.error ? <Note tone="bad">{msg.error}</Note> : <Note tone="ok">{msg.ok}</Note>)}
      <div className="ax-grid4">
        <CountCard name="On Google" value={c.on_google} total={c.total} color="green" active={filter === "on_google"} onClick={() => { setFilter("on_google"); setShown(PAGE_SIZE); }} />
        <CountCard name="Not on Google" value={c.not_on_google} total={c.total} color="red" active={filter === "not"} onClick={() => { setFilter("not"); setShown(PAGE_SIZE); }} />
        <CountCard name="Not checked yet" value={c.unchecked} total={c.total} color="gray" active={filter === "unchecked"} onClick={() => { setFilter("unchecked"); setShown(PAGE_SIZE); }} />
        <Stat label="Clicks to product pages" value={num(idx.clicks)} foot={`${num(idx.impressions)} times shown · last 28 days`} />
      </div>
      {idx.clicksError && <Note tone="warn">Clicks per page couldn&apos;t be read: {idx.clicksError}</Note>}
      <div className={cx(notReasons.length > 0 && "ax-grid2")} style={{ alignItems: "start" }}>
        {notReasons.length > 0 && (
          <Card pad className="ax-rise d2 ax-col" style={{ gap: 8, minWidth: 0 }}>
            <h3 className="ax-t3">Why pages aren&apos;t on Google</h3>
            {c.via_shopping > 0 && <p className="ax-small" style={{ margin: 0, color: "var(--blue)" }}><strong>{num(c.via_shopping)}</strong> of these still get shown in Google through your Google Merchant listings (Shopping results). Their clicks are counted below.</p>}
            {notReasons.map((s) => <div key={s} className={cx("ax-row ax-small", styles.reasonRow)}><span className={cx("ax-row", styles.reasonStatus)}><StatusPill status={s} /> <strong className="ax-num">{num(c[s])}</strong></span><span className="ax-ter">{STATUS[s].help}</span></div>)}
          </Card>
        )}
        <SitemapBox idx={idx} busy={busy} onSend={send} onRemove={remove} />
      </div>
      <Card className="ax-rise d4" style={{ minWidth: 0, overflow: "hidden" }}>
        <CardHead title="Top product pages" sub={`${num(rows.length)} page${rows.length === 1 ? "" : "s"}`} />
        <div className="ax-card-body ax-row" style={{ gap: 8 }}>
          <div role="group" aria-label="Show" className="ax-row" style={{ gap: 6 }}>
            {FILTERS.map(([k, t]) => <button key={k} type="button" aria-pressed={filter === k} onClick={() => { setFilter(k); setShown(PAGE_SIZE); }} className={cx("ax-chip", filter === k && "on")}>{t}</button>)}
          </div>
          <Select aria-label="Product type" value={kind} onChange={(e) => { setKind(e.target.value); setShown(PAGE_SIZE); }} style={{ width: "auto" }}>
            <option value="all">Print and apparel</option><option value="print">Print</option><option value="apparel">Apparel</option>
          </Select>
          <Select aria-label="Sort by" value={sort} onChange={(e) => setSort(e.target.value)} style={{ width: "auto" }}>
            <option value="clicks">Most clicks</option><option value="impressions">Most shown</option><option value="name">Name</option>
          </Select>
          <Input type="search" aria-label="Find a product" value={q} onChange={(e) => { setQ(e.target.value); setShown(PAGE_SIZE); }} placeholder="Find a product…" style={{ flex: "1 1 180px", width: "auto" }} />
        </div>
        <Table className={styles.wideTbl} head={["Product", "In Google", "Google's reason", "Google last visited", { label: "Clicks", right: true }, { label: "Shown", right: true }, { label: "Position", right: true }]}>
          {rows.slice(0, shown).map((r) => (
            <tr key={r.path}>
              <td style={{ maxWidth: 300 }}><a href={`https://www.apexworkwear.ca${r.path}`} target="_blank" rel="noreferrer" className="ax-acc" style={{ fontWeight: 600 }}>{r.name}</a><div className="ax-ter" style={{ fontSize: 11.5 }}>{r.path} · {r.kind}</div></td>
              <td><StatusPill status={r.status} />{r.viaShopping && <div title="Google shows this product from your Google Merchant listing (Shopping results), even though the page itself isn't in normal search results yet." style={{ fontSize: 11.5, color: "var(--blue)", fontWeight: 600, marginTop: 3 }}>Shown via Google Shopping</div>}</td>
              <td className="ax-ter ax-small" style={{ maxWidth: 220 }}>{r.status === "unchecked" ? "" : r.coverage}{r.googleCanonical && r.googleCanonical !== `https://www.apexworkwear.ca${r.path}` ? <div>Google uses: {r.googleCanonical.replace("https://www.apexworkwear.ca", "")}</div> : null}</td>
              <td className="ax-small">{r.status === "unchecked" ? "" : r.lastCrawl ? when(r.lastCrawl) : "never"}</td>
              <td className="r ax-num">{num(r.clicks)}</td>
              <td className="r ax-num">{num(r.impressions)}</td>
              <td className="r ax-num">{r.position ?? "—"}</td>
            </tr>
          ))}
        </Table>
        <div className="ax-col" style={{ gap: 10, padding: "12px 16px 16px", alignItems: "center" }}>
          {rows.length > shown && <Button variant="ghost" onClick={() => setShown((n) => n + PAGE_SIZE)}>Show {Math.min(PAGE_SIZE, rows.length - shown)} more</Button>}
          <p className="ax-help" style={{ margin: 0, alignSelf: "stretch" }}>Google has no button for adding a product page instantly (its instant-indexing tool is only allowed for job ads and livestreams). Pages get in through the sitemaps and links, which Google reads on its own schedule.</p>
        </div>
      </Card>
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
    <section ref={sectionRef} style={{ scrollMarginTop: 80, maxWidth: 680 }}>
      <Card pad className="ax-col" style={{ gap: 12 }}>
        <h2 className="ax-t3">Property</h2>
        <Label label="Search Console property" htmlFor="sc-site">
          <Input id="sc-site" value={site} onChange={(e) => setSite(e.target.value)} placeholder="https://www.apexworkwear.ca/ or sc-domain:apexworkwear.ca" />
        </Label>
        <Button variant="ghost" size="sm" onClick={findSites} disabled={!!busy} style={{ alignSelf: "flex-start" }}>{busy === "find" ? "Looking…" : "Find properties the site can read"}</Button>
        {sites && (sites.sites.length
          ? <div className="ax-col" style={{ gap: 6 }}>{sites.sites.map((s) => <Button key={s.siteUrl} variant="ghost" size="sm" onClick={() => setSite(s.siteUrl)} style={{ justifyContent: "space-between" }}><span>{s.siteUrl}</span><span className="ax-ter" style={{ fontWeight: 400 }}>{s.permissionLevel.replace("site", "").replace("User", " user")}</span></Button>)}</div>
          : <Note tone="warn">The site&apos;s Google account ({sites.clientEmail}) can&apos;t see any property yet. In Search Console → Settings → Users and permissions → Add user, enter that email with Restricted access, then try again.</Note>)}
        <p className="ax-help" style={{ margin: 0 }}>Uses the Google key already saved for Google Merchant (Settings › Integrations). Read only: nothing is changed in Search Console.</p>
        <div className="ax-row" style={{ gap: 10 }}>
          <Button variant="primary" onClick={save} disabled={!!busy}>{busy === "save" ? "Saving…" : "Save property"}</Button>
          {msg?.ok && <span role="status" className="ax-ok" style={{ fontWeight: 600, fontSize: 13 }}>{msg.ok}</span>}
          {msg?.error && <span role="alert" className="ax-bad" style={{ fontSize: 13 }}>{msg.error}</span>}
        </div>
      </Card>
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
    <>
      <PageHeader
        title="Search Console"
        subtitle="How the site and its product pages show in Google Search."
        actions={<Button variant="ghost" icon={RefreshCw} onClick={() => reload(true)} loading={loading}>Refresh</Button>}
      />
      {error && <Note tone="bad">{error}</Note>}
      {!data && !error && <SkeletonPage cards={2} />}
      {data && (
        <>
          <SearchSection search={data.search} onSetup={() => settingsRef.current?.scrollIntoView({ behavior: "smooth" })} />
          {data.settings.searchConsoleSite && <ProductPagesSection reloadKey={reloadKey} freshRef={freshRef} />}
          <SettingsSection settings={data.settings} onSaved={() => reload(true)} sectionRef={settingsRef} />
        </>
      )}
      {data && loading ? <span className="ax-sr" role="status">Refreshing…</span> : null}
    </>
  );
}
