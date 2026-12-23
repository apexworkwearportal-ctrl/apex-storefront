"use client";

import { useEffect, useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { db } from "@/lib/firebase";
import { doc, getDoc, setDoc, collection, getDocs } from "firebase/firestore";
import { Save, Plus, Trash2, Calculator, Search, TrendingUp, ListOrdered } from "lucide-react";
import { calculateCustomPrintPrice } from "@/lib/custom-print-pricing";
import { adminFetch } from "@/lib/admin-fetch";
import {
  PageHeader, Card, CardHead, Button, Pill, Label, Input, Select, Note, Empty, ErrorState,
  Skeleton, SkeletonCard, Sheet, Table, useConfirm, cx,
} from "@/components/admin/ui";
import css from "./page.module.css";

// Input with a unit after it ($, %, x).
function Affix({ unit, children }) {
  return <span className={css.affix}>{children}<span aria-hidden="true">{unit}</span></span>;
}

// One label/value line in a results box.
function Line({ label, children, className }) {
  return <div className={cx(css.line, className)}><span>{label}</span><span>{children}</span></div>;
}

function LoadingBlock({ text, cards = 2 }) {
  return (
    <div className="ax-col" style={{ gap: 16 }} aria-busy="true">
      <span className="ax-sr" role="status">{text}</span>
      <Skeleton w={260} h={32} r={10} />
      {Array.from({ length: cards }, (_, i) => <SkeletonCard key={i} rows={5} />)}
    </div>
  );
}

// ─── Calculator Tab ─────────────────────────────────────────────────────────
function CalculatorTab({ sitewiseSettings }) {
  const [baseCost, setBaseCost] = useState(10);
  const [quantity, setQuantity] = useState(50);
  const [setupCharge, setSetupCharge] = useState(sitewiseSettings?.defaultSetupCharge || 0);
  const [overrideMarkup, setOverrideMarkup] = useState("");
  const [result, setResult] = useState(null);
  const [categories, setCategories] = useState([]);
  const [selectedCategory, setSelectedCategory] = useState("");
  const [loadingCats, setLoadingCats] = useState(true);

  useEffect(() => {
    const fetchCategories = async () => {
      try {
        const snap = await getDocs(collection(db, "categories"));
        const list = [];
        snap.forEach(d => list.push({ id: d.id, ...d.data() }));
        setCategories(list.filter(c => c.useCustomMarkup));
      } catch (e) {
        console.error("Failed to load categories", e);
      } finally {
        setLoadingCats(false);
      }
    };
    fetchCategories();
  }, []);

  const calculate = () => {
    const numBase = parseFloat(baseCost) || 0;
    const numQty = parseInt(quantity) || 1;
    const numSetup = parseFloat(setupCharge) || 0;

    let appliedMarkup = 30;
    let source = "Sitewise Default";

    if (selectedCategory) {
      const cat = categories.find(c => c.id === selectedCategory);
      if (cat && cat.useCustomMarkup) {
        appliedMarkup = parseFloat(cat.markupPercent) || 30;
        source = `Category: ${cat.name}`;
      }
    } else if (overrideMarkup !== "") {
      appliedMarkup = parseFloat(overrideMarkup) || 30;
      source = "Manual Override";
    } else {
      const s = sitewiseSettings;
      if (s?.globalMarkupType === "tiers" && s?.quantityTiers?.length > 0) {
        const tier = s.quantityTiers.find(t => numQty >= parseInt(t.minQty) && numQty <= parseInt(t.maxQty));
        if (tier) {
          appliedMarkup = parseFloat(tier.markupPercent) || 30;
          source = `Tier (${tier.minQty}–${tier.maxQty} units)`;
        } else {
          appliedMarkup = parseFloat(s?.defaultMarkupPercent) || 30;
          source = "Sitewise Default (no matching tier)";
        }
      } else {
        appliedMarkup = parseFloat(s?.defaultMarkupPercent) || 30;
      }
    }

    const markupAmt = numBase * (appliedMarkup / 100);
    const finalPrice = numBase + markupAmt + numSetup;
    const totalRevenue = finalPrice * numQty;
    const totalCost = numBase * numQty;
    const totalProfit = totalRevenue - totalCost - numSetup;
    const marginPct = ((finalPrice - numBase) / finalPrice) * 100;

    setResult({ appliedMarkup, source, markupAmt, finalPrice, totalRevenue, totalCost, totalProfit, marginPct, numBase, numQty, numSetup });
  };

  return (
    <>
      <PageHeader title="Price calculator" subtitle="Test selling prices with the real markup formulas before you apply them." />

      <div className="ax-grid2" style={{ gap: 16, alignItems: "start" }}>
        <Card pad className="ax-sec ax-rise d1">
          <h2 className="ax-t3">Simulator inputs</h2>
          <Label label="Base cost from SinaLite or catalog (CAD)" help="Raw cost from SinaLite or the catalog API.">
            <Affix unit="$"><Input type="number" step="0.01" value={baseCost} onChange={e => setBaseCost(e.target.value)} /></Affix>
          </Label>
          <Label label="Order quantity">
            <Input type="number" value={quantity} onChange={e => setQuantity(e.target.value)} />
          </Label>
          <Label label="Setup or fixed charge (CAD)">
            <Affix unit="$"><Input type="number" step="0.01" value={setupCharge} onChange={e => setSetupCharge(e.target.value)} /></Affix>
          </Label>
          <hr className="ax-divider" />
          <Label label="Test against a category markup">
            {loadingCats ? (
              <span className="ax-ter ax-small" role="status">Loading categories...</span>
            ) : (
              <Select value={selectedCategory} onChange={e => { setSelectedCategory(e.target.value); setOverrideMarkup(""); }}>
                <option value="">Use sitewide, or the manual override below</option>
                {categories.map(c => (
                  <option key={c.id} value={c.id}>{c.name} ({c.markupPercent}%)</option>
                ))}
              </Select>
            )}
          </Label>
          {!selectedCategory && (
            <Label label="Manual markup override">
              <Affix unit="%">
                <Input type="number" step="0.1" placeholder="Leave blank to use sitewide" value={overrideMarkup} onChange={e => setOverrideMarkup(e.target.value)} />
              </Affix>
            </Label>
          )}
          <Button variant="primary" icon={Calculator} onClick={calculate} className={css.touch}>Calculate price</Button>
        </Card>

        {result ? (
          <Card pad className="ax-sec ax-rise d2" aria-live="polite">
            <h2 className="ax-t3">Result</h2>

            <div className={css.box}>
              <span className="ax-cap">Markup source</span>
              <b style={{ fontSize: 15 }}>{result.source}</b>
              <span className="ax-ter ax-small">Applied markup: <b className="ax-num">{result.appliedMarkup}%</b></span>
            </div>

            <div>
              <h3 className="ax-cap" style={{ margin: "4px 0 2px" }}>Per unit</h3>
              <div className={css.rows}>
                <Line label="Base cost">${result.numBase.toFixed(2)}</Line>
                <Line label={`Markup (${result.appliedMarkup}%)`}><span className="ax-ok">+${result.markupAmt.toFixed(2)}</span></Line>
                <Line label="Setup charge">+${result.numSetup.toFixed(2)}</Line>
              </div>
              <div className={css.total} style={{ marginTop: 6 }}>
                <span>Selling price</span>
                <b>${result.finalPrice.toFixed(2)} CAD</b>
              </div>
              <Line label="Gross margin">
                <span className={result.marginPct > 20 ? "ax-ok" : "ax-warn"}>{result.marginPct.toFixed(1)}%</span>
              </Line>
            </div>

            <div>
              <h3 className="ax-cap" style={{ margin: "4px 0 2px" }}>Order totals ({result.numQty} units)</h3>
              <div className={css.rows}>
                <Line label="Total revenue">${result.totalRevenue.toFixed(2)}</Line>
                <Line label="Total base cost">-${result.totalCost.toFixed(2)}</Line>
                <Line label={<b style={{ color: "var(--l1)" }}>Estimated profit</b>} className={css.lineTop}>
                  <span className="ax-ok">${result.totalProfit.toFixed(2)}</span>
                </Line>
              </div>
            </div>
            <span className="ax-ter ax-small">Admin only. This calculator does not include sales, category tiers, category setup charges or product overrides.</span>
          </Card>
        ) : (
          <Card pad className="ax-rise d2">
            <Empty icon={TrendingUp} title="No result yet">
              Fill in the inputs and click <b>Calculate price</b> to see the full breakdown.
            </Empty>
          </Card>
        )}
      </div>
    </>
  );
}

// ─── Category Markup Row ─────────────────────────────────────────────────────
function CategoryMarkupRow({ cat, onSave, saving, hidden }) {
  const confirm = useConfirm();
  const [enabled, setEnabled] = useState(!!cat.useCustomMarkup);
  const [pct, setPct] = useState(cat.markupPercent ?? 30);

  // A category markup moves the live price of every product in it, so ask first (the save itself is unchanged).
  const onSaveClick = async () => {
    const ok = await confirm({
      title: `Save markup for ${cat.name}?`,
      body: "This changes prices on the live store for every product in this category.",
      confirmLabel: "Save markup",
    });
    if (!ok) return;
    onSave(cat, pct, enabled);
  };

  return (
    <div className={cx(css.catRow, enabled && css.catOn)} hidden={hidden}>
      <label className={css.catName} htmlFor={`cat-${cat.id}`}>
        <input type="checkbox" id={`cat-${cat.id}`} checked={enabled} onChange={e => setEnabled(e.target.checked)} />
        <span style={{ minWidth: 0, overflowWrap: "anywhere" }}>{cat.name}</span>
        {cat.parentId && <Pill dot={false} className="s-done">sub-cat</Pill>}
      </label>
      {enabled ? (
        <span className="ax-row" style={{ gap: 6, flexWrap: "wrap", alignItems: "center", minWidth: 0 }}>
          <Affix unit="%">
            <Input
              type="number" step="0.1" className={css.pct} value={pct}
              onChange={e => setPct(e.target.value)}
              aria-label={`${cat.name}: % markup for all products in this category`}
            />
          </Affix>
          <span className="ax-ter ax-small" aria-hidden="true">for all products in this category</span>
        </span>
      ) : (
        <span className="ax-ter ax-small">Sitewide</span>
      )}
      <Button variant="ghost" size="sm" icon={Save} loading={saving} disabled={saving} onClick={onSaveClick} className={css.touch}>
        Save…
      </Button>
    </div>
  );
}

// ─── Markups Tab ─────────────────────────────────────────────────────────────
const CAT_PAGE = 25;

function MarkupsTab() {
  const confirm = useConfirm();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState("");
  const [globalMarkupType, setGlobalMarkupType] = useState("percentage");
  const [defaultMarkupPercent, setDefaultMarkupPercent] = useState(30);
  const [defaultSetupCharge, setDefaultSetupCharge] = useState(0);
  const [saleDiscountPercent, setSaleDiscountPercent] = useState("");
  const [quantityTiers, setQuantityTiers] = useState([
    { minQty: 1, maxQty: 25, markupPercent: 45 },
    { minQty: 26, maxQty: 100, markupPercent: 35 },
    { minQty: 101, maxQty: 500, markupPercent: 25 },
    { minQty: 501, maxQty: 99999, markupPercent: 20 }
  ]);
  const [categories, setCategories] = useState([]);
  const [catSaving, setCatSaving] = useState(null);
  // Category list search + paging (client only; rows stay mounted so unsaved edits survive).
  const [catQuery, setCatQuery] = useState("");
  const [catPage, setCatPage] = useState(0);
  // Load failure is kept apart from save errors: without the real settings the form would show
  // client defaults, and saving those would overwrite the live pricing doc (and end a running sale).
  const [loadFailed, setLoadFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const [pricingSnap, catSnap] = await Promise.all([
          getDoc(doc(db, "settings", "pricing")),
          getDocs(collection(db, "categories"))
        ]);
        if (pricingSnap.exists()) {
          const d = pricingSnap.data();
          if (d.globalMarkupType) setGlobalMarkupType(d.globalMarkupType);
          if (d.defaultMarkupPercent !== undefined) setDefaultMarkupPercent(d.defaultMarkupPercent);
          if (d.defaultSetupCharge !== undefined) setDefaultSetupCharge(d.defaultSetupCharge);
          if (d.saleDiscountPercent !== undefined && d.saleDiscountPercent !== null) setSaleDiscountPercent(d.saleDiscountPercent);
          if (d.quantityTiers?.length) setQuantityTiers(d.quantityTiers);
        }
        const catList = [];
        catSnap.forEach(d => catList.push({ id: d.id, ...d.data() }));
        setCategories(catList.sort((a, b) => (a.displayOrder || 0) - (b.displayOrder || 0)));
      } catch (err) {
        setError("Failed to load settings.");
        setLoadFailed(true);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [reloadKey]);

  const addTierRow = () => {
    const last = quantityTiers[quantityTiers.length - 1];
    const newMin = last ? last.maxQty + 1 : 1;
    setQuantityTiers(prev => [...prev, { minQty: newMin, maxQty: newMin + 50, markupPercent: 20 }]);
  };

  const removeTierRow = idx => setQuantityTiers(prev => prev.filter((_, i) => i !== idx));

  const handleTierChange = (idx, field, val) => {
    setQuantityTiers(prev => prev.map((t, i) => i === idx ? { ...t, [field]: parseFloat(val) || 0 } : t));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setSuccess(false);
    setError("");
    try {
      const parsedSale = parseFloat(saleDiscountPercent);
      await setDoc(doc(db, "settings", "pricing"), {
        globalMarkupType,
        defaultMarkupPercent: parseFloat(defaultMarkupPercent) || 0,
        defaultSetupCharge: parseFloat(defaultSetupCharge) || 0,
        saleDiscountPercent: (!isNaN(parsedSale) && parsedSale > 0 && parsedSale < 100) ? parsedSale : null,
        quantityTiers,
        updatedAt: new Date()
      }, { merge: true });
      setSuccess(true);
      setTimeout(() => setSuccess(false), 3000);
    } catch (err) {
      setError(err.message || "Failed to save settings.");
    } finally {
      setSaving(false);
    }
  };

  // Saving changes prices on the live store, so ask first (the save itself is unchanged).
  const onSubmit = async (e) => {
    e.preventDefault();
    const ok = await confirm({
      title: "Save sitewide rules?",
      body: "This changes print prices on the live store straight away: the sitewide markup, the fixed setup charge, the quantity tiers and the sitewide sale.",
      confirmLabel: "Save sitewide rules",
    });
    if (!ok) return;
    handleSave(e);
  };

  const handleSaveCategory = async (cat, markupPct, useCustom) => {
    setCatSaving(cat.id);
    try {
      await setDoc(doc(db, "categories", cat.id), {
        useCustomMarkup: useCustom,
        markupPercent: parseFloat(markupPct) || 0
      }, { merge: true });
      setCategories(prev => prev.map(c => c.id === cat.id ? { ...c, useCustomMarkup: useCustom, markupPercent: parseFloat(markupPct) || 0 } : c));
    } catch (err) {
      alert("Failed to save category markup: " + err.message);
    } finally {
      setCatSaving(null);
    }
  };

  if (loading) {
    return <LoadingBlock text="Loading markup settings..." cards={3} />;
  }

  if (loadFailed) {
    return (
      <div className="ax-col" style={{ gap: 16 }}>
        <PageHeader title="Markups and sale" subtitle="Set the sitewide markup, run a sale, and override the markup for any category." />
        <Card pad>
          <ErrorState title="Failed to load settings." onRetry={() => { setError(""); setLoadFailed(false); setReloadKey(k => k + 1); }}>
            The sitewide rules and category markups could not be loaded, so nothing can be saved from here. Try again in a moment.
          </ErrorState>
        </Card>
      </div>
    );
  }

  const q = catQuery.trim().toLowerCase();
  const matchIds = categories.filter(c => !q || String(c.name || "").toLowerCase().includes(q) || String(c.id).toLowerCase().includes(q)).map(c => c.id);
  const pageCount = Math.max(1, Math.ceil(matchIds.length / CAT_PAGE));
  const page = Math.min(catPage, pageCount - 1);
  const visibleIds = new Set(matchIds.slice(page * CAT_PAGE, page * CAT_PAGE + CAT_PAGE));
  const saleOn = parseFloat(saleDiscountPercent) > 0;

  return (
    <form id="markups-form" onSubmit={onSubmit} className="ax-col" style={{ gap: 16 }}>
      <PageHeader
        title="Markups and sale"
        subtitle="Set the sitewide markup, run a sale, and override the markup for any category."
        actions={
          <Button type="submit" form="markups-form" variant="primary" icon={Save} loading={saving} disabled={saving} className={css.touch}>
            {saving ? "Saving..." : "Save sitewide rules…"}
          </Button>
        }
      />

      {success && <Note tone="ok">Sitewise pricing rules saved!</Note>}
      {error && <Note tone="bad">{error}</Note>}

      <div className={css.split}>
        <div className={css.main}>
          <Card pad className="ax-sec ax-rise d1">
            <h2 className="ax-t3">How the sitewide markup works</h2>
            <span className="ax-ter ax-small">How the default sitewide markup is applied over API base costs.</span>
            <div className="ax-grid2" role="radiogroup" aria-label="Global formula type">
              {[
                { val: "percentage", label: "Flat markup %", desc: "Same % at every quantity" },
                { val: "tiers", label: "Quantity tiers", desc: "Higher quantity, lower markup" }
              ].map(opt => (
                <label key={opt.val} className={cx("ax-choice", globalMarkupType === opt.val && "on")}>
                  <input type="radio" name="markupType" checked={globalMarkupType === opt.val} onChange={() => setGlobalMarkupType(opt.val)} />
                  <span className="ax-col" style={{ gap: 2 }}>
                    <b>{opt.label}</b>
                    <span className="ax-ter ax-small">{opt.desc}</span>
                  </span>
                </label>
              ))}
            </div>
            <div className="ax-grid2">
              <Label label="Default sitewide markup">
                <Affix unit="%">
                  <Input type="number" step="0.1" value={defaultMarkupPercent} onChange={e => setDefaultMarkupPercent(e.target.value)} required />
                </Affix>
              </Label>
              <Label label="Fixed setup charge (CAD)">
                <Affix unit="$">
                  <Input type="number" step="0.01" value={defaultSetupCharge} onChange={e => setDefaultSetupCharge(e.target.value)} />
                </Affix>
              </Label>
            </div>
            <span className="ax-ter ax-small">e.g. 30% on a $10.00 cost gives a $13.00 selling price.</span>
          </Card>

          {globalMarkupType === "tiers" && (
            <Card className="ax-rise d2">
              <CardHead
                title="Quantity tiers"
                sub="Markup by quantity range."
                right={<Button variant="tinted" size="sm" icon={Plus} onClick={addTierRow} className={css.touch}>Add tier</Button>}
              />
              <Table head={["Min qty", "Max qty", "Markup %", { label: "", right: true }]}>
                {quantityTiers.map((tier, idx) => (
                  <tr key={idx}>
                    {[["minQty", "Min qty"], ["maxQty", "Max qty"], ["markupPercent", "Markup %"]].map(([field, lbl]) => (
                      <td key={field} data-label={lbl}>
                        <Input
                          type="number" className={css.tierInput} value={tier[field]}
                          step={field === "markupPercent" ? "0.1" : "1"}
                          onChange={e => handleTierChange(idx, field, e.target.value)}
                          aria-label={`Tier ${idx + 1} ${lbl}`}
                        />
                      </td>
                    ))}
                    <td className="r" data-label="">
                      {quantityTiers.length > 1 && (
                        <Button variant="danger" size="sm" icon={Trash2} onClick={() => removeTierRow(idx)} aria-label={`Remove tier ${idx + 1}`} className={css.touch} />
                      )}
                    </td>
                  </tr>
                ))}
              </Table>
            </Card>
          )}

          <Card pad className={cx("ax-sec ax-rise d2", saleDiscountPercent && css.saleOn)}>
            <div className="ax-spread">
              <h2 className="ax-t3">Sitewide sale</h2>
              {saleOn ? <Pill tone="cancel">Sale on · {parseFloat(saleDiscountPercent)}% off</Pill> : <Pill tone="done">No sale</Pill>}
            </div>
            <span className="ax-sub ax-small">
              A discount across the whole catalog, for Black Friday or seasonal sales. Individual product sale discounts override it. Leave blank for no sale. Apparel is never affected: apparel discounts come only from each product’s volume tiered pricing.
            </span>
            <div className="ax-row" style={{ alignItems: "flex-end" }}>
              <Label label="Sitewide sale discount" style={{ flex: "1 1 200px", maxWidth: 260 }}>
                <Affix unit="%">
                  <Input
                    type="number" step="0.5" min="0" max="99"
                    placeholder="e.g. 15 (blank for no sale)"
                    value={saleDiscountPercent}
                    onChange={e => setSaleDiscountPercent(e.target.value)}
                    invalid={!!saleDiscountPercent}
                  />
                </Affix>
              </Label>
              {saleDiscountPercent && (
                <Button variant="ghost" onClick={() => setSaleDiscountPercent("")} className={css.touch}>Clear sale</Button>
              )}
            </div>
            <span className="ax-ter ax-small">While on, shop cards, product pages and checkout show the original price struck through and a red sale badge.</span>
          </Card>

          <Card pad className="ax-sec ax-rise d3">
            <h2 className="ax-t3">How the rules stack</h2>
            <span className="ax-cap">Markup: first one set wins</span>
            <ol className={css.stack}>
              <li><b>1. Product override</b><span className="ax-ter ax-small">Custom markup set on the individual product</span></li>
              <li><b>2. Category override</b><span className="ax-ter ax-small">Category markup turned on in Category markup overrides</span></li>
              <li><b>3. Sitewide default</b><span className="ax-ter ax-small">Global fallback, set in How the sitewide markup works</span></li>
            </ol>
            <span className="ax-cap" style={{ color: "var(--red)" }}>Sale discount</span>
            <span className="ax-ter ax-small">Product sale % ➔ Category sale % ➔ Sitewide sale %. The first active discount wins and sets the struck-through price across the shop.</span>
          </Card>
        </div>

        <div className={css.side}>
          <Card className="ax-rise d2">
            <CardHead
              title="Category markup overrides"
              sub={`${categories.length} categories · each row saves on its own and overrides the sitewide default`}
            />
            {categories.length > 0 && (
              <div style={{ padding: "0 16px 10px" }}>
                <label className="ax-field">
                  <Search size={14} aria-hidden="true" />
                  <input type="search" placeholder="Search categories" value={catQuery} onChange={e => { setCatQuery(e.target.value); setCatPage(0); }} onKeyDown={e => { if (e.key === "Enter") e.preventDefault(); }} aria-label="Search categories" />
                </label>
              </div>
            )}
            <div>
              {categories.length === 0 ? (
                <Empty title="No categories found." />
              ) : (
                categories.map(cat => (
                  <CategoryMarkupRow key={cat.id} cat={cat} onSave={handleSaveCategory} saving={catSaving === cat.id} hidden={!visibleIds.has(cat.id)} />
                ))
              )}
              {categories.length > 0 && matchIds.length === 0 && <Empty title="No categories match your search." />}
            </div>
            {pageCount > 1 && (
              <div className="ax-spread" style={{ padding: "10px 16px 14px", borderTop: "1px solid var(--sep)" }}>
                <span className="ax-ter ax-small">Page {page + 1} of {pageCount}</span>
                <div className="ax-row">
                  <Button variant="ghost" size="sm" disabled={page === 0} onClick={() => setCatPage(page - 1)} className={css.touch}>Previous</Button>
                  <Button variant="ghost" size="sm" disabled={page >= pageCount - 1} onClick={() => setCatPage(page + 1)} className={css.touch}>Next</Button>
                </div>
              </div>
            )}
          </Card>
        </div>
      </div>
    </form>
  );
}

// ─── Price steps (presentation of the engine's own steps[]) ─────────────────
function PriceStepsSheet({ open, onClose, breakdown }) {
  const steps = breakdown?.steps || [];
  return (
    <Sheet
      open={open && !!breakdown}
      onClose={onClose}
      title="How this price was worked out"
      subtitle="Each step of the formula for this test. Admins only."
      icon={ListOrdered}
      footer={<>
        <span className="ax-col" style={{ gap: 0, flex: 1, minWidth: 0 }}>
          <span className="ax-ter ax-small">Total calculated price</span>
          <b className="ax-num" style={{ fontSize: 16 }}>${breakdown?.finalPrice?.toFixed(2)} CAD</b>
        </span>
        <Button variant="primary" onClick={onClose}>Done</Button>
      </>}
    >
      <ol className={css.steps}>
        {steps.map((item, index) => (
          <li key={index}>
            <span className={css.stepN}>{item.number ?? index + 1}</span>
            <div style={{ minWidth: 0 }}>
              <span className={css.stepF}>{item.formula}</span>
              <p className={css.stepE}>{item.explanation}</p>
            </div>
          </li>
        ))}
      </ol>
    </Sheet>
  );
}

// ─── Custom Print Costing Tab ───────────────────────────────────────────────
function CustomPrintCostingTab() {
  const confirm = useConfirm();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState("");
  // GAPS C6: if the saved formula can't be read, show an error instead of the client defaults.
  const [loadError, setLoadError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  const [colorClickCharge, setColorClickCharge] = useState("0.08");
  const [grayscaleClickCharge, setGrayscaleClickCharge] = useState("0.02");
  const [markupMultiplier, setMarkupMultiplier] = useState("2.0");

  // Interactive Live Calculation Test Inputs
  const [testQty, setTestQty] = useState(500);
  const [testImposition, setTestImposition] = useState(2);
  const [testCostPerM, setTestCostPerM] = useState(67.50);
  const [testSides, setTestSides] = useState(2);
  const [testMode, setTestMode] = useState("color");
  const [testBasePrice, setTestBasePrice] = useState(70);
  const [testFormulaType, setTestFormulaType] = useState("sides"); // "sides" | "pages"
  const [testSeparateCover, setTestSeparateCover] = useState(false);
  const [showBreakdownModal, setShowBreakdownModal] = useState(false);

  useEffect(() => {
    adminFetch("/api/admin/custom-print-settings")
      .then(async r => {
        const data = await r.json();
        if (!r.ok || data?.error) throw new Error(data?.error || "Could not load the saved formula.");
        return data;
      })
      .then(data => {
        if (data.colorClickCharge !== undefined) setColorClickCharge(String(data.colorClickCharge));
        if (data.grayscaleClickCharge !== undefined) setGrayscaleClickCharge(String(data.grayscaleClickCharge));
        if (data.markupMultiplier !== undefined) setMarkupMultiplier(String(data.markupMultiplier));
      })
      .catch(err => {
        console.error(err);
        setLoadError(err?.message || "Could not load the saved formula.");
      })
      .finally(() => setLoading(false));
  }, [reloadKey]);

  const handleSave = async (e) => {
    e?.preventDefault();
    setSaving(true);
    setSuccess(false);
    setError("");

    try {
      const res = await adminFetch("/api/admin/custom-print-settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          colorClickCharge: parseFloat(colorClickCharge) || 0.08,
          grayscaleClickCharge: parseFloat(grayscaleClickCharge) || 0.02,
          markupMultiplier: parseFloat(markupMultiplier) || 2.0
        })
      });

      const data = await res.json();
      if (res.ok) {
        setSuccess(true);
      } else {
        setError(data.error || "Failed to save settings.");
      }
    } catch (err) {
      setError(err.message || "Failed to save settings.");
    } finally {
      setSaving(false);
    }
  };

  // Saving changes every custom print price at once, so ask first (the save itself is unchanged).
  const onSubmit = async (e) => {
    e.preventDefault();
    const ok = await confirm({
      title: "Save the in-house formula?",
      body: "This changes every custom print price on the live store at once.",
      confirmLabel: "Save formula",
    });
    if (!ok) return;
    handleSave(e);
  };

  const activeClickCharge = testMode === "color" ? (parseFloat(colorClickCharge) || 0.05) : (parseFloat(grayscaleClickCharge) || 0.02);
  const activeMultiplier = Math.max(1, parseFloat(markupMultiplier) || 3.0);

  const simResult = calculateCustomPrintPrice({
    quantity: testQty,
    size: { name: '100lb Gloss Text', imposition: testImposition, costPerM: testCostPerM },
    sidesPages: testSides,
    sidesPagesType: testFormulaType,
    hasSeparateCover: testSeparateCover,
    printMode: testMode,
    basePrice: testBasePrice,
    settings: {
      colorClickCharge: activeClickCharge,
      grayscaleClickCharge: parseFloat(grayscaleClickCharge) || 0.02,
      markupMultiplier: activeMultiplier
    }
  });

  const header = (
    <PageHeader
      title="In-house print formula"
      subtitle="Click charges and the markup multiplier used for every custom in-house print product."
      actions={!loading && !loadError ? (
        <Button type="submit" form="custom-print-form" variant="primary" icon={Save} loading={saving} disabled={saving} className={css.touch}>
          {saving ? "Saving..." : "Save formula…"}
        </Button>
      ) : null}
    />
  );

  if (loading) {
    return <><span className="ax-sr" role="status">Loading Custom Print Costing Settings...</span>{header}<div className={css.split}><div className={css.main}><SkeletonCard rows={6} /></div><div className={css.side}><SkeletonCard rows={8} /></div></div></>;
  }

  if (loadError) {
    return (
      <>
        {header}
        <Card pad>
          <ErrorState title="Could not load the in-house formula" onRetry={() => { setLoading(true); setLoadError(""); setReloadKey(k => k + 1); }}>
            {loadError} The saved click charges and multiplier are needed to show real prices, so the form and the simulator stay hidden until they load.
          </ErrorState>
        </Card>
      </>
    );
  }

  return (
    <div className="ax-col" style={{ gap: 16 }}>
      {header}

      {success && <Note tone="ok">Custom Print pricing engine settings saved successfully!</Note>}
      {error && <Note tone="bad">{error}</Note>}

      <div className={css.split}>
        <div className={css.main}>
          <form id="custom-print-form" onSubmit={onSubmit}>
            <Card pad className="ax-sec ax-rise d1">
              <h2 className="ax-t3">Formula settings</h2>
              <span className="ax-ter ax-small" style={{ marginTop: -6 }}>These click charges and the markup multiplier apply automatically to every custom print product.</span>
              <Label label="Colour click charge *" help="Cost a click for full-colour digital press passes (e.g. $0.08 a click).">
                <Affix unit="$ a click">
                  <Input type="number" step="0.001" value={colorClickCharge} onChange={e => setColorClickCharge(e.target.value)} required />
                </Affix>
              </Label>
              <Label label="Greyscale click charge *" help="Cost a click for black and white / greyscale passes (e.g. $0.02 a click).">
                <Affix unit="$ a click">
                  <Input type="number" step="0.001" value={grayscaleClickCharge} onChange={e => setGrayscaleClickCharge(e.target.value)} required />
                </Affix>
              </Label>
              <Label label="Markup multiplier *" help="Multiplied against the total job cost: Price = base price + (cost × multiplier). e.g. 2.0 = 2× cost.">
                <Affix unit="×">
                  <Input type="number" step="0.05" value={markupMultiplier} onChange={e => setMarkupMultiplier(e.target.value)} required />
                </Affix>
              </Label>
            </Card>
          </form>
          <Note tone="info">
            This formula used to be in two places (Print pricing and Admin settings). It now lives only here, and Settings links to it.
          </Note>
        </div>

        <div className={css.side}>
          <Card pad className="ax-sec ax-rise d2">
            <div className="ax-spread">
              <h2 className="ax-t3">Live simulator</h2>
              <Pill tone="ready">Uses the settings here, saved or not</Pill>
            </div>
            <span className="ax-ter ax-small">Formula: Price = Base + [(Paper cost + Click cost) × Multiplier]. Same engine as checkout; nothing here is saved.</span>

            <div className="ax-grid2">
              <Label label="Formula type">
                <Select value={testFormulaType} onChange={e => setTestFormulaType(e.target.value)}>
                  <option value="sides">Flat product (sides)</option>
                  <option value="pages">Booklet / multipage (pages)</option>
                </Select>
              </Label>
              <Label label="Test quantity">
                <Input type="number" value={testQty} onChange={e => setTestQty(e.target.value)} />
              </Label>
              <Label label="Imposition">
                <Input type="number" value={testImposition} onChange={e => setTestImposition(e.target.value)} />
              </Label>
              <Label label="Paper cost per 1,000 sheets">
                <Affix unit="$"><Input type="number" step="0.01" value={testCostPerM} onChange={e => setTestCostPerM(e.target.value)} /></Affix>
              </Label>
              <Label label={testFormulaType === "pages" ? "Total pages" : "Sides (1 or 2)"}>
                <Input type="number" value={testSides} onChange={e => setTestSides(e.target.value)} />
              </Label>
              {testFormulaType === "pages" && (
                <Label label="Cover style">
                  <Select value={testSeparateCover ? "separate" : "self"} onChange={e => setTestSeparateCover(e.target.value === "separate")}>
                    <option value="self">Self-Cover</option>
                    <option value="separate">Separate Cover</option>
                  </Select>
                </Label>
              )}
              <Label label="Print mode">
                <Select value={testMode} onChange={e => setTestMode(e.target.value)}>
                  <option value="color">Colour (${parseFloat(colorClickCharge || 0.05).toFixed(3)})</option>
                  <option value="bw">B&W (${parseFloat(grayscaleClickCharge || 0.02).toFixed(3)})</option>
                </Select>
              </Label>
              <Label label="Setup fee or base price">
                <Affix unit="$"><Input type="number" step="0.01" value={testBasePrice} onChange={e => setTestBasePrice(e.target.value)} /></Affix>
              </Label>
            </div>

            <div className={css.box} aria-live="polite">
              {simResult.isPages ? (
                <>
                  <Line label="Sheets per booklet">{simResult.sheetsPerBooklet} sh ({simResult.insideSheetsTotal} total)</Line>
                  <Line label="Inside clicks cost">${simResult.clickCost.toFixed(2)}</Line>
                  <Line label="Paper cost">${simResult.paperCost.toFixed(2)}</Line>
                </>
              ) : (
                <>
                  <Line label={`Sheets needed · ${simResult.quantity} ÷ ${simResult.imposition}`}>{simResult.sheetsNeeded} sheets</Line>
                  <Line label={`Clicks · ${simResult.sheetsNeeded} × ${simResult.sides}`}>{simResult.clicks} clicks · ${simResult.clickCost.toFixed(2)}</Line>
                  <Line label="Paper cost">${simResult.paperCost.toFixed(2)}</Line>
                </>
              )}
              <Line label={<b style={{ color: "var(--l1)" }}>Total job cost</b>} className={css.lineTop}>
                <span className="ax-acc">${simResult.totalCost.toFixed(2)}</span>
              </Line>
            </div>

            <div className={css.total}>
              <span>
                Customer price
                <small>${simResult.unitPrice.toFixed(2)} a unit · markup {simResult.markupMultiplier}×</small>
              </span>
              <b>${simResult.finalPrice.toFixed(2)} CAD</b>
            </div>

            <Button variant="tinted" icon={ListOrdered} onClick={() => setShowBreakdownModal(true)} className={css.touch}>Show each step</Button>
          </Card>
        </div>
      </div>

      <PriceStepsSheet
        open={showBreakdownModal}
        onClose={() => setShowBreakdownModal(false)}
        breakdown={simResult}
      />
    </div>
  );
}

// ─── Main Page ─────────────────────────────────────────────────────────────────
// The shell renders the section's pill tabs (lib/admin-nav.js); this page only reads ?tab=.
function AdminPricingContent() {
  const searchParams = useSearchParams();
  const activeTab = searchParams.get("tab") || "calculator";

  const [sitewiseSettings, setSitewiseSettings] = useState(null);

  useEffect(() => {
    const load = async () => {
      try {
        const snap = await getDoc(doc(db, "settings", "pricing"));
        if (snap.exists()) setSitewiseSettings(snap.data());
      } catch (e) {
        console.error("Failed to load sitewise settings", e);
      }
    };
    load();
  }, []);

  return (
    <div className="ax-col" style={{ gap: 16 }}>
      {activeTab === "calculator" && <CalculatorTab sitewiseSettings={sitewiseSettings} />}
      {activeTab === "custom-print" && <CustomPrintCostingTab />}
      {activeTab === "markups" && <MarkupsTab />}
    </div>
  );
}

export default function AdminPricingPage() {
  return (
    <Suspense fallback={<LoadingBlock text="Loading pricing tools..." />}>
      <AdminPricingContent />
    </Suspense>
  );
}
