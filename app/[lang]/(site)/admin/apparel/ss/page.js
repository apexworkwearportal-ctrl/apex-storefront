"use client";

// Admin → Apparel → the S&S Activewear Canada views. One page, seven views picked by ?tab= (the
// sidebar splits them across sections, lib/admin-nav.js):
//   browse (default)  Apparel products › Browse S&S     quick-add styles (one or many)
//   added             Apparel products › S&S added      manage what was added (category, tiers, print areas, SEO)
//   print             Apparel products › Print areas    print-area templates per garment type
//   tiers             Apparel pricing › Volume pricing  global volume tiers + print pricing
//   decoration        Apparel pricing › Decoration prices
//   settings          Apparel › S&S ordering            how blank garments are ordered from S&S
//   invoices          Apparel orders › S&S invoices
// Categories follow the S&S-style tree in lib/apparel-taxonomy.js (placed automatically).
// Products added here are separate from the existing Apparel Catalog (custom apparel).
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { SS_TAB_ALIASES } from "@/lib/admin-nav";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Check, ChevronLeft, ChevronRight, ExternalLink, PackageSearch, Pencil, Plus, RefreshCw, Search, Shirt, Trash2, X } from "lucide-react";
import { adminFetch } from "@/lib/admin-fetch";
import TaxonomySelect from "@/components/admin/TaxonomySelect";
import DecorationSettings, { DecorationTicks } from "@/components/admin/DecorationSettings";
import SsInvoicesTab from "@/components/admin/SsInvoices";
import { CategorySelect, PrintPricingEditor, PrintTemplatesTab, SsProductMore, TiersEditor } from "@/components/admin/SsAdminParts";
import {
  Button, Card, CardHead, Empty, ErrorState, Input, Label, Note, PageHeader, Pill, Segmented, Select,
  Skeleton, SkeletonCard, Switch, SwitchRow, useConfirm,
} from "@/components/admin/ui";
import styles from "./page.module.css";

const money = (n) => (n === null || n === undefined || Number.isNaN(Number(n)) ? "—" : `$${Number(n).toFixed(2)}`);

// ?tab= values. Old/other spellings land on the matching view; anything unknown shows Browse.
const TABS = ["browse", "added", "tiers", "decoration", "print", "settings", "invoices"];
const TAB_ALIASES = SS_TAB_ALIASES;
const tabFrom = (v) => (TABS.includes(v) ? v : TAB_ALIASES[v] || "browse");

const ADDED_PAGE_SIZE = 25;
const ALL_METHODS = { dtf: true, screen: true, embroidery: true };
const METHOD_LABEL = { dtf: "DTF", screen: "Screen", embroidery: "Embroidery" };
const TIER_MODE_LABEL = { global: "Global S&S tiers", custom: "Custom tiers", none: "No volume discount" };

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
    <div className="ax-col" style={{ gap: 10, borderTop: "1px solid var(--sep)", paddingTop: 14 }}>
      <h2 className="ax-t3">Payment</h2>
      <span className="ax-sub ax-small">
        S&amp;S charges blank orders to a card saved on your S&amp;S website account. Enter the email you sign in to the S&amp;S website with, then pick the card.
      </span>
      <div className="ax-grid3" style={{ alignItems: "end" }}>
        <Label label="S&S website sign-in email">
          <Input type="email" value={settings.paymentEmail || ""} onChange={(e) => { setProfiles(null); setSettings((s) => ({ ...s, paymentEmail: e.target.value, paymentProfileId: null, paymentProfileName: "" })); }} />
        </Label>
        <Button variant="ghost" icon={Search} onClick={find} loading={busy} disabled={busy || !settings.paymentEmail}>Find saved cards</Button>
        <Label label="Pay with">
          <Select value={settings.paymentProfileId || ""} onChange={(e) => { const p = options.find((o) => String(o.profileID) === e.target.value); setSettings((s) => ({ ...s, paymentProfileId: p ? p.profileID : null, paymentProfileName: p ? p.name : "" })); }}>
            <option value="">{options.length ? "Choose a card" : "Find saved cards first"}</option>
            {options.map((p) => <option key={p.profileID} value={p.profileID}>{p.name}{p.profileType ? ` (${p.profileType})` : ""}</option>)}
          </Select>
        </Label>
      </div>
      {msg && <Note tone="bad">{msg}</Note>}
    </div>
  );
}

async function api(url, options) {
  const res = await adminFetch(url, options);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

/** Page numbers with Previous / Next, used by Browse S&S and S&S added. */
function Pager({ page, totalPages, onPage, disabled, children, className }) {
  return (
    <div className={`${styles.pager} ${className || ""}`}>
      <span>{children}</span>
      <span className="ax-row" style={{ gap: 6 }}>
        <Button variant="ghost" size="sm" icon={ChevronLeft} aria-label="Previous page" disabled={disabled || page <= 1} onClick={() => onPage(page - 1)} />
        <span className="ax-num">Page {page} of {totalPages}</span>
        <Button variant="ghost" size="sm" icon={ChevronRight} aria-label="Next page" disabled={disabled || page >= totalPages} onClick={() => onPage(page + 1)} />
      </span>
    </div>
  );
}

function Thumb({ src, className }) {
  return (
    <span className={`${styles.thumb} ${className || ""}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {src ? <img src={src} alt="" loading="lazy" /> : <Shirt size={18} aria-hidden="true" />}
    </span>
  );
}

function SsCatalog() {
  const searchParams = useSearchParams();
  const tab = tabFrom(searchParams.get("tab"));
  const confirm = useConfirm();
  const panelRef = useRef(null);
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
  const [openRow, setOpenRow] = useState(""); // the product open in the right-hand panel
  const [panelTab, setPanelTab] = useState("shop");
  const [addedShow, setAddedShow] = useState("all"); // all | shown | hidden
  const [addedQuery, setAddedQuery] = useState("");
  const [addedMethod, setAddedMethod] = useState("");
  const [addedPage, setAddedPage] = useState(1);
  const [picked, setPicked] = useState(() => new Set()); // ticked rows for bulk actions
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkNote, setBulkNote] = useState("");
  const [tiersDraft, setTiersDraft] = useState(null);
  const [printDraft, setPrintDraft] = useState(null);
  const [tiersMsg, setTiersMsg] = useState("");

  // Settings
  const [settings, setSettings] = useState(null);
  const [shippingMethods, setShippingMethods] = useState({});
  const [settingsMsg, setSettingsMsg] = useState("");
  const [savingSettings, setSavingSettings] = useState(false);
  const [savedLive, setSavedLive] = useState(null); // liveOrders as last saved on the server (header pill), not the unsaved draft

  const loadMeta = useCallback(async () => {
    try {
      const data = await api("/api/admin/ss/meta");
      setMeta(data);
      setSettings(data.settings);
      setSavedLive(Boolean(data.settings?.liveOrders));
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

  // Phones: the edit panel sits under the list, so bring it into view when a garment is picked.
  useEffect(() => {
    if (!openRow || typeof window === "undefined" || !window.matchMedia?.("(max-width: 860px)").matches) return;
    panelRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [openRow]);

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
    const ok = await confirm({
      title: `Remove "${p.name}"?`,
      body: `Remove "${p.name}" from your website? This doesn't affect S&S. You can add it again later.`,
      confirmLabel: "Remove",
      danger: true,
    });
    if (!ok) return;
    setRowBusy(p.id);
    try {
      await api(`/api/admin/ss/products?id=${encodeURIComponent(p.id)}`, { method: "DELETE" });
      setAdded((prev) => prev.filter((x) => x.id !== p.id));
      if (openRow === p.id) setOpenRow("");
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
    setSavedLive(Boolean(data.settings?.liveOrders));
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
      setSavedLive(Boolean(data.settings?.liveOrders));
      setSettingsMsg("Settings saved.");
    } catch (e) {
      setSettingsMsg(e.message);
    } finally {
      setSavingSettings(false);
    }
  };

  const setShip = (k, v) => setSettings((s) => ({ ...s, shipTo: { ...s.shipTo, [k]: v } }));

  /* ---------- Confirm steps (saving to the store, live S&S orders, bulk actions) ---------- */
  const localStore = meta?.storeMode === "local";
  const whereSaved = localStore
    ? "Local test storage: this saves on this computer only (.data/ss-local-store.json), not the live store."
    : "This saves to the live store straight away.";

  const askSaveTiers = async () => {
    const ok = await confirm({
      title: "Save apparel volume pricing?",
      body: `The volume tiers and print pricing change the prices customers see for every S&S garment that uses them. ${whereSaved}`,
      confirmLabel: "Save pricing",
    });
    if (ok) saveTiers();
  };

  const askSaveSettings = async () => {
    const ok = await confirm({
      title: "Save S&S ordering settings?",
      body: `${settings?.liveOrders ? "Live S&S orders is ON: Send blank order to S&S will place real orders that S&S ships and bills." : "Live S&S orders is OFF: blank orders go to S&S as test orders."} ${whereSaved}`,
      confirmLabel: "Save settings",
      danger: Boolean(settings?.liveOrders),
    });
    if (ok) saveSettings();
  };

  const setLiveOrders = async (on) => {
    if (on) {
      const ok = await confirm({
        title: "Turn on live S&S orders?",
        body: "After you save, the Send blank order to S&S button places real orders that S&S ships and bills to your saved card. Off sends S&S test orders, which S&S creates and cancels straight away.",
        confirmLabel: "Turn on live orders",
        danger: true,
      });
      if (!ok) return;
    }
    setSettings((s) => ({ ...s, liveOrders: on }));
  };

  /* ---------- S&S added: filters, paging, bulk actions ---------- */
  const inCat = (p) => !addedCat || (p.categoryKeys || []).some((k) => k === addedCat || k.startsWith(`${addedCat}/`));
  const catMatches = (added || []).filter(inCat);
  const shownCount = catMatches.filter((p) => p.isVisible).length;
  const q = addedQuery.trim().toLowerCase();
  const filteredAdded = catMatches.filter((p) => {
    if (addedShow === "shown" && !p.isVisible) return false;
    if (addedShow === "hidden" && p.isVisible) return false;
    if (addedMethod && !(p.effectiveMethods?.methods || ALL_METHODS)[addedMethod]) return false;
    if (q && ![p.brandName, p.styleName, p.nameOverride, p.title, p.name].filter(Boolean).join(" ").toLowerCase().includes(q)) return false;
    return true;
  });
  const addedPages = Math.max(1, Math.ceil(filteredAdded.length / ADDED_PAGE_SIZE));
  const addedPageSafe = Math.min(addedPage, addedPages);
  const pageRows = filteredAdded.slice((addedPageSafe - 1) * ADDED_PAGE_SIZE, addedPageSafe * ADDED_PAGE_SIZE);
  // Bulk actions only ever touch ticked rows the current filters still show.
  const pickedRows = filteredAdded.filter((p) => picked.has(p.id));
  const allOnPagePicked = pageRows.length > 0 && pageRows.every((p) => picked.has(p.id));
  const openProduct = (added || []).find((p) => p.id === openRow) || null;
  const filterChange = (fn) => (v) => { fn(v); setAddedPage(1); setPicked(new Set()); };

  const togglePick = (id) => setPicked((prev) => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });
  const togglePickPage = () => setPicked((prev) => {
    const next = new Set(prev);
    for (const p of pageRows) { if (allOnPagePicked) next.delete(p.id); else next.add(p.id); }
    return next;
  });

  const runBulk = async (kind) => {
    const list = pickedRows;
    if (!list.length) return;
    const n = list.length;
    const plural = `${n} garment${n === 1 ? "" : "s"}`;
    const ask = {
      show: { title: `Show ${plural} in the shop?`, body: `Customers can find and order ${n === 1 ? "it" : "them"} straight away. ${whereSaved}`, confirmLabel: "Show in shop" },
      hide: { title: `Hide ${plural} from the shop?`, body: `Customers can no longer find or order ${n === 1 ? "it" : "them"}. ${whereSaved}`, confirmLabel: "Hide" },
      refresh: { title: `Refresh ${plural} from S&S?`, body: "Pulls the latest colours, sizes, photos and costs from S&S and updates the products (sent 20 at a time).", confirmLabel: "Refresh from S&S" },
      remove: { title: `Remove ${plural} from your website?`, body: "This doesn't affect S&S. You can add them again later from Browse S&S.", confirmLabel: `Remove ${plural}`, danger: true },
    }[kind];
    if (!(await confirm(ask))) return;
    setBulkBusy(true);
    setBulkNote("");
    let ok = 0;
    const failed = [];
    try {
      if (kind === "show" || kind === "hide") {
        for (const p of list) {
          try {
            const data = await api("/api/admin/ss/products", {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ id: p.id, isVisible: kind === "show" }),
            });
            setAdded((prev) => prev.map((x) => (x.id === p.id ? data.product : x)));
            ok += 1;
          } catch (e) { failed.push(e.message); }
        }
      } else if (kind === "refresh") {
        const ids = list.map((p) => p.ssStyleId);
        for (let i = 0; i < ids.length; i += 20) {
          try {
            const data = await api("/api/admin/ss/import", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ styleIds: ids.slice(i, i + 20) }),
            });
            for (const r of data.results || []) { if (r.ok) ok += 1; else failed.push(r.error); }
          } catch (e) { failed.push(e.message); }
        }
        await loadAdded();
      } else if (kind === "remove") {
        for (const p of list) {
          try {
            await api(`/api/admin/ss/products?id=${encodeURIComponent(p.id)}`, { method: "DELETE" });
            setAdded((prev) => prev.filter((x) => x.id !== p.id));
            if (openRow === p.id) setOpenRow("");
            ok += 1;
          } catch (e) { failed.push(e.message); }
        }
      }
    } finally {
      setBulkBusy(false);
      setPicked(new Set());
      const verb = { show: "Shown in shop", hide: "Hidden", refresh: "Refreshed", remove: "Removed" }[kind];
      setBulkNote(`${verb}: ${ok}.${failed.length ? ` ${failed.length} failed: ${failed.filter(Boolean).slice(0, 2).join("; ")}` : ""}`);
    }
  };

  /* ---------- Shared header bits ---------- */
  const connectionPill = meta ? (
    <Pill tone={configured && !meta.apiError ? "ready" : "cancel"}>
      {configured ? (meta.apiError ? "S&S API error" : `Connected · ${meta.apiHost}`) : "S&S API keys missing"}
    </Pill>
  ) : null;
  const localPill = localStore ? (
    <Pill tone="pending" title="Local development saves S&S products to .data/ss-local-store.json, not the live database.">Local test storage</Pill>
  ) : null;
  const notices = (
    <>
      {metaError && <Note tone="bad">{metaError}</Note>}
      {meta && !configured && (
        <Note tone="bad" title="S&S API keys missing">
          Add your S&amp;S account number and API key in <Link href="/admin/settings?tab=suppliers" style={{ fontWeight: 700, textDecoration: "underline" }}>Settings › Suppliers</Link> (S&amp;S Activewear API).
          Get them from en-ca.ssactivewear.com → My Account, or api-ca@ssactivewear.com. Keys are stored encrypted and never shown in the browser.
        </Note>
      )}
      {meta?.apiError && <Note tone="bad">S&amp;S API: {meta.apiError}</Note>}
    </>
  );
  const head = (title, subtitle, actions) => (
    <>
      <PageHeader title={title} subtitle={subtitle} actions={actions} />
      {notices}
    </>
  );
  const settingsLoading = !settings && !metaError ? <SkeletonCard rows={6} /> : null;

  /* ---------- Views ---------- */
  if (tab === "browse") {
    return (
      <>
        {head(
          "Browse S&S",
          "Pick garments from S&S Activewear Canada and add them to the shop. Customers pay 2× the S&S cost plus decoration and only ever see the final price; S&S cost stays admin-only. Your custom Apparel catalog is not affected.",
          <>
            {connectionPill}
            {savedLive !== null ? <Pill tone={savedLive ? "prod" : "done"}>{savedLive ? "Live S&S orders on" : "S&S test orders"}</Pill> : null}
            {localPill}
          </>,
        )}

        <Card pad className="ax-rise d1">
          <form onSubmit={(e) => { e.preventDefault(); setPage(1); setSubmittedSearch(search.trim()); }} className={styles.filters}>
            <label className={styles.searchField}>
              <span className="ax-sr">Search S&amp;S styles</span>
              <Search size={15} aria-hidden="true" />
              <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search style, brand or number (e.g. Gildan 5000, hoodie)" disabled={!configured} />
            </label>
            <Select value={brand} onChange={(e) => { setBrand(e.target.value); setPage(1); }} disabled={!configured} aria-label="Brand">
              <option value="">All brands</option>
              {(meta?.brands || []).map((b) => <option key={b} value={b}>{b}</option>)}
            </Select>
            <TaxonomySelect value={category} onChange={(v) => { setCategory(v); setPage(1); }} disabled={!configured} aria-label="Filter by category" leading={[{ value: "", label: "All categories" }]} className="ax-select" style={{ minWidth: 0 }} />
            <Button type="submit" variant="ink" icon={Search} disabled={!configured}>Search</Button>
          </form>
        </Card>

        <Card className={styles.selBar}>
          <b>{selected.size} selected</b>
          <span className="ax-ter ax-small" style={{ flex: "1 1 220px" }}>Added styles are placed in categories automatically (change one later in S&amp;S added).</span>
          {selected.size > 0 && <Button variant="ghost" onClick={() => setSelected(new Set())}>Clear</Button>}
          <Button variant="primary" icon={Plus} loading={Boolean(importing)} disabled={!selected.size || Boolean(importing)} onClick={() => importStyles([...selected])}>Add selected</Button>
        </Card>
        {importNote && <Note tone={/failed/.test(importNote) ? "warn" : "ok"}>{importNote}</Note>}

        {browseError && <Card><ErrorState title="Could not load the S&S catalogue">{browseError}</ErrorState></Card>}
        {((browseLoading && !browse) || (!meta && !metaError)) && (
          <div className={styles.grid} aria-busy="true" aria-label="Loading S&S catalogue">
            {Array.from({ length: 8 }, (_, i) => (
              <div key={i} className="ax-card" style={{ overflow: "hidden" }}>
                <Skeleton h={0} r={0} style={{ aspectRatio: "1 / 1", height: "auto" }} />
                <div className="ax-col" style={{ padding: 12 }}><Skeleton w="50%" h={11} /><Skeleton w="85%" /><Skeleton w="60%" h={11} /></div>
              </div>
            ))}
          </div>
        )}

        {browse && (
          <>
            <div className={styles.grid} style={{ opacity: browseLoading ? 0.6 : 1 }}>
              {browse.styles.map((s) => {
                const isAdded = s.imported || addedIds.has(s.styleID);
                const isSel = selected.has(s.styleID);
                const busy = importing?.has(s.styleID);
                return (
                  <article key={s.styleID} className={`ax-card ax-lift ${styles.styleCard} ${isSel ? styles.sel : ""}`}>
                    <label className={styles.photo}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {s.image ? <img src={s.image} alt="" loading="lazy" /> : null}
                      <span className={styles.photoCheck}>
                        <input type="checkbox" checked={isSel} onChange={() => toggleSelect(s.styleID)} aria-label={`Select ${s.brandName} ${s.styleName}`} />
                      </span>
                      {isAdded && <span className={styles.photoBadge}><Pill tone="ready" dot={false}>Added</Pill></span>}
                      {s.newStyle && !isAdded && <span className={styles.photoBadge}><Pill tone="received" dot={false}>New</Pill></span>}
                    </label>
                    <div className={styles.styleBody}>
                      <span className="ax-code ax-ter ax-small">{s.brandName} {s.styleName}</span>
                      <b>{s.title}</b>
                      <span className="ax-ter ax-small">{s.colors} colours · {s.sizes} sizes{s.baseCategory ? ` · ${s.baseCategory}` : ""}</span>
                      <span className={styles.priceLine}>
                        <span className="ax-sub">Cost from <b className="ax-num">{money(s.minCost)}</b></span>
                        <span className="ax-sub">Sells from <b className="ax-num ax-ok">{money(s.fromPrice)}</b></span>
                      </span>
                      <Button
                        variant={isAdded ? "ghost" : "primary"}
                        size="sm"
                        icon={isAdded ? RefreshCw : Plus}
                        loading={busy}
                        disabled={Boolean(importing)}
                        onClick={() => importStyles([s.styleID])}
                      >
                        {isAdded ? "Refresh from S&S" : "Quick add"}
                      </Button>
                    </div>
                  </article>
                );
              })}
            </div>
            {!browse.styles.length && (
              <Card><Empty icon={PackageSearch} title="No S&S styles match.">Try a style number such as 5000 or a word such as &quot;hoodie&quot;.</Empty></Card>
            )}
            <Card>
              <Pager page={browse.page} totalPages={totalPages} disabled={browseLoading} onPage={(n) => setPage(n)}>
                {browse.total.toLocaleString()} styles{browseLoading ? " · updating…" : ""} · garment photos come from S&amp;S
              </Pager>
            </Card>
          </>
        )}
      </>
    );
  }

  if (tab === "added") {
    const p = openProduct;
    return (
      <>
        {head(
          "S&S added",
          `${added ? added.length.toLocaleString() : "—"} S&S garment${added?.length === 1 ? "" : "s"} in the shop. Pick one to edit it on the right. Cost stays admin-only.`,
          <>
            {connectionPill}
            {localPill}
            <Button variant="primary" icon={Plus} href="/admin/apparel/ss?tab=browse">Add from S&amp;S</Button>
          </>,
        )}

        {addedError && <Card><ErrorState title="Could not load S&S products" onRetry={loadAdded}>{addedError}</ErrorState></Card>}
        {!added && !addedError && <SkeletonCard rows={8} />}
        {added && !added.length && (
          <Card>
            <Empty icon={PackageSearch} title="No S&S products yet." action={<Button variant="primary" icon={Plus} href="/admin/apparel/ss?tab=browse">Browse S&amp;S</Button>}>
              Use Browse S&amp;S to quick-add some.
            </Empty>
          </Card>
        )}

        {added && added.length > 0 && (
          <>
            <div className="ax-row ax-rise d1" style={{ gap: 10 }}>
              <Segmented
                label="Show"
                value={addedShow}
                onChange={filterChange(setAddedShow)}
                options={[
                  { value: "all", label: `All ${catMatches.length}` },
                  { value: "shown", label: `In shop ${shownCount}` },
                  { value: "hidden", label: `Hidden ${catMatches.length - shownCount}` },
                ]}
              />
              <label className={styles.searchField} style={{ flex: "1 1 220px", maxWidth: 300 }}>
                <span className="ax-sr">Search added garments</span>
                <Search size={15} aria-hidden="true" />
                <Input value={addedQuery} onChange={(e) => { setAddedQuery(e.target.value); setAddedPage(1); setPicked(new Set()); }} placeholder="Search style, brand or name" />
              </label>
              <TaxonomySelect value={addedCat} onChange={filterChange(setAddedCat)} aria-label="Filter added products by category" leading={[{ value: "", label: "All categories" }]} className="ax-select" style={{ minWidth: 0, width: "auto", maxWidth: 260 }} />
              <Select value={addedMethod} onChange={(e) => { setAddedMethod(e.target.value); setAddedPage(1); setPicked(new Set()); }} aria-label="Filter by decoration method" style={{ width: "auto" }}>
                <option value="">All methods</option>
                <option value="dtf">Offers DTF</option>
                <option value="screen">Offers screen print</option>
                <option value="embroidery">Offers embroidery</option>
              </Select>
              <span className="ax-ter ax-small">{filteredAdded.length} of {added.length}</span>
            </div>
            {bulkNote && <Note tone={/failed/.test(bulkNote) ? "warn" : "ok"}>{bulkNote}</Note>}

            <div className={styles.split}>
              <div className={styles.splitMain}>
                <Card className="ax-rise d2" style={{ overflow: "hidden", padding: 0 }}>
                  <div className={styles.bulkBar}>
                    {pickedRows.length > 0 ? (
                      <>
                        <b>{pickedRows.length} selected</b>
                        <span className="ax-ter">·</span>
                        <Button variant="plain" size="sm" disabled={bulkBusy} onClick={() => runBulk("show")}>Show in shop…</Button>
                        <Button variant="plain" size="sm" disabled={bulkBusy} onClick={() => runBulk("hide")}>Hide…</Button>
                        <Button variant="plain" size="sm" disabled={bulkBusy} onClick={() => runBulk("refresh")}>Refresh from S&amp;S…</Button>
                        <Button variant="plain" size="sm" disabled={bulkBusy} onClick={() => runBulk("remove")} style={{ color: "var(--red)" }}>Remove…</Button>
                        <Button variant="plain" size="sm" disabled={bulkBusy} onClick={() => setPicked(new Set())}>Clear</Button>
                      </>
                    ) : (
                      <span className="ax-ter">Tick garments to show, hide, refresh or remove several at once.</span>
                    )}
                    <span className={`ax-ter ${styles.count}`}>{bulkBusy ? "Working…" : `${filteredAdded.length.toLocaleString()} garments · ${ADDED_PAGE_SIZE} a page`}</span>
                  </div>
                  {filteredAdded.length ? (
                    <div className="ax-tblwrap">
                      <table className={`ax-tbl ${styles.addedTbl}`}>
                        <thead>
                          <tr>
                            <th className={styles.tickCell}>
                              <label className={styles.tick}><input type="checkbox" checked={allOnPagePicked} onChange={togglePickPage} aria-label="Select all on this page" /></label>
                            </th>
                            <th>Garment</th><th>Category</th><th>Decoration</th><th className="r">Sells from</th><th>Shop</th><th aria-label="Edit" />
                          </tr>
                        </thead>
                        <tbody>
                          {pageRows.map((row) => {
                            const name = row.nameOverride || row.title || row.name;
                            const methods = row.effectiveMethods?.methods || ALL_METHODS;
                            return (
                              <tr
                                key={row.id}
                                className={`clickable${openRow === row.id ? " on" : ""}`}
                                style={{ opacity: rowBusy === row.id ? 0.6 : 1 }}
                                onClick={() => { setOpenRow(row.id); }}
                              >
                                <td data-label="" className={styles.tickCell} onClick={(e) => e.stopPropagation()}>
                                  <label className={styles.tick}><input type="checkbox" checked={picked.has(row.id)} onChange={() => togglePick(row.id)} aria-label={`Select ${name}`} /></label>
                                </td>
                                <td data-label="Garment">
                                  <div className={styles.garment}>
                                    <Thumb src={row.image} />
                                    <span className="ax-col" style={{ gap: 1, minWidth: 0 }}>
                                      <b>{name}</b>
                                      <span className="ax-ter ax-small">{row.brandName} {row.styleName} · {row.colors} colours · {(row.sizes || []).join(", ")}</span>
                                    </span>
                                  </div>
                                </td>
                                <td data-label="Category"><span className="ax-sub">{row.categoryLabel || "Uncategorized"}</span></td>
                                <td data-label="Decoration">
                                  <span className={styles.methods}>
                                    {Object.keys(METHOD_LABEL).filter((m) => methods[m]).map((m) => <Pill key={m} dot={false}>{METHOD_LABEL[m]}</Pill>)}
                                  </span>
                                </td>
                                <td data-label="Sells from" className="r">
                                  <span className="ax-col" style={{ gap: 1, alignItems: "flex-end" }}>
                                    <b className="ax-num">{money(row.startingPrice)}</b>
                                    <span className="ax-ter ax-small ax-num">cost {money(row.minCost)}–{money(row.maxCost)}</span>
                                  </span>
                                </td>
                                <td data-label="Shop" onClick={(e) => e.stopPropagation()}>
                                  <Switch checked={row.isVisible} disabled={Boolean(rowBusy)} onChange={(v) => patchProduct(row.id, { isVisible: v })} label={`Visible in shop: ${name}`} />
                                </td>
                                <td data-label="">
                                  <Button variant="plain" size="sm" icon={Pencil} aria-label={`Edit ${name}`} onClick={(e) => { e.stopPropagation(); setOpenRow(row.id); }} />
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <Empty icon={Search} title="Nothing matches these filters.">Change the search, category or method filter.</Empty>
                  )}
                  <Pager className={styles.pagerTop} page={addedPageSafe} totalPages={addedPages} onPage={setAddedPage}>
                    {filteredAdded.length
                      ? `Showing ${(addedPageSafe - 1) * ADDED_PAGE_SIZE + 1} to ${Math.min(addedPageSafe * ADDED_PAGE_SIZE, filteredAdded.length)} of ${filteredAdded.length.toLocaleString()}`
                      : "Showing 0"}
                  </Pager>
                </Card>
              </div>

              <div className={styles.splitSide} ref={panelRef}>
                {p ? (
                  <Card className={`ax-rise ${styles.panel}`} key={p.id} style={{ opacity: rowBusy === p.id ? 0.7 : 1 }}>
                    <div className={styles.panelHead}>
                      <Thumb src={p.image} className={styles.panelThumb} />
                      <div className="ax-col" style={{ gap: 2, flex: 1, minWidth: 0 }}>
                        <span className="ax-code ax-ter" style={{ fontSize: 11, fontWeight: 500 }}>
                          {p.brandName} · {p.styleName}{p.lastSyncedAt ? ` · synced ${new Date(p.lastSyncedAt).toLocaleDateString()}` : ""}
                        </span>
                        <b style={{ fontSize: 15, lineHeight: "19px" }}>{p.nameOverride || p.title || p.name}</b>
                        <span className="ax-ter ax-small">{p.colors} colours · {(p.sizes || []).join(", ")}</span>
                      </div>
                      <Button variant="ghost" size="sm" icon={X} aria-label="Close panel" onClick={() => setOpenRow("")} />
                    </div>
                    <div className={styles.ptabs} role="tablist" aria-label="Product sections">
                      {[["shop", "Shop"], ["pricing", "Pricing"], ["print", "Print areas"], ["seo", "SEO"], ["merchant", "Google Merchant"]].map(([id, label]) => (
                        <button key={id} type="button" role="tab" aria-selected={panelTab === id} className={`${styles.ptab} ${panelTab === id ? styles.on : ""}`} onClick={() => setPanelTab(id)}>
                          {label}
                        </button>
                      ))}
                    </div>

                    <div className={styles.panelBody} style={{ display: panelTab === "shop" ? "flex" : "none" }}>
                      <SwitchRow title="Visible in shop" sub="Customers can find and order it" checked={p.isVisible} disabled={Boolean(rowBusy)} onChange={(v) => patchProduct(p.id, { isVisible: v })} />
                      <label className={styles.line}>
                        <span>Category</span>
                        <span className={styles.lineSelect}>
                          <CategorySelect value={p.categoryChoice} onChange={(v) => patchProduct(p.id, { category: v })} disabled={Boolean(rowBusy)} autoLabel={`Auto: ${p.categoryAutoLabel || "from S&S"}`} />
                        </span>
                      </label>
                      <span className="ax-ter ax-small" style={{ marginTop: -4 }}>Now in {p.categoryLabel || "Uncategorized"}.</span>
                      <label className={styles.line}>
                        <span>Minimum quantity</span>
                        <Input className={styles.lineInput} type="number" min="1" defaultValue={p.minimumOrderQuantity ?? ""} placeholder={`Global (${settings?.defaultMinimumQty ?? 1})`} title="Leave empty to use the global minimum" onBlur={(e) => (e.target.value === "" ? null : Number(e.target.value)) !== (p.minimumOrderQuantity ?? null) && patchProduct(p.id, { minimumOrderQuantity: e.target.value === "" ? null : e.target.value })} />
                      </label>
                      <label className={styles.line}>
                        <span>Embroidery setup</span>
                        <Input className={styles.lineInput} type="number" min="0" step="0.01" defaultValue={p.embroiderySetupFee || ""} placeholder={`Global (${Number(settings?.embroidery?.setupFee ?? 50).toFixed(2)})`} onBlur={(e) => Number(e.target.value || 0) !== Number(p.embroiderySetupFee || 0) && patchProduct(p.id, { embroiderySetupFee: e.target.value || 0 })} title="This product's own embroidery setup fee per location (front + back = 2 × the fee). Leave empty to use the global fee (Decoration prices)." />
                      </label>
                      <div className={styles.decoBlock}>
                        <DecorationTicks product={p} disabled={Boolean(rowBusy)} onPatch={(patch) => patchProduct(p.id, patch)} />
                      </div>
                      <div className={styles.facts}>
                        <span className="ax-ter">S&amp;S cost</span><b className="ax-num">{money(p.minCost)}–{money(p.maxCost)}</b>
                        <span className="ax-ter">Sells from</span><b className="ax-num">{money(p.startingPrice)}</b>
                        <span className="ax-ter">Volume tiers</span><span>{TIER_MODE_LABEL[p.tierMode || "global"] || p.tierMode}</span>
                      </div>
                    </div>

                    <div className={styles.panelBody} style={{ display: panelTab === "shop" ? "none" : "flex", paddingTop: 14 }}>
                      <SsProductMore
                        key={p.id + (p.tierMode || "") + JSON.stringify(p.seo || {})}
                        product={p}
                        globalTiers={settings?.tiers || []}
                        busy={rowBusy === p.id}
                        view={panelTab}
                        onPatch={(patch) => patchProduct(p.id, patch)}
                      />
                    </div>

                    <div className={styles.panelFoot}>
                      <Button variant="ghost" size="sm" icon={ExternalLink} href={`/apparel/${p.id}`} target="_blank">View in shop</Button>
                      <Button variant="ghost" size="sm" icon={RefreshCw} disabled={Boolean(rowBusy)} onClick={() => refreshProduct(p)}>Refresh</Button>
                      <span style={{ flex: 1 }} />
                      <Button variant="danger" size="sm" icon={Trash2} disabled={Boolean(rowBusy)} onClick={() => removeProduct(p)}>Remove…</Button>
                    </div>
                  </Card>
                ) : (
                  <Card className={styles.panel}>
                    <Empty icon={Shirt} title="Pick a garment">Its shop settings, pricing, print areas, SEO text and Google Merchant listing open here.</Empty>
                  </Card>
                )}
              </div>
            </div>
          </>
        )}
      </>
    );
  }

  if (tab === "tiers") {
    const saveBtn = <Button variant="primary" icon={Check} loading={savingSettings} disabled={savingSettings || !tiersDraft} onClick={askSaveTiers}>Save pricing…</Button>;
    return (
      <>
        {head("Apparel volume pricing", "Quantity discounts and print pricing for every S&S garment. Customers only ever see the final price.", <>{localPill}{saveBtn}</>)}
        {!tiersDraft ? settingsLoading : (
          <>
            <div className={styles.pricingCols}>
              <Card className="ax-rise d2">
                <CardHead title="Volume tiers" sub="Products can use their own tiers under S&S added › Pricing" />
                <div className="ax-card-body ax-col" style={{ gap: 12 }}>
                  <span className="ax-sub ax-small">
                    A percentage off the whole per-garment price (garment + decoration) once an order reaches the quantity. Applies to every
                    S&amp;S product set to &quot;Use global S&amp;S tiers&quot; (the default). Customers see &quot;Buy 24+, save 3%&quot; style hints and the discounted price.
                  </span>
                  <TiersEditor tiers={tiersDraft} onChange={setTiersDraft} examplePrice={10} />
                </div>
              </Card>
              <Card className="ax-rise d3">
                <CardHead title="Print pricing" />
                <div className="ax-card-body ax-col" style={{ gap: 12 }}>
                  <span className="ax-sub ax-small">
                    Logo area (sq in) × your cost × markup, added to each garment. Small orders use the higher markups and show as
                    their own row in the customer&apos;s tier table. Customers never see the rate, only final prices.
                  </span>
                  {printDraft && <PrintPricingEditor value={printDraft} onChange={setPrintDraft} />}
                </div>
              </Card>
            </div>
            <div className="ax-row" style={{ gap: 12 }}>
              {saveBtn}
              {tiersMsg && <Note tone={tiersMsg.startsWith("Saved.") ? "ok" : "bad"}>{tiersMsg}</Note>}
            </div>
          </>
        )}
      </>
    );
  }

  if (tab === "decoration") {
    const title = "Decoration prices";
    const sub = "Which methods each garment type offers, and the screen print and embroidery price grids.";
    if (!settings) return <>{head(title, sub, localPill)}{settingsLoading}</>;
    return (
      <DecorationSettings
        key={settings.updatedAt || "s"}
        settings={settings}
        liveNote={`The methods by category, the screen print grid and the embroidery grid are saved together and change the decoration prices customers see. ${whereSaved}`}
        header={(saveButton) => head(title, sub, <>{localPill}{saveButton}</>)}
        onSave={async (partial) => { const saved = await postSettings(partial); loadAdded(); return saved; }}
      />
    );
  }

  if (tab === "print") {
    return (
      <>
        {head("Print areas", "Default print boxes for each garment type. Every S&S product of that type uses them, scaled by its own size chart.", localPill)}
        {!settings ? settingsLoading : (
          <PrintTemplatesTab
            settings={settings}
            products={added}
            onSave={async (printTemplates) => { await postSettings({ printTemplates }); await loadAdded(); }}
          />
        )}
      </>
    );
  }

  if (tab === "invoices") {
    return <SsInvoicesTab header={(importButton) => head("S&S invoices", "Imported from S&S and matched to apparel orders by PO or AWM- code. Supplier costs, admins only.", importButton)} />;
  }

  // tab === "settings": S&S ordering
  const saveSettingsBtn = <Button variant="primary" icon={Check} loading={savingSettings} disabled={savingSettings || !settings} onClick={askSaveSettings}>Save settings…</Button>;
  return (
    <>
      {head("S&S ordering", "Used by Send blank order to S&S on apparel orders. Blanks ship to this address for decoration.", <>{localPill}{saveSettingsBtn}</>)}
      {!settings ? settingsLoading : (
        <>
          <div className={`ax-rise d1 ${styles.live} ${settings.liveOrders ? styles.liveOn : ""}`}>
            <Switch checked={Boolean(settings.liveOrders)} onChange={setLiveOrders} label="Live S&S orders" />
            <span style={{ flex: 1 }}>
              <b>Live S&amp;S orders</b> ·{" "}
              {settings.liveOrders
                ? "ON: the order button places real orders that S&S ships and bills."
                : "OFF: orders are sent as S&S test orders, which S&S creates and cancels immediately."}
            </span>
          </div>

          <Card className="ax-rise d2">
            <CardHead title="Default shipping address" sub="Where S&S sends the blanks. You can still send one order to the customer instead." />
            <div className="ax-card-body ax-grid3">
              {[["customer", "Company"], ["attn", "Attention"], ["address", "Street address"], ["city", "City"], ["state", "Province (e.g. ON)"], ["zip", "Postal code"]].map(([k, l]) => (
                <Label key={k} label={l}>
                  <Input value={settings.shipTo?.[k] || ""} onChange={(e) => setShip(k, e.target.value)} />
                </Label>
              ))}
            </div>
          </Card>

          <Card className="ax-rise d3">
            <CardHead
              title="Default billing address"
              sub="The address your card is billed to. S&S bills the card saved on your S&S account, so keep it the same there; it is shown on each blank order for your records."
              right={(
                <Button variant="ghost" size="sm" onClick={() => setSettings((s) => ({ ...s, billTo: { company: s.shipTo?.customer || "", attn: s.shipTo?.attn || "", address: s.shipTo?.address || "", city: s.shipTo?.city || "", state: s.shipTo?.state || "", zip: s.shipTo?.zip || "", country: "CA" } }))}>
                  Same as shipping
                </Button>
              )}
            />
            <div className="ax-card-body ax-grid3">
              {[["company", "Company / name on card"], ["attn", "Attention"], ["address", "Street address"], ["city", "City"], ["state", "Province (e.g. ON)"], ["zip", "Postal code"]].map(([k, l]) => (
                <Label key={k} label={l}>
                  <Input value={settings.billTo?.[k] || ""} onChange={(e) => setSettings((s) => ({ ...s, billTo: { ...(s.billTo || {}), [k]: e.target.value } }))} />
                </Label>
              ))}
            </div>
          </Card>

          <Card pad className="ax-rise d4 ax-col" style={{ gap: 14 }}>
            <div className="ax-grid3">
              <Label label="Shipping method">
                <Select value={settings.shippingMethod} onChange={(e) => setSettings((s) => ({ ...s, shippingMethod: e.target.value }))}>
                  {Object.entries(shippingMethods).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
                </Select>
              </Label>
              <Label label="Confirmation email (optional)">
                <Input type="email" value={settings.emailConfirmation || ""} onChange={(e) => setSettings((s) => ({ ...s, emailConfirmation: e.target.value }))} />
              </Label>
              <Label label="Minimum order, all products (1 = none)">
                <Input type="number" min="1" value={settings.defaultMinimumQty} onChange={(e) => setSettings((s) => ({ ...s, defaultMinimumQty: e.target.value }))} />
              </Label>
            </div>
            <PaymentSettings settings={settings} setSettings={setSettings} />
          </Card>

          <div className="ax-row" style={{ gap: 12 }}>
            {saveSettingsBtn}
            {settingsMsg && <Note tone={settingsMsg === "Settings saved." ? "ok" : "bad"}>{settingsMsg}</Note>}
          </div>
        </>
      )}
    </>
  );
}

export default function SsCatalogPage() {
  return (
    <Suspense fallback={<SkeletonCard rows={6} />}>
      <SsCatalog />
    </Suspense>
  );
}
