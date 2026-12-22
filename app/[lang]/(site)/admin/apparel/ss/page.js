"use client";

// Admin → Apparel & Embroidery → S&S Catalog
// Browse S&S Activewear Canada styles, quick-add them (one or many) as apparel products,
// manage what was added (category, volume tiers, print areas, SEO text), set global volume
// tiers and print-area templates, and set how blank garments are ordered from S&S.
// Categories follow the S&S-style tree in lib/apparel-taxonomy.js (placed automatically).
// Products added here are separate from the existing Apparel Catalog (custom apparel).
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Search, Loader2, Plus, Check, RefreshCw, Trash2, ExternalLink, AlertTriangle, PackageSearch, Settings2, ListChecks, Percent, Crop, ChevronDown, ChevronUp, Shirt, FileText } from "lucide-react";
import { adminFetch } from "@/lib/admin-fetch";
import TaxonomySelect from "@/components/admin/TaxonomySelect";
import DecorationSettings, { DecorationTicks } from "@/components/admin/DecorationSettings";
import SsInvoicesTab from "@/components/admin/SsInvoices";
import { CategorySelect, PrintPricingEditor, PrintTemplatesTab, SsProductMore, TiersEditor } from "@/components/admin/SsAdminParts";

const money = (n) => (n === null || n === undefined || Number.isNaN(Number(n)) ? "—" : `$${Number(n).toFixed(2)}`);

/** How S&S is paid: a card / bank account saved on an S&S website login. */
function PaymentSettings({ settings, setSettings }) {
  const [profiles, setProfiles] = useState(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const find = async () => {
    setBusy(true);
    setMsg("");
    try {
      const data = await api(`/api/admin/ss/payment-profiles?email=${encodeURIComponent(settings.paymentEmail || "")}`);
      setProfiles(data.profiles);
      if (!data.profiles.length) setMsg("No saved cards found for this login. Check the email, or add a card on the S&S website.");
      else if (data.profiles.length === 1 && !settings.paymentProfileId) {
        const p = data.profiles[0];
        setSettings((s) => ({ ...s, paymentProfileId: p.profileID, paymentProfileName: p.name }));
      }
    } catch (e) {
      setMsg(e.message);
    } finally {
      setBusy(false);
    }
  };
  const options = profiles || (settings.paymentProfileId ? [{ profileID: settings.paymentProfileId, name: settings.paymentProfileName || `Saved payment #${settings.paymentProfileId}` }] : []);
  return (
    <div style={{ borderTop: "1px solid #E2E8F0", paddingTop: "0.85rem", display: "flex", flexDirection: "column", gap: "0.6rem" }}>
      <div>
        <h3 style={{ fontSize: "0.95rem", fontWeight: 800, margin: 0 }}>Payment</h3>
        <p style={{ fontSize: "0.82rem", color: "#64748B", margin: "0.2rem 0 0" }}>
          S&amp;S charges blank orders to a card saved on your S&amp;S website account. Enter the email you sign in to the S&amp;S website with, then pick the card.
        </p>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "0.75rem", alignItems: "end" }}>
        <label style={{ display: "flex", flexDirection: "column", gap: 3 }}>
          <span style={label}>S&amp;S website login email</span>
          <input className="input" type="email" value={settings.paymentEmail || ""} onChange={(e) => { setProfiles(null); setSettings((s) => ({ ...s, paymentEmail: e.target.value, paymentProfileId: null, paymentProfileName: "" })); }} />
        </label>
        <button type="button" className="btn btn-outline" onClick={find} disabled={busy || !settings.paymentEmail} style={{ display: "inline-flex", gap: "0.35rem", alignItems: "center", justifyContent: "center" }}>
          {busy ? <Loader2 size={15} className="animate-spin" /> : null} Find saved cards
        </button>
        <label style={{ display: "flex", flexDirection: "column", gap: 3 }}>
          <span style={label}>Pay with</span>
          <select className="input" value={settings.paymentProfileId || ""} onChange={(e) => { const p = options.find((o) => String(o.profileID) === e.target.value); setSettings((s) => ({ ...s, paymentProfileId: p ? p.profileID : null, paymentProfileName: p ? p.name : "" })); }}>
            <option value="">{options.length ? "Choose a card" : "Find saved cards first"}</option>
            {options.map((p) => <option key={p.profileID} value={p.profileID}>{p.name}{p.profileType ? ` (${p.profileType})` : ""}</option>)}
          </select>
        </label>
      </div>
      {msg && <span role="status" style={{ fontSize: "0.82rem", color: "#B91C1C" }}>{msg}</span>}
    </div>
  );
}

async function api(url, options) {
  const res = await adminFetch(url, options);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

const card = { background: "#fff", border: "1px solid #E2E8F0", borderRadius: 12 };
const label = { fontSize: "0.72rem", fontWeight: 700, color: "#64748B", textTransform: "uppercase", letterSpacing: "0.02em" };

function TabButton({ active, onClick, icon: Icon, children, count }) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      style={{
        display: "inline-flex", alignItems: "center", gap: "0.4rem", padding: "0.55rem 0.9rem", borderRadius: 8,
        border: active ? "1px solid #0F172A" : "1px solid #E2E8F0", background: active ? "#0F172A" : "#fff",
        color: active ? "#fff" : "#0F172A", fontWeight: 700, fontSize: "0.85rem", cursor: "pointer",
      }}
    >
      <Icon size={15} /> {children}
      {count !== undefined && <span style={{ fontSize: "0.72rem", opacity: 0.8 }}>({count})</span>}
    </button>
  );
}

export default function SsCatalogPage() {
  const [tab, setTab] = useState("browse");
  const [meta, setMeta] = useState(null);
  const [metaError, setMetaError] = useState("");

  // Browse
  const [search, setSearch] = useState("");
  const [submittedSearch, setSubmittedSearch] = useState("");
  const [brand, setBrand] = useState("");
  const [category, setCategory] = useState("");
  const [page, setPage] = useState(1);
  const [browse, setBrowse] = useState(null);
  const [browseLoading, setBrowseLoading] = useState(false);
  const [browseError, setBrowseError] = useState("");
  const [selected, setSelected] = useState(() => new Set());
  const [importing, setImporting] = useState(null); // Set of styleIDs being imported
  const [importNote, setImportNote] = useState("");

  // Added products
  const [added, setAdded] = useState(null);
  const [addedCat, setAddedCat] = useState(""); // filter: a category key, "" = all
  const [addedError, setAddedError] = useState("");
  const [rowBusy, setRowBusy] = useState("");
  const [openRow, setOpenRow] = useState("");
  const [tiersDraft, setTiersDraft] = useState(null);
  const [printDraft, setPrintDraft] = useState(null);
  const [tiersMsg, setTiersMsg] = useState("");

  // Settings
  const [settings, setSettings] = useState(null);
  const [shippingMethods, setShippingMethods] = useState({});
  const [settingsMsg, setSettingsMsg] = useState("");
  const [savingSettings, setSavingSettings] = useState(false);

  const loadMeta = useCallback(async () => {
    try {
      const data = await api("/api/admin/ss/meta");
      setMeta(data);
      setSettings(data.settings);
      setTiersDraft(data.settings?.tiers || []);
      setPrintDraft(data.settings?.printPricing || {});
    } catch (e) {
      setMetaError(e.message);
    }
  }, []);

  const loadAdded = useCallback(async () => {
    try {
      setAddedError("");
      const data = await api("/api/admin/ss/products");
      setAdded(data.products || []);
    } catch (e) {
      setAddedError(e.message);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadMeta();
    loadAdded();
    api("/api/admin/ss/settings").then((d) => setShippingMethods(d.shippingMethods || {})).catch(() => {});
  }, [loadMeta, loadAdded]);

  const configured = meta?.configured;

  useEffect(() => {
    if (!configured) return undefined;
    let cancelled = false;
    const params = new URLSearchParams({ search: submittedSearch, brand, cat: category, page: String(page), pageSize: "24" });
    const run = async () => {
      setBrowseLoading(true);
      setBrowseError("");
      try {
        const data = await api(`/api/admin/ss/catalog?${params}`);
        if (!cancelled) setBrowse(data);
      } catch (e) {
        if (!cancelled) setBrowseError(e.message);
      } finally {
        if (!cancelled) setBrowseLoading(false);
      }
    };
    run();
    return () => { cancelled = true; };
  }, [configured, submittedSearch, brand, category, page]);

  const addedIds = useMemo(() => new Set((added || []).map((p) => p.ssStyleId)), [added]);
  const totalPages = browse ? Math.max(1, Math.ceil(browse.total / browse.pageSize)) : 1;

  const toggleSelect = (id) => setSelected((prev) => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });

  const importStyles = async (ids) => {
    if (!ids.length) return;
    setImporting(new Set(ids));
    setImportNote("");
    const done = [];
    const failed = [];
    try {
      for (let i = 0; i < ids.length; i += 20) {
        const data = await api("/api/admin/ss/import", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ styleIds: ids.slice(i, i + 20) }),
        });
        for (const r of data.results || []) (r.ok ? done : failed).push(r);
      }
    } catch (e) {
      failed.push({ error: e.message });
    } finally {
      setImporting(null);
      setSelected(new Set());
      const parts = [];
      if (done.length) parts.push(`Added ${done.length} product${done.length === 1 ? "" : "s"}${done.some((d) => d.refreshed) ? " (existing ones refreshed)" : ""}.`);
      if (failed.length) parts.push(`${failed.length} failed: ${failed.map((f) => f.error).filter(Boolean).slice(0, 2).join("; ")}`);
      setImportNote(parts.join(" "));
      loadAdded();
      setBrowse((prev) => prev ? { ...prev, styles: prev.styles.map((s) => done.some((d) => d.styleId === s.styleID) ? { ...s, imported: true } : s) } : prev);
    }
  };

  const patchProduct = async (id, patch) => {
    setRowBusy(id);
    try {
      const data = await api("/api/admin/ss/products", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, ...patch }),
      });
      setAdded((prev) => prev.map((p) => (p.id === id ? data.product : p)));
    } catch (e) {
      alert(e.message);
    } finally {
      setRowBusy("");
    }
  };

  const refreshProduct = async (p) => {
    setRowBusy(p.id);
    try {
      const data = await api("/api/admin/ss/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ styleIds: [p.ssStyleId] }),
      });
      const r = data.results?.[0];
      if (!r?.ok) throw new Error(r?.error || "Refresh failed");
      await loadAdded();
    } catch (e) {
      alert(e.message);
    } finally {
      setRowBusy("");
    }
  };

  const removeProduct = async (p) => {
    if (!window.confirm(`Remove "${p.name}" from your website? This doesn't affect S&S. You can add it again later.`)) return;
    setRowBusy(p.id);
    try {
      await api(`/api/admin/ss/products?id=${encodeURIComponent(p.id)}`, { method: "DELETE" });
      setAdded((prev) => prev.filter((x) => x.id !== p.id));
    } catch (e) {
      alert(e.message);
    } finally {
      setRowBusy("");
    }
  };

  const postSettings = async (partial) => {
    const data = await api("/api/admin/ss/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ settings: partial }),
    });
    setSettings(data.settings);
    return data.settings;
  };

  const saveTiers = async () => {
    setSavingSettings(true);
    setTiersMsg("");
    try {
      const saved = await postSettings({ tiers: tiersDraft, printPricing: printDraft });
      setTiersDraft(saved.tiers);
      setPrintDraft(saved.printPricing);
      setTiersMsg("Saved. Print pricing applies to every printed S&S product; tiers apply to products set to use global tiers.");
      loadAdded();
    } catch (e) {
      setTiersMsg(e.message);
    } finally {
      setSavingSettings(false);
    }
  };

  const saveSettings = async () => {
    setSavingSettings(true);
    setSettingsMsg("");
    try {
      const { shipTo, billTo, liveOrders, shippingMethod, emailConfirmation, defaultMinimumQty, paymentEmail, paymentProfileId, paymentProfileName } = settings;
      const data = await api("/api/admin/ss/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ settings: { shipTo, billTo, liveOrders, shippingMethod, emailConfirmation, defaultMinimumQty, paymentEmail, paymentProfileId, paymentProfileName } }),
      });
      setSettings(data.settings);
      setSettingsMsg("Settings saved.");
    } catch (e) {
      setSettingsMsg(e.message);
    } finally {
      setSavingSettings(false);
    }
  };

  const setShip = (k, v) => setSettings((s) => ({ ...s, shipTo: { ...s.shipTo, [k]: v } }));

  return (
    <div className="ss-admin" style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "1rem", flexWrap: "wrap" }}>
        <div>
          <h1 style={{ fontSize: "1.6rem", fontWeight: 900, margin: 0 }}>S&amp;S Catalog</h1>
          <p style={{ color: "#64748B", fontSize: "0.9rem", margin: "0.3rem 0 0", maxWidth: 680 }}>
            Browse S&amp;S Activewear Canada blanks and add them to your apparel shop. Customers pay 2× the S&amp;S cost plus decoration;
            they only ever see the final price. Your custom Apparel Catalog is not affected.
          </p>
        </div>
        <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
          {meta && (
            <span style={{ fontSize: "0.75rem", fontWeight: 700, padding: "0.3rem 0.6rem", borderRadius: 99, background: configured && !meta.apiError ? "#DCFCE7" : "#FEE2E2", color: configured && !meta.apiError ? "#166534" : "#991B1B" }}>
              {configured ? (meta.apiError ? "S&S API error" : `Connected · ${meta.apiHost}`) : "S&S API keys missing"}
            </span>
          )}
          {meta?.storeMode === "local" && (
            <span title="Local development saves S&S products to .data/ss-local-store.json, not the live database." style={{ fontSize: "0.75rem", fontWeight: 700, padding: "0.3rem 0.6rem", borderRadius: 99, background: "#FEF3C7", color: "#92400E" }}>
              Local test storage
            </span>
          )}
        </div>
      </div>

      {metaError && <div role="alert" style={{ ...card, padding: "0.85rem", color: "#991B1B" }}>{metaError}</div>}
      {meta && !configured && (
        <div style={{ ...card, padding: "1rem", borderColor: "#FCA5A5", background: "#FEF2F2", display: "flex", gap: "0.6rem" }}>
          <AlertTriangle size={18} style={{ color: "#B91C1C", flexShrink: 0, marginTop: 2 }} />
          <div style={{ fontSize: "0.88rem", color: "#7F1D1D" }}>
            Add your S&amp;S account number and API key in <Link href="/admin/settings" style={{ color: "#7F1D1D", fontWeight: 700 }}>Admin → Settings</Link> (S&amp;S Activewear API).
            Get them from en-ca.ssactivewear.com → My Account, or api-ca@ssactivewear.com. Keys are stored encrypted and never shown in the browser.
          </div>
        </div>
      )}
      {meta?.apiError && (
        <div role="alert" style={{ ...card, padding: "0.85rem", color: "#991B1B", background: "#FEF2F2" }}>S&amp;S API: {meta.apiError}</div>
      )}

      <div role="tablist" style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
        <TabButton active={tab === "browse"} onClick={() => setTab("browse")} icon={PackageSearch}>Browse S&amp;S</TabButton>
        <TabButton active={tab === "added"} onClick={() => setTab("added")} icon={ListChecks} count={added?.length}>Added products</TabButton>
        <TabButton active={tab === "tiers"} onClick={() => setTab("tiers")} icon={Percent}>Volume pricing</TabButton>
        <TabButton active={tab === "decoration"} onClick={() => setTab("decoration")} icon={Shirt}>Decoration</TabButton>
        <TabButton active={tab === "print"} onClick={() => setTab("print")} icon={Crop}>Print areas</TabButton>
        <TabButton active={tab === "settings"} onClick={() => setTab("settings")} icon={Settings2}>Ordering settings</TabButton>
        <TabButton active={tab === "invoices"} onClick={() => setTab("invoices")} icon={FileText}>Invoices</TabButton>
      </div>

      {tab === "browse" && (
        <section style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
          <form
            onSubmit={(e) => { e.preventDefault(); setPage(1); setSubmittedSearch(search.trim()); }}
            style={{ ...card, padding: "0.85rem", display: "grid", gridTemplateColumns: "minmax(0, 2fr) minmax(0, 1fr) minmax(0, 1fr) auto", gap: "0.6rem" }}
            className="ss-filter-grid"
          >
            <label style={{ position: "relative", display: "block" }}>
              <span style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)", whiteSpace: "nowrap" }}>Search S&amp;S styles</span>
              <Search size={16} style={{ position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)", color: "#94A3B8" }} />
              <input className="input" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search style, brand or number (e.g. Gildan 5000, hoodie)" style={{ paddingLeft: 32, width: "100%" }} disabled={!configured} />
            </label>
            <select className="input" value={brand} onChange={(e) => { setBrand(e.target.value); setPage(1); }} disabled={!configured} aria-label="Brand">
              <option value="">All brands</option>
              {(meta?.brands || []).map((b) => <option key={b} value={b}>{b}</option>)}
            </select>
            <TaxonomySelect value={category} onChange={(v) => { setCategory(v); setPage(1); }} disabled={!configured} aria-label="Filter by category" leading={[{ value: "", label: "All categories" }]} style={{ minWidth: 0 }} />
            <button type="submit" className="btn btn-primary" disabled={!configured} style={{ padding: "0.55rem 1rem" }}>Search</button>
          </form>

          <div style={{ ...card, padding: "0.75rem 0.85rem", display: "flex", alignItems: "center", gap: "0.75rem", flexWrap: "wrap", position: "sticky", top: 0, zIndex: 5 }}>
            <span style={{ fontSize: "0.85rem", fontWeight: 700 }}>{selected.size} selected</span>
            <span style={{ fontSize: "0.78rem", color: "#64748B" }}>Added styles are placed in categories automatically (change one later in Added products).</span>
            <button type="button" className="btn btn-primary" disabled={!selected.size || Boolean(importing)} onClick={() => importStyles([...selected])} style={{ padding: "0.5rem 0.9rem", display: "inline-flex", alignItems: "center", gap: "0.35rem" }}>
              {importing ? <Loader2 size={15} className="animate-spin" /> : <Plus size={15} />} Add selected
            </button>
            {selected.size > 0 && <button type="button" className="btn btn-secondary" onClick={() => setSelected(new Set())} style={{ padding: "0.5rem 0.9rem" }}>Clear</button>}
            {importNote && <span role="status" style={{ fontSize: "0.82rem", color: "#334155" }}>{importNote}</span>}
          </div>

          {browseError && <div role="alert" style={{ ...card, padding: "0.85rem", color: "#991B1B" }}>{browseError}</div>}
          {browseLoading && !browse && <div style={{ display: "flex", gap: "0.5rem", color: "#64748B" }}><Loader2 size={16} className="animate-spin" /> Loading S&amp;S catalogue…</div>}

          {browse && (
            <>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "0.85rem", color: "#64748B", flexWrap: "wrap", gap: "0.5rem" }}>
                <span>{browse.total.toLocaleString()} styles{browseLoading ? " · updating…" : ""}</span>
                <span>Page {browse.page} of {totalPages}</span>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(210px, 1fr))", gap: "0.85rem", opacity: browseLoading ? 0.6 : 1 }}>
                {browse.styles.map((s) => {
                  const isAdded = s.imported || addedIds.has(s.styleID);
                  const isSel = selected.has(s.styleID);
                  const busy = importing?.has(s.styleID);
                  return (
                    <article key={s.styleID} style={{ ...card, display: "flex", flexDirection: "column", overflow: "hidden", borderColor: isSel ? "#2563EB" : "#E2E8F0", boxShadow: isSel ? "0 0 0 2px #BFDBFE" : "none" }}>
                      <label style={{ position: "relative", display: "block", background: "#F8FAFC", aspectRatio: "1 / 1", cursor: "pointer" }}>
                        {s.image ? <img src={s.image} alt="" loading="lazy" style={{ width: "100%", height: "100%", objectFit: "contain", padding: "0.75rem" }} /> : null}
                        <input type="checkbox" checked={isSel} onChange={() => toggleSelect(s.styleID)} aria-label={`Select ${s.brandName} ${s.styleName}`} style={{ position: "absolute", top: 10, left: 10, width: 18, height: 18 }} />
                        {isAdded && <span style={{ position: "absolute", top: 8, right: 8, fontSize: "0.68rem", fontWeight: 800, background: "#DCFCE7", color: "#166534", padding: "0.15rem 0.45rem", borderRadius: 99 }}>Added</span>}
                        {s.newStyle && !isAdded && <span style={{ position: "absolute", top: 8, right: 8, fontSize: "0.68rem", fontWeight: 800, background: "#DBEAFE", color: "#1E40AF", padding: "0.15rem 0.45rem", borderRadius: 99 }}>New</span>}
                      </label>
                      <div style={{ padding: "0.7rem 0.8rem", display: "flex", flexDirection: "column", gap: "0.3rem", flex: 1 }}>
                        <span style={label}>{s.brandName} · {s.styleName}</span>
                        <span style={{ fontWeight: 700, fontSize: "0.88rem", lineHeight: 1.3 }}>{s.title}</span>
                        <span style={{ fontSize: "0.75rem", color: "#64748B" }}>{s.colors} colours · {s.sizes} sizes{s.baseCategory ? ` · ${s.baseCategory}` : ""}</span>
                        <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.8rem", marginTop: "auto", paddingTop: "0.35rem" }}>
                          <span>Cost from <strong>{money(s.minCost)}</strong></span>
                          <span>Sells from <strong style={{ color: "#15803D" }}>{money(s.fromPrice)}</strong></span>
                        </div>
                        <button
                          type="button"
                          className={isAdded ? "btn btn-secondary" : "btn btn-primary"}
                          onClick={() => importStyles([s.styleID])}
                          disabled={Boolean(importing)}
                          style={{ marginTop: "0.35rem", padding: "0.45rem 0.7rem", fontSize: "0.82rem", display: "inline-flex", justifyContent: "center", alignItems: "center", gap: "0.35rem" }}
                        >
                          {busy ? <Loader2 size={14} className="animate-spin" /> : isAdded ? <RefreshCw size={14} /> : <Plus size={14} />}
                          {isAdded ? "Refresh from S&S" : "Quick add"}
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
              {!browse.styles.length && <p style={{ color: "#64748B" }}>No S&amp;S styles match. Try a style number such as 5000 or a word such as &quot;hoodie&quot;.</p>}
              <div style={{ display: "flex", justifyContent: "center", gap: "0.5rem" }}>
                <button type="button" className="btn btn-secondary" disabled={page <= 1 || browseLoading} onClick={() => setPage((p) => p - 1)}>Previous</button>
                <button type="button" className="btn btn-secondary" disabled={page >= totalPages || browseLoading} onClick={() => setPage((p) => p + 1)}>Next</button>
              </div>
            </>
          )}
        </section>
      )}

      {tab === "added" && (
        <section style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
          {addedError && <div role="alert" style={{ ...card, padding: "0.85rem", color: "#991B1B" }}>{addedError}</div>}
          {!added && !addedError && <div style={{ display: "flex", gap: "0.5rem", color: "#64748B" }}><Loader2 size={16} className="animate-spin" /> Loading…</div>}
          {added && !added.length && <p style={{ color: "#64748B" }}>No S&amp;S products yet. Use Browse S&amp;S to quick-add some.</p>}
          {added && added.length > 0 && (
            <div style={{ ...card, padding: "0.7rem 0.85rem", display: "flex", alignItems: "center", gap: "0.6rem", flexWrap: "wrap" }}>
              <span style={{ fontSize: "0.82rem", fontWeight: 700 }}>Show</span>
              <TaxonomySelect value={addedCat} onChange={setAddedCat} aria-label="Filter added products by category" leading={[{ value: "", label: "All categories" }]} />
              <span style={{ fontSize: "0.8rem", color: "#64748B" }}>
                {(added || []).filter((p) => !addedCat || (p.categoryKeys || []).some((k) => k === addedCat || k.startsWith(`${addedCat}/`))).length} of {added.length}
              </span>
            </div>
          )}
          {(added || []).filter((p) => !addedCat || (p.categoryKeys || []).some((k) => k === addedCat || k.startsWith(`${addedCat}/`))).map((p) => (
            <article key={p.id} style={{ ...card, padding: "0.8rem", display: "grid", gridTemplateColumns: "72px minmax(0, 1fr)", gap: "0.85rem", opacity: rowBusy === p.id ? 0.6 : 1 }}>
              <div style={{ width: 72, height: 72, background: "#F8FAFC", borderRadius: 8, overflow: "hidden" }}>
                {p.image ? <img src={p.image} alt="" style={{ width: "100%", height: "100%", objectFit: "contain" }} /> : null}
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: "0.55rem", minWidth: 0 }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: "0.75rem", flexWrap: "wrap" }}>
                  <div style={{ minWidth: 0 }}>
                    <div style={label}>{p.brandName} · {p.styleName}</div>
                    <div style={{ fontWeight: 800 }}>{p.nameOverride || p.title || p.name}</div>
                    <div style={{ fontSize: "0.78rem", color: "#64748B" }}>
                      {p.categoryLabel || "Uncategorized"} ·{" "}
                      {p.colors} colours · {p.sizes.join(", ")} · cost {money(p.minCost)}–{money(p.maxCost)} · sells from {money(p.startingPrice)}
                      {p.lastSyncedAt ? ` · synced ${new Date(p.lastSyncedAt).toLocaleDateString()}` : ""}
                    </div>
                  </div>
                  <div style={{ display: "flex", gap: "0.4rem", flexWrap: "wrap", alignItems: "center" }}>
                    <Link href={`/apparel/${p.id}`} target="_blank" className="btn btn-secondary" style={{ padding: "0.4rem 0.65rem", fontSize: "0.78rem", display: "inline-flex", gap: "0.3rem", alignItems: "center" }}>
                      <ExternalLink size={13} /> View
                    </Link>
                    <button type="button" className="btn btn-secondary" onClick={() => refreshProduct(p)} disabled={Boolean(rowBusy)} style={{ padding: "0.4rem 0.65rem", fontSize: "0.78rem", display: "inline-flex", gap: "0.3rem", alignItems: "center" }}>
                      <RefreshCw size={13} /> Refresh
                    </button>
                    <button type="button" className="btn btn-secondary" onClick={() => removeProduct(p)} disabled={Boolean(rowBusy)} style={{ padding: "0.4rem 0.65rem", fontSize: "0.78rem", color: "#B91C1C", display: "inline-flex", gap: "0.3rem", alignItems: "center" }}>
                      <Trash2 size={13} /> Remove
                    </button>
                  </div>
                </div>
                <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap", alignItems: "flex-end" }}>
                  <label style={{ display: "flex", alignItems: "center", gap: "0.4rem", fontSize: "0.82rem", fontWeight: 600 }}>
                    <input type="checkbox" checked={p.isVisible} onChange={(e) => patchProduct(p.id, { isVisible: e.target.checked })} disabled={Boolean(rowBusy)} />
                    Visible in shop
                  </label>
                  <label style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                    <span style={label}>Category</span>
                    <CategorySelect value={p.categoryChoice} onChange={(v) => patchProduct(p.id, { category: v })} disabled={Boolean(rowBusy)} autoLabel={`Auto: ${p.categoryAutoLabel || "from S&S"}`} />
                  </label>
                  <label style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                    <span style={label}>Min. qty</span>
                    <input className="input" type="number" min="1" defaultValue={p.minimumOrderQuantity ?? ""} placeholder={`Global (${settings?.defaultMinimumQty ?? 1})`} title="Leave empty to use the global minimum" onBlur={(e) => (e.target.value === "" ? null : Number(e.target.value)) !== (p.minimumOrderQuantity ?? null) && patchProduct(p.id, { minimumOrderQuantity: e.target.value === "" ? null : e.target.value })} style={{ width: 110 }} />
                  </label>
                  <label style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                    <span style={label}>Embroidery setup</span>
                    <input className="input" type="number" min="0" step="0.01" defaultValue={p.embroiderySetupFee || ""} placeholder={`Global (${Number(settings?.embroidery?.setupFee ?? 50).toFixed(2)})`} onBlur={(e) => Number(e.target.value || 0) !== Number(p.embroiderySetupFee || 0) && patchProduct(p.id, { embroiderySetupFee: e.target.value || 0 })} style={{ width: 120 }} title="This product's own embroidery setup fee per location (front + back = 2 × the fee). Leave empty to use the global fee (Decoration tab)." />
                  </label>
                  <DecorationTicks product={p} disabled={Boolean(rowBusy)} onPatch={(patch) => patchProduct(p.id, patch)} />
                  <button type="button" className="btn btn-secondary" aria-expanded={openRow === p.id} onClick={() => setOpenRow((r) => (r === p.id ? "" : p.id))} style={{ padding: "0.45rem 0.75rem", fontSize: "0.8rem", display: "inline-flex", gap: 4, alignItems: "center" }}>
                    {openRow === p.id ? <ChevronUp size={14} /> : <ChevronDown size={14} />} Pricing, print areas &amp; SEO
                  </button>
                </div>
                {openRow === p.id && (
                  <SsProductMore key={p.id + (p.tierMode || "") + JSON.stringify(p.seo || {})} product={p} globalTiers={settings?.tiers || []} busy={rowBusy === p.id} onPatch={(patch) => patchProduct(p.id, patch)} />
                )}
              </div>
            </article>
          ))}
        </section>
      )}

      {tab === "tiers" && tiersDraft && (
        <section style={{ ...card, padding: "1rem", display: "flex", flexDirection: "column", gap: "0.85rem", maxWidth: 760 }}>
          <div>
            <h2 style={{ fontSize: "1.05rem", fontWeight: 800, margin: 0 }}>Global volume pricing for S&amp;S products</h2>
            <p style={{ fontSize: "0.85rem", color: "#64748B", margin: "0.25rem 0 0" }}>
              A percentage off the whole per-garment price (garment + decoration) once an order reaches the quantity. Applies to every
              S&amp;S product set to &quot;Use global S&amp;S tiers&quot; (the default). Products can use their own tiers under Added products.
              Customers see &quot;Buy 24+, save 3%&quot; style hints and the discounted price.
            </p>
          </div>
          <TiersEditor tiers={tiersDraft} onChange={setTiersDraft} examplePrice={10} />
          <div style={{ borderTop: "1px solid #E2E8F0", paddingTop: "0.85rem" }}>
            <h2 style={{ fontSize: "1.05rem", fontWeight: 800, margin: 0 }}>Print pricing</h2>
            <p style={{ fontSize: "0.85rem", color: "#64748B", margin: "0.25rem 0 0.75rem" }}>
              Logo area (sq in) × your cost × markup, added to each garment. Small orders use the higher markups and show as
              their own row in the customer&apos;s tier table. Customers never see the rate, only final prices.
            </p>
            {printDraft && <PrintPricingEditor value={printDraft} onChange={setPrintDraft} />}
          </div>
          <div style={{ display: "flex", gap: "0.75rem", alignItems: "center" }}>
            <button type="button" className="btn btn-primary" onClick={saveTiers} disabled={savingSettings} style={{ display: "inline-flex", gap: "0.35rem", alignItems: "center" }}>
              {savingSettings ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />} Save pricing
            </button>
            {tiersMsg && <span role="status" style={{ fontSize: "0.85rem", color: "#334155" }}>{tiersMsg}</span>}
          </div>
        </section>
      )}

      {tab === "decoration" && settings && (
        <DecorationSettings key={settings.updatedAt || "s"} settings={settings} onSave={async (partial) => { const saved = await postSettings(partial); loadAdded(); return saved; }} />
      )}

      {tab === "print" && settings && (
        <PrintTemplatesTab
          settings={settings}
          products={added}
          onSave={async (printTemplates) => { await postSettings({ printTemplates }); await loadAdded(); }}
        />
      )}

      {tab === "invoices" && <SsInvoicesTab />}

      {tab === "settings" && settings && (
        <section style={{ ...card, padding: "1rem", display: "flex", flexDirection: "column", gap: "1rem", maxWidth: 760 }}>
          <div>
            <h2 style={{ fontSize: "1.05rem", fontWeight: 800, margin: 0 }}>Ordering blanks from S&amp;S</h2>
            <p style={{ fontSize: "0.85rem", color: "#64748B", margin: "0.25rem 0 0" }}>
              Used by the &quot;S&amp;S Blank Garments&quot; button on apparel orders. Blanks ship to this address for decoration.
            </p>
          </div>
          <label style={{ display: "flex", gap: "0.6rem", alignItems: "flex-start", padding: "0.75rem", borderRadius: 8, background: settings.liveOrders ? "#FEF2F2" : "#F0FDF4", border: `1px solid ${settings.liveOrders ? "#FCA5A5" : "#BBF7D0"}` }}>
            <input type="checkbox" checked={settings.liveOrders} onChange={(e) => setSettings((s) => ({ ...s, liveOrders: e.target.checked }))} style={{ marginTop: 3 }} />
            <span style={{ fontSize: "0.85rem" }}>
              <strong>Live S&amp;S orders</strong>
              <br />
              {settings.liveOrders
                ? "ON: the order button places real orders that S&S ships and bills."
                : "OFF: orders are sent as S&S test orders, which S&S creates and cancels immediately."}
            </span>
          </label>
          <h3 style={{ fontSize: "0.95rem", fontWeight: 800, margin: 0 }}>Default shipping address</h3>
          <p style={{ fontSize: "0.82rem", color: "#64748B", margin: "-0.6rem 0 0" }}>Where S&amp;S sends the blanks (you can still send one order to the customer instead).</p>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "0.75rem" }}>
            {[["customer", "Company"], ["attn", "Attention"], ["address", "Street address"], ["city", "City"], ["state", "Province (e.g. ON)"], ["zip", "Postal code"]].map(([k, l]) => (
              <label key={k} style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                <span style={label}>{l}</span>
                <input className="input" value={settings.shipTo?.[k] || ""} onChange={(e) => setShip(k, e.target.value)} />
              </label>
            ))}
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: "0.75rem", flexWrap: "wrap", borderTop: "1px solid #E2E8F0", paddingTop: "0.85rem" }}>
            <h3 style={{ fontSize: "0.95rem", fontWeight: 800, margin: 0 }}>Default billing address</h3>
            <button type="button" className="btn btn-outline" style={{ fontSize: "0.78rem", padding: "0.3rem 0.7rem" }}
              onClick={() => setSettings((s) => ({ ...s, billTo: { company: s.shipTo?.customer || "", attn: s.shipTo?.attn || "", address: s.shipTo?.address || "", city: s.shipTo?.city || "", state: s.shipTo?.state || "", zip: s.shipTo?.zip || "", country: "CA" } }))}>
              Same as shipping
            </button>
          </div>
          <p style={{ fontSize: "0.82rem", color: "#64748B", margin: "-0.6rem 0 0" }}>The address your card is billed to. S&amp;S bills the card saved on your S&amp;S account, so keep it the same there; it is shown on each blank order for your records.</p>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "0.75rem" }}>
            {[["company", "Company / name on card"], ["attn", "Attention"], ["address", "Street address"], ["city", "City"], ["state", "Province (e.g. ON)"], ["zip", "Postal code"]].map(([k, l]) => (
              <label key={k} style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                <span style={label}>{l}</span>
                <input className="input" value={settings.billTo?.[k] || ""} onChange={(e) => setSettings((s) => ({ ...s, billTo: { ...(s.billTo || {}), [k]: e.target.value } }))} />
              </label>
            ))}
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "0.75rem", borderTop: "1px solid #E2E8F0", paddingTop: "0.85rem" }}>
            <label style={{ display: "flex", flexDirection: "column", gap: 3 }}>
              <span style={label}>Shipping method</span>
              <select className="input" value={settings.shippingMethod} onChange={(e) => setSettings((s) => ({ ...s, shippingMethod: e.target.value }))}>
                {Object.entries(shippingMethods).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
              </select>
            </label>
            <label style={{ display: "flex", flexDirection: "column", gap: 3 }}>
              <span style={label}>Confirmation email (optional)</span>
              <input className="input" type="email" value={settings.emailConfirmation || ""} onChange={(e) => setSettings((s) => ({ ...s, emailConfirmation: e.target.value }))} />
            </label>
            <label style={{ display: "flex", flexDirection: "column", gap: 3 }}>
              <span style={label}>Minimum order (all products, 1 = none)</span>
              <input className="input" type="number" min="1" value={settings.defaultMinimumQty} onChange={(e) => setSettings((s) => ({ ...s, defaultMinimumQty: e.target.value }))} />
            </label>
          </div>
          <PaymentSettings settings={settings} setSettings={setSettings} />
          <div style={{ display: "flex", gap: "0.75rem", alignItems: "center" }}>
            <button type="button" className="btn btn-primary" onClick={saveSettings} disabled={savingSettings} style={{ display: "inline-flex", gap: "0.35rem", alignItems: "center" }}>
              {savingSettings ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />} Save settings
            </button>
            {settingsMsg && <span role="status" style={{ fontSize: "0.85rem", color: "#334155" }}>{settingsMsg}</span>}
          </div>
        </section>
      )}

      <style>{`
        @media (max-width: 760px) {
          .ss-filter-grid { grid-template-columns: minmax(0, 1fr) !important; }
        }
      `}</style>
    </div>
  );
}
