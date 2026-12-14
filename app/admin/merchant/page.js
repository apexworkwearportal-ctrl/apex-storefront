"use client";

// Admin → Google Merchant: live status from Merchant Center (once connected in Admin → Settings),
// feed settings, and a preview of every item the website feed sends.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { AlertTriangle, Check, CheckCircle2, Copy, ExternalLink, Loader2, RefreshCw } from "lucide-react";
import { adminFetch } from "@/lib/admin-fetch";
import { useAuth } from "@/lib/auth-context";
import MerchantLiveStatus from "@/components/admin/MerchantLiveStatus";
import MerchantMockups from "@/components/admin/MerchantMockups";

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
const card = { background: "#fff", border: "1px solid #E2E8F0", borderRadius: 12, padding: "1rem 1.1rem", display: "flex", flexDirection: "column", gap: "0.75rem" };
const label = { fontSize: "0.72rem", fontWeight: 700, color: "#475569", textTransform: "uppercase", letterSpacing: "0.02em" };
const hint = { fontSize: "0.82rem", color: "#64748B", margin: 0, lineHeight: 1.5 };
// The page's tabs. Limited "Google Merchant only" accounts get the two they can use.
const TABS = [
  { id: "status", label: "Google status", adminOnly: true },
  { id: "design", label: "Design images" },
  { id: "items", label: "Feed items" },
  { id: "settings", label: "Feed links & settings", adminOnly: true },
];
const SOURCE_LABEL = { ss: "S&S apparel", print: "Print", apparel: "Apparel Catalog" };
const editHref = (source, id) => (source === "print" ? `/admin/products/${id}` : source === "apparel" ? `/admin/apparel/${id}` : "/admin/apparel/ss");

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
  const [copied, setCopied] = useState("");
  const { isAdmin } = useAuth();
  const tabs = useMemo(() => TABS.filter((t) => isAdmin || !t.adminOnly), [isAdmin]);
  const [tabChoice, setTabChoice] = useState("");
  // The tab is kept in the address (?tab=design) so it can be linked and survives a reload.
  useEffect(() => {
    const fromUrl = new URLSearchParams(window.location.search).get("tab");
    Promise.resolve().then(() => setTabChoice(fromUrl || ""));
  }, []);
  const tab = tabs.some((t) => t.id === tabChoice) ? tabChoice : tabs[0].id;
  const openTab = (id) => {
    setTabChoice(id);
    const url = new URL(window.location.href);
    url.searchParams.set("tab", id);
    window.history.replaceState(null, "", url);
  };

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

  const setNum = (path, v) => setSettings((s) => {
    if (path === "w" || path === "h") return { ...s, standardLogo: { ...s.standardLogo, [path === "w" ? "widthIn" : "heightIn"]: v } };
    return { ...s, [path]: v };
  });

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1.25rem", maxWidth: 1100 }}>
      <div>
        <h1 style={{ fontSize: "1.75rem", fontWeight: 900, margin: 0 }}>Google Merchant</h1>
        <p style={hint}>
          The website feed Google fetches, and how products are priced on Google. Each product&apos;s own Google details are in the
          &quot;Google Merchant&quot; tab on its edit page.
        </p>
      </div>

      <div role="tablist" aria-label="Google Merchant sections" style={{ display: "flex", gap: "0.25rem", flexWrap: "wrap", borderBottom: "1px solid #E2E8F0" }}>
        {tabs.map((t) => (
          <button key={t.id} type="button" role="tab" id={`merchant-tab-${t.id}`} aria-selected={tab === t.id} onClick={() => openTab(t.id)}
            style={{ padding: "0.55rem 0.95rem", fontSize: "0.9rem", fontWeight: tab === t.id ? 800 : 600, color: tab === t.id ? "#1D4ED8" : "#475569", background: "none", border: "none", borderBottom: tab === t.id ? "3px solid #1D4ED8" : "3px solid transparent", marginBottom: -1, cursor: "pointer" }}>
            {t.label}
          </button>
        ))}
      </div>

      {tab === "status" && <MerchantLiveStatus />}

      {tab === "settings" && <section style={card}>
        <h2 style={{ fontSize: "1.05rem", fontWeight: 800, margin: 0 }}>Feed links</h2>
        {FEEDS.map((feed) => (
          <div key={feed.url} style={{ display: "flex", flexDirection: "column", gap: "0.3rem" }}>
            <div style={label}>{feed.title}</div>
            <div style={{ display: "flex", gap: "0.5rem", alignItems: "center", flexWrap: "wrap" }}>
              <code style={{ background: "#F1F5F9", padding: "0.4rem 0.6rem", borderRadius: 6, fontSize: "0.85rem" }}>{feed.url}</code>
              <button type="button" className="btn btn-secondary" onClick={() => { navigator.clipboard?.writeText(feed.url); setCopied(feed.url); setTimeout(() => setCopied(""), 1500); }} style={{ padding: "0.35rem 0.6rem", fontSize: "0.8rem", display: "inline-flex", gap: 4, alignItems: "center" }}>
                {copied === feed.url ? <Check size={13} /> : <Copy size={13} />} {copied === feed.url ? "Copied" : "Copy"}
              </button>
            </div>
            <p style={hint}>{feed.how}</p>
          </div>
        ))}
        <p style={hint}>The links work once this update is live. Google fetches them once a day.</p>
      </section>}

      {tab === "settings" && settings && (
        <section style={card}>
          <h2 style={{ fontSize: "1.05rem", fontWeight: 800, margin: 0 }}>Settings</h2>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "0.75rem" }}>
            <label style={{ display: "flex", flexDirection: "column", gap: 3 }}>
              <span style={label}>S&amp;S Google price: logo width (in)</span>
              <input className="input" type="number" min="0.5" max="20" step="0.5" value={settings.standardLogo.widthIn} onChange={(e) => setNum("w", e.target.value)} />
            </label>
            <label style={{ display: "flex", flexDirection: "column", gap: 3 }}>
              <span style={label}>Logo height (in)</span>
              <input className="input" type="number" min="0.5" max="20" step="0.5" value={settings.standardLogo.heightIn} onChange={(e) => setNum("h", e.target.value)} />
            </label>
            <label style={{ display: "flex", flexDirection: "column", gap: 3 }}>
              <span style={label}>Handling days (min)</span>
              <input className="input" type="number" min="0" max="60" value={settings.minHandlingDays} onChange={(e) => setNum("minHandlingDays", e.target.value)} />
            </label>
            <label style={{ display: "flex", flexDirection: "column", gap: 3 }}>
              <span style={label}>Handling days (max)</span>
              <input className="input" type="number" min="0" max="60" value={settings.maxHandlingDays} onChange={(e) => setNum("maxHandlingDays", e.target.value)} />
            </label>
          </div>
          <label style={{ display: "flex", gap: "0.45rem", alignItems: "center", fontSize: "0.88rem" }}>
            <input type="checkbox" checked={settings.printDefaultInFeed} onChange={(e) => setSettings((s) => ({ ...s, printDefaultInFeed: e.target.checked }))} />
            Include print products without an automatic starting price (in-house products) in the website feed by default. Products with an automatic price are always included unless their tab turns them off.
          </label>
          <p style={hint}>
            S&amp;S items are priced on Google as one piece with a {settings.standardLogo.widthIn}″ × {settings.standardLogo.heightIn}″ front logo. The product
            page shows that same price, so Google sees a match.
          </p>
          <div style={{ display: "flex", gap: "0.75rem", alignItems: "center" }}>
            <button type="button" className="btn btn-primary" onClick={save} disabled={saving} style={{ display: "inline-flex", gap: "0.35rem", alignItems: "center" }}>
              {saving ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />} Save settings
            </button>
            {msg && <span role="status" style={{ fontSize: "0.85rem", color: "#334155" }}>{msg}</span>}
            {storeMode === "local" && !msg && <span style={{ fontSize: "0.8rem", color: "#B45309" }}>Localhost: saves to a local test file only.</span>}
          </div>
        </section>
      )}

      {/* Keeps this page's copy of the settings in step, so "Save settings" above can't undo it. */}
      {tab === "design" && <MerchantMockups canSwitch={isAdmin} onProductSaved={() => { feedAsked.current = false; setFeed(null); }} onSettingsSaved={(mockup) => { setSettings((s) => (s ? { ...s, mockup } : s)); reloadFeed(); }} />}

      {tab === "items" && <section style={card}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.5rem" }}>
          <h2 style={{ fontSize: "1.05rem", fontWeight: 800, margin: 0 }}>What the feed sends</h2>
          <button type="button" className="btn btn-secondary" onClick={loadFeed} disabled={loadingFeed} style={{ padding: "0.35rem 0.6rem", fontSize: "0.8rem", display: "inline-flex", gap: 4, alignItems: "center" }}>
            {loadingFeed ? <Loader2 size={13} className="animate-spin" /> : <RefreshCw size={13} />} Refresh
          </button>
        </div>
        {feedError && <p style={{ ...hint, color: "#B91C1C" }}>{feedError}</p>}
        {feed && (
          <>
            <div style={{ display: "flex", gap: "0.4rem", flexWrap: "wrap" }}>
              {[["all", "All"], ["ss", SOURCE_LABEL.ss], ["print", SOURCE_LABEL.print], ["apparel", SOURCE_LABEL.apparel], ["problems", "Problems"]].map(([k, l]) => (
                <button key={k} type="button" onClick={() => setFilter(k)} style={{ fontSize: "0.8rem", padding: "0.3rem 0.65rem", borderRadius: 99, border: "1px solid #CBD5E1", background: filter === k ? "#1D4ED8" : "#fff", color: filter === k ? "#fff" : "#334155", cursor: "pointer" }}>
                  {l} ({counts[k]})
                </button>
              ))}
            </div>
            <div style={{ overflowX: "auto", maxHeight: 520, overflowY: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.8rem" }}>
                <thead style={{ position: "sticky", top: 0, background: "#fff" }}>
                  <tr style={{ textAlign: "left", color: "#64748B" }}>
                    <th style={{ padding: "0.4rem" }} /><th style={{ padding: "0.4rem" }}>Item ID</th><th style={{ padding: "0.4rem" }}>Title</th><th style={{ padding: "0.4rem" }}>Price</th><th style={{ padding: "0.4rem" }}>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {items.slice(0, 500).map((it) => (
                    <tr key={it.id} style={{ borderTop: "1px solid #F1F5F9" }}>
                      <td style={{ padding: "0.3rem" }}>{it.image ? <img src={it.image} alt="" loading="lazy" width={36} height={45} style={{ objectFit: "cover", borderRadius: 4, background: "#F8FAFC" }} /> : null}</td>
                      <td style={{ padding: "0.4rem", fontFamily: "monospace", whiteSpace: "nowrap" }}>{it.id}</td>
                      <td style={{ padding: "0.4rem" }}>
                        <div>{it.title}</div>
                        <div style={{ color: "#94A3B8", display: "flex", gap: "0.5rem" }}>
                          <span>{SOURCE_LABEL[it.source]}</span>
                          {isAdmin && <Link href={editHref(it.source, it.productId)} style={{ color: "#1D4ED8" }}>Edit</Link>}
                          <a href={it.link.replace("https://www.apexworkwear.ca", "")} target="_blank" rel="noreferrer" style={{ color: "#1D4ED8" }}>View <ExternalLink size={10} /></a>
                        </div>
                      </td>
                      <td style={{ padding: "0.4rem", whiteSpace: "nowrap" }}>{it.price || "—"}</td>
                      <td style={{ padding: "0.4rem" }}>
                        {it.problems.length
                          ? <span style={{ color: "#B45309", display: "inline-flex", gap: 4, alignItems: "center" }}><AlertTriangle size={13} /> {it.problems.join(", ")}</span>
                          : <span style={{ color: "#15803D", display: "inline-flex", gap: 4, alignItems: "center" }}><CheckCircle2 size={13} /> Ready</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {items.length > 500 && <p style={hint}>Showing 500 of {items.length}.</p>}
            </div>
            {feed.skipped?.length > 0 && (
              <details>
                <summary style={{ cursor: "pointer", fontSize: "0.88rem", fontWeight: 700 }}>Not in the feed ({feed.skipped.length})</summary>
                <ul style={{ margin: "0.5rem 0 0", paddingLeft: "1.1rem", fontSize: "0.82rem", color: "#475569", display: "flex", flexDirection: "column", gap: 3 }}>
                  {feed.skipped.map((s) => (
                    <li key={`${s.source}-${s.productId}`}>
                      {isAdmin ? <Link href={editHref(s.source, s.productId)} style={{ color: "#1D4ED8" }}>{s.name || s.productId}</Link> : (s.name || s.productId)} ({SOURCE_LABEL[s.source]}): {s.reason}
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </>
        )}
        {!feed && !feedError && <Loader2 className="animate-spin" size={18} />}
      </section>}
    </div>
  );
}
