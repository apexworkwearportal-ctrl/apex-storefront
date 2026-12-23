"use client";

// Admin → Google: Merchant status (live from Merchant Center once connected in Settings ›
// Integrations), Design images, Feed items and Feed settings. The shell's pill tabs set ?tab=
// (status | design | items | settings); this page shows that view.
// Limited "Google Merchant only" staff get Design images and Feed items.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Check, Copy, ExternalLink, RefreshCw, Rss, Search } from "lucide-react";
import { adminFetch } from "@/lib/admin-fetch";
import { useAuth } from "@/lib/auth-context";
import MerchantLiveStatus from "@/components/admin/MerchantLiveStatus";
import MerchantMockups from "@/components/admin/MerchantMockups";
import { Button, Card, Chip, Empty, Input, Label, Note, PageHeader, Pill, SkeletonCard, Table, cx } from "@/components/admin/ui";
import styles from "./merchant.module.css";

const FEED_URL = "https://www.apexworkwear.ca/api/feeds/google-merchant";
const FEEDS = [
  {
    title: "Print products (update the listings you already have)",
    url: `${FEED_URL}?source=print`,
    how: "Merchant Center → Settings → Data sources → Supplemental sources → Add supplemental product data → enter this link (daily fetch), and apply it to the data source your print listings are in. Same item IDs (SKUs), so it updates price, sale price and details of the listings already there; nothing is added twice.",
  },
  {
    title: "Apparel (new listings, one per colour)",
    url: `${FEED_URL}?source=ss,apparel`,
    how: "Merchant Center → Settings → Data sources → Add product source → \"Add products from a file\" → this link, daily fetch.",
  },
];
// The page's tabs. Limited "Google Merchant only" accounts get the two they can use.
const TABS = [
  { id: "status", label: "Merchant status", adminOnly: true },
  { id: "design", label: "Design images" },
  { id: "items", label: "Feed items" },
  { id: "settings", label: "Feed settings", adminOnly: true },
];
const SOURCE_LABEL = { ss: "S&S apparel", print: "Print", apparel: "Apparel Catalog" };
const editHref = (source, id) => (source === "print" ? `/admin/products/${id}` : source === "apparel" ? `/admin/apparel/${id}` : "/admin/apparel/ss");
const PRODUCT_TAB_HINT = "Each product's own Google details are on the \"Google Merchant\" tab of its edit page.";

async function api(url, options) {
  const res = await adminFetch(url, options);
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || "Request failed.");
  return json;
}

export default function AdminMerchantPage() {
  const [settings, setSettings] = useState(null);
  const [storeMode, setStoreMode] = useState("");
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");
  const [feed, setFeed] = useState(null);
  const [feedError, setFeedError] = useState("");
  const [loadingFeed, setLoadingFeed] = useState(false);
  const [filter, setFilter] = useState("all");
  const [feedQuery, setFeedQuery] = useState("");
  const [copied, setCopied] = useState("");
  const { isAdmin } = useAuth();
  const tabs = useMemo(() => TABS.filter((t) => isAdmin || !t.adminOnly), [isAdmin]);
  // The tab lives in the address (?tab=design): the shell's pill tabs change it, links and reloads keep it.
  const router = useRouter();
  const searchParams = useSearchParams();
  const tabChoice = searchParams.get("tab") || "";
  const tab = tabs.some((t) => t.id === tabChoice) ? tabChoice : tabs[0].id;
  // An unknown or not-allowed ?tab= (or staff on the bare page) shows the first allowed tab; put it in
  // the address too, so the shell's pill tabs highlight the view that is really shown.
  useEffect(() => {
    if (tabChoice === tab || (!tabChoice && tab === "status")) return;
    const url = new URL(window.location.href);
    url.searchParams.set("tab", tab);
    router.replace(`${url.pathname}${url.search}${url.hash}`, { scroll: false });
  }, [tabChoice, tab, router]);

  const loadFeed = useCallback(async () => {
    setLoadingFeed(true);
    setFeedError("");
    try {
      setFeed(await api("/api/admin/merchant/feed"));
    } catch (e) {
      setFeedError(e.message);
    } finally {
      setLoadingFeed(false);
    }
  }, []);

  useEffect(() => {
    api("/api/admin/merchant/settings").then((d) => { setSettings(d.settings); setStoreMode(d.storeMode); }).catch((e) => setMsg(e.message));
  }, []);
  // The item list is big, and its pictures are the real Google images: load it when its tab opens.
  const feedAsked = useRef(false);
  useEffect(() => {
    if (tab !== "items" || feedAsked.current) return;
    feedAsked.current = true;
    Promise.resolve().then(loadFeed);
  }, [tab, loadFeed]);
  const reloadFeed = () => { if (feedAsked.current) loadFeed(); };

  const save = async () => {
    setSaving(true);
    setMsg("");
    try {
      const d = await api("/api/admin/merchant/settings", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ settings }) });
      setSettings(d.settings);
      setMsg(d.storeMode === "local" ? "Saved (localhost: local test file only, not the live site)." : "Saved.");
      reloadFeed();
    } catch (e) {
      setMsg(e.message);
    } finally {
      setSaving(false);
    }
  };

  const items = useMemo(() => (feed?.items || []).filter((i) => filter === "all" || (filter === "problems" ? i.problems.length : i.source === filter)), [feed, filter]);
  const counts = useMemo(() => {
    const c = { all: feed?.items?.length || 0, problems: 0, ss: 0, print: 0, apparel: 0 };
    for (const i of feed?.items || []) { c[i.source] += 1; if (i.problems.length) c.problems += 1; }
    return c;
  }, [feed]);
  // Search box from the design (on top of the chips; client side only).
  const shownItems = useMemo(() => {
    const q = feedQuery.trim().toLowerCase();
    return q ? items.filter((i) => `${i.id} ${i.title}`.toLowerCase().includes(q)) : items;
  }, [items, feedQuery]);

  const setNum = (path, v) => setSettings((s) => {
    if (path === "w" || path === "h") return { ...s, standardLogo: { ...s.standardLogo, [path === "w" ? "widthIn" : "heightIn"]: v } };
    return { ...s, [path]: v };
  });

  return (
    <>
      {tab === "status" && <MerchantLiveStatus />}

      {tab === "settings" && (
        <>
          <PageHeader
            title="Feed settings"
            subtitle="The feed links to give Google, and how the feed is built."
            actions={settings ? <Button variant="primary" icon={Check} onClick={save} loading={saving}>Save settings</Button> : null}
          />
          {msg && <Note tone={/^Saved/.test(msg) ? "ok" : "bad"}>{msg}</Note>}
          <Card pad className="ax-rise d1 ax-col" style={{ gap: 14 }}>
            <h2 className="ax-t3">Feed links</h2>
            {FEEDS.map((f) => (
              <div key={f.url} className="ax-col" style={{ gap: 6 }}>
                <span className="ax-cap">{f.title}</span>
                <div className="ax-row" style={{ flexWrap: "wrap" }}>
                  <code className={styles.urlBox}>{f.url}</code>
                  <Button variant="ghost" size="sm" icon={copied === f.url ? Check : Copy} onClick={() => { navigator.clipboard?.writeText(f.url); setCopied(f.url); setTimeout(() => setCopied(""), 1500); }}>
                    {copied === f.url ? "Copied" : "Copy"}
                  </Button>
                </div>
                <span className="ax-help">{f.how}</span>
              </div>
            ))}
            <span className="ax-help">The links work once this update is live. Google fetches them once a day.</span>
          </Card>

          {settings ? (
            <Card pad className="ax-rise d2 ax-col" style={{ gap: 14 }}>
              <h2 className="ax-t3">Settings</h2>
              <div className="ax-grid4">
                <Label label="Logo width on S&S Google price (in)">
                  <Input type="number" min="0.5" max="20" step="0.5" value={settings.standardLogo.widthIn} onChange={(e) => setNum("w", e.target.value)} />
                </Label>
                <Label label="Logo height (in)">
                  <Input type="number" min="0.5" max="20" step="0.5" value={settings.standardLogo.heightIn} onChange={(e) => setNum("h", e.target.value)} />
                </Label>
                <Label label="Handling days, min">
                  <Input type="number" min="0" max="60" value={settings.minHandlingDays} onChange={(e) => setNum("minHandlingDays", e.target.value)} />
                </Label>
                <Label label="Handling days, max">
                  <Input type="number" min="0" max="60" value={settings.maxHandlingDays} onChange={(e) => setNum("maxHandlingDays", e.target.value)} />
                </Label>
              </div>
              <label className="ax-check">
                <input type="checkbox" checked={settings.printDefaultInFeed} onChange={(e) => setSettings((s) => ({ ...s, printDefaultInFeed: e.target.checked }))} />
                <span>Include print products without an automatic starting price (in-house products) in the website feed by default. Products with an automatic price are always included unless their tab turns them off.</span>
              </label>
              <span className="ax-help">
                S&amp;S items are priced on Google as one piece with a {settings.standardLogo.widthIn}″ × {settings.standardLogo.heightIn}″ front logo. The product
                page shows that same price, so Google sees a match.
              </span>
              <div className="ax-row" style={{ gap: 10 }}>
                <Button variant="primary" icon={Check} onClick={save} loading={saving}>Save settings</Button>
                {storeMode === "local" && !msg && <span className="ax-warn ax-small">Localhost: saves to a local test file only.</span>}
              </div>
            </Card>
          ) : !msg ? <SkeletonCard rows={4} /> : null}
        </>
      )}

      {/* Keeps this page's copy of the settings in step, so "Save settings" can't undo it. */}
      {tab === "design" && <MerchantMockups canSwitch={isAdmin} onProductSaved={() => { feedAsked.current = false; setFeed(null); }} onSettingsSaved={(mockup) => { setSettings((s) => (s ? { ...s, mockup } : s)); reloadFeed(); }} />}

      {tab === "items" && (
        <>
          <PageHeader
            title="Feed items"
            subtitle={`Everything the product feed sends to Google. ${PRODUCT_TAB_HINT}`}
            actions={<Button variant="ghost" icon={RefreshCw} onClick={loadFeed} loading={loadingFeed}>Refresh</Button>}
          />
          {feedError && <Note tone="bad">{feedError}</Note>}
          {feed && (
            <>
              <div className={cx(styles.toolbar, "ax-rise d1")}>
                {[["all", "All"], ["ss", SOURCE_LABEL.ss], ["print", SOURCE_LABEL.print], ["apparel", SOURCE_LABEL.apparel], ["problems", "Problems"]].map(([k, l]) => (
                  <Chip key={k} on={filter === k} count={counts[k]} onClick={() => setFilter(k)}>{l}</Chip>
                ))}
                <span className={styles.search} style={{ marginLeft: "auto" }}>
                  <Search size={14} aria-hidden="true" />
                  <Input type="search" placeholder="Search item ID or title" aria-label="Search item ID or title" value={feedQuery} onChange={(e) => setFeedQuery(e.target.value)} />
                </span>
              </div>
              <Card className="ax-rise d2" style={{ overflow: "hidden" }}>
                <div className={styles.tableScroll}>
                  <Table className={styles.wideTbl} head={["", "Item ID", "Title", { label: "Price", right: true }, "Status"]}>
                    {shownItems.slice(0, 500).map((it) => (
                      <tr key={it.id}>
                        <td>{it.image ? <img src={it.image} alt="" loading="lazy" width={36} height={45} className={cx(styles.thumb, styles.thumbTall)} /> : null}</td>
                        <td><span className={styles.mono}>{it.id}</span></td>
                        <td>
                          <div className="ax-col" style={{ gap: 2 }}>
                            <span style={{ fontWeight: 600 }}>{it.title}</span>
                            <span className="ax-ter ax-small ax-row" style={{ gap: 8 }}>
                              <span>{SOURCE_LABEL[it.source]}</span>
                              {isAdmin && <Link href={editHref(it.source, it.productId)} className="ax-acc">Edit</Link>}
                              <a href={it.link.replace("https://www.apexworkwear.ca", "")} target="_blank" rel="noreferrer" className="ax-acc">View <ExternalLink size={10} aria-hidden="true" /></a>
                            </span>
                          </div>
                        </td>
                        <td className="r" style={{ whiteSpace: "nowrap" }}><span className="ax-num">{it.price || "—"}</span></td>
                        <td>
                          {it.problems.length
                            ? <Pill tone="prod">{it.problems.join(", ")}</Pill>
                            : <Pill tone="ready">Ready</Pill>}
                        </td>
                      </tr>
                    ))}
                  </Table>
                </div>
                {shownItems.length > 500 && <p className="ax-ter ax-small" style={{ margin: 0, padding: "10px 16px" }}>Showing 500 of {shownItems.length}.</p>}
                {!shownItems.length && <Empty icon={Rss} title="No feed items match." />}
              </Card>
              {feed.skipped?.length > 0 && (
                <Card pad className="ax-rise d3">
                  <details className={styles.skipped}>
                    <summary>Not in the feed ({feed.skipped.length})</summary>
                    <ul>
                      {feed.skipped.map((s) => (
                        <li key={`${s.source}-${s.productId}`}>
                          {isAdmin ? <Link href={editHref(s.source, s.productId)} className="ax-acc">{s.name || s.productId}</Link> : (s.name || s.productId)} ({SOURCE_LABEL[s.source]}): {s.reason}
                        </li>
                      ))}
                    </ul>
                  </details>
                </Card>
              )}
            </>
          )}
          {!feed && !feedError && <SkeletonCard rows={6} />}
        </>
      )}
    </>
  );
}
