"use client";

// Pieces of the S&S Catalog admin page: category picker, volume-tier editor, print-area
// preview, the print-area templates tab and the per-product "More settings" panel.
import { useState } from "react";
import { Check, Loader2, Plus, RotateCcw, SlidersHorizontal, Trash2 } from "lucide-react";
import AdminGarmentCalibration from "@/components/AdminGarmentCalibration";
import TaxonomySelect from "@/components/admin/TaxonomySelect";
import AdminProductTabs from "@/components/admin/AdminProductTabs";
import MerchantListingTab from "@/components/admin/MerchantListingTab";
import { BUILT_IN_PRINT_TEMPLATES, PRINT_TEMPLATE_GROUPS, getPrintTemplate } from "@/lib/apparel-print-templates";

const card = { background: "#fff", border: "1px solid #E2E8F0", borderRadius: 12 };
const label = { fontSize: "0.72rem", fontWeight: 700, color: "#64748B", textTransform: "uppercase", letterSpacing: "0.02em" };
const money = (n) => (n === null || n === undefined || Number.isNaN(Number(n)) ? "—" : `$${Number(n).toFixed(2)}`);

/** Where an S&S product sits. value: "auto" | "top" | "top/sub" | "top/sub/leaf" */
export function CategorySelect({ value, onChange, autoLabel = "Auto (from S&S category)", disabled, style }) {
  return (
    <TaxonomySelect
      value={value || "auto"}
      onChange={onChange}
      leading={[{ value: "auto", label: autoLabel }]}
      disabled={disabled}
      style={style}
    />
  );
}

/**
 * Print price per square inch: cost × markup for front and back, plus the higher markups for
 * small orders. Shows what a 10" × 10" logo costs per garment so the numbers are easy to check.
 */
export function PrintPricingEditor({ value, onChange }) {
  const v = value || {};
  const set = (k, x) => onChange({ ...v, [k]: x });
  const n = (k) => parseFloat(v[k]) || 0;
  const area = n("includedSqIn") || 100;
  const ex = (markup) => money(area * n("costPerSqIn") * markup);
  const side = Math.round(Math.sqrt(area) * 10) / 10;
  const field = (k, text, props = {}) => (
    <label style={{ display: "flex", flexDirection: "column", gap: 3 }}>
      <span style={label}>{text}</span>
      <input className="input" type="number" value={v[k] ?? ""} onChange={(e) => set(k, e.target.value)} style={{ width: 130 }} {...props} />
    </label>
  );
  const small = Math.round(n("smallOrderMaxQty"));
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
      <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap" }}>
        {field("costPerSqIn", "Your print cost / sq in ($)", { min: 0, step: 0.001 })}
        {field("frontMarkup", "Front markup (×)", { min: 1, step: 0.1 })}
        {field("backMarkup", "Back markup (×)", { min: 1, step: 0.1 })}
      </div>
      <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap" }}>
        {field("smallOrderMaxQty", "Small order: up to (pcs)", { min: 0, step: 1, title: "0 turns small-order pricing off" })}
        {field("smallOrderFrontMarkup", "Small order front (×)", { min: 1, step: 0.1 })}
        {field("smallOrderBackMarkup", "Small order back (×)", { min: 1, step: 0.1 })}
      </div>
      <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap" }}>
        {field("includedSqIn", "Standard print area (sq in)", { min: 1, step: 1, title: "100 = 10″ × 10″. No surcharge up to this area per side." })}
        {field("oversizeRatePerSqIn", "Oversize surcharge ($ / extra sq in)", { min: 0, step: 0.01, title: "Per garment, not discounted by volume tiers" })}
      </div>
      <div style={{ fontSize: "0.82rem", color: "#334155", background: "#F8FAFC", border: "1px solid #E2E8F0", borderRadius: 8, padding: "0.55rem 0.75rem", lineHeight: 1.55 }}>
        Each printed side is a flat charge for any artwork up to {side}″ × {side}″ ({area} sq in). The front print is included in every
        price customers see; a back (or other side) adds:
        {" "}<strong>front {ex(n("frontMarkup"))}</strong>, <strong>back {ex(n("backMarkup"))}</strong>
        {small > 0 ? <> · orders of 1–{small} pcs: <strong>front {ex(n("smallOrderFrontMarkup"))}</strong>, <strong>back {ex(n("smallOrderBackMarkup"))}</strong></> : " · small-order pricing is off"}
        . Artwork larger than that adds {money(n("oversizeRatePerSqIn"))} per extra sq in per garment (e.g. 12″ × 12″ = +{money(Math.max(0, 144 - area) * n("oversizeRatePerSqIn"))}), never discounted.
        Garments stay at 2× S&amp;S cost. Embroidered products use their setup fee instead.
      </div>
    </div>
  );
}

/** Editable list of {minQty, discountPercent}. */
export function TiersEditor({ tiers, onChange, examplePrice = 10 }) {
  const list = Array.isArray(tiers) ? tiers : [];
  const set = (i, k, v) => onChange(list.map((t, j) => (j === i ? { ...t, [k]: v } : t)));
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "0.45rem" }}>
      <div style={{ display: "grid", gridTemplateColumns: "110px 110px 1fr 36px", gap: "0.5rem", alignItems: "center" }}>
        <span style={label}>From qty</span><span style={label}>% off</span><span style={label}>Example: {money(examplePrice)} garment</span><span />
        {list.map((t, i) => (
          <div key={i} style={{ display: "contents" }}>
            <input className="input" type="number" min="2" value={t.minQty} onChange={(e) => set(i, "minQty", e.target.value)} aria-label={`Tier ${i + 1} minimum quantity`} />
            <input className="input" type="number" min="0" max="60" step="0.5" value={t.discountPercent} onChange={(e) => set(i, "discountPercent", e.target.value)} aria-label={`Tier ${i + 1} discount percent`} />
            <span style={{ fontSize: "0.82rem", color: "#334155" }}>
              {t.minQty || "?"}+ pcs → {money(examplePrice * (1 - (parseFloat(t.discountPercent) || 0) / 100))} each
            </span>
            <button type="button" className="btn btn-secondary" onClick={() => onChange(list.filter((_, j) => j !== i))} aria-label={`Remove tier ${i + 1}`} style={{ padding: "0.35rem" }}>
              <Trash2 size={14} />
            </button>
          </div>
        ))}
      </div>
      <div>
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => onChange([...list, { minQty: (Number(list[list.length - 1]?.minQty) || 12) * 2, discountPercent: (Number(list[list.length - 1]?.discountPercent) || 0) + 3 }])}
          style={{ padding: "0.4rem 0.7rem", fontSize: "0.8rem", display: "inline-flex", gap: "0.3rem", alignItems: "center" }}
        >
          <Plus size={14} /> Add tier
        </button>
      </div>
    </div>
  );
}

/** Photo with the collar point and printable box drawn on it. */
export function PrintAreaPreview({ image, calibration, size = 150, title }) {
  const pa = calibration?.hasPrintArea ? calibration.printArea : null;
  const a = calibration?.anchor;
  return (
    <figure style={{ margin: 0, display: "flex", flexDirection: "column", gap: 4, width: size }}>
      <div style={{ position: "relative", width: size, aspectRatio: "4 / 5", background: "#F8FAFC", borderRadius: 8, overflow: "hidden", border: "1px solid #E2E8F0" }}>
        {image ? <img src={image} alt="" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "fill" }} /> : null}
        {pa && (
          <div style={{ position: "absolute", left: `${pa.x}%`, top: `${pa.y}%`, width: `${pa.width}%`, height: `${pa.height}%`, border: "2px dashed #2563EB", background: "rgba(37,99,235,0.12)", borderRadius: 3 }} />
        )}
        {a && <div style={{ position: "absolute", left: `calc(${a.x}% - 4px)`, top: `calc(${a.y}% - 4px)`, width: 8, height: 8, borderRadius: 99, background: "#F59E0B", border: "1px solid #fff" }} />}
      </div>
      {title && (
        <figcaption style={{ fontSize: "0.72rem", color: "#475569" }}>
          {title}{pa ? ` · ${pa.widthIn}″ × ${pa.heightIn}″` : ""}
        </figcaption>
      )}
    </figure>
  );
}

/** Print areas tab: one template per garment type, applied to every S&S product of that type. */
export function PrintTemplatesTab({ settings, products, onSave }) {
  const [templates, setTemplates] = useState(() => settings?.printTemplates || {});
  const [editing, setEditing] = useState(null); // { key, side, image, chestIn }
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");

  const sampleFor = (group) => {
    const p = (products || []).find((x) => x.printTemplateKey === group.key && x.flatImage);
    if (p) return { front: p.flatImage, back: p.backImage || p.flatImage, chestIn: p.chestIn || null, name: `${p.brandName} ${p.styleName}` };
    return group.sample;
  };

  const save = async (next) => {
    setSaving(true);
    setMsg("");
    try {
      await onSave(next);
      setTemplates(next);
      setMsg("Print areas saved. Every S&S product of that type uses them now.");
    } catch (e) {
      setMsg(e.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <section style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
      <div style={{ ...card, padding: "1rem", fontSize: "0.88rem", color: "#334155", lineHeight: 1.55 }}>
        <strong>No per-product setup needed.</strong> S&amp;S photographs every garment of a type the same way, so each type below has one
        calibration (garment scale, collar point and printable box) that every S&amp;S product of that type uses. Each product is then
        scaled by its own S&amp;S size chart, so a bigger garment automatically gets the right logo scale. Adjust a type once if it
        looks off; you can still override a single product under Added products → More settings.
      </div>
      {msg && <div role="status" style={{ ...card, padding: "0.7rem 0.9rem", fontSize: "0.85rem" }}>{msg}</div>}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(340px, 1fr))", gap: "0.85rem" }}>
        {PRINT_TEMPLATE_GROUPS.map((group) => {
          const t = getPrintTemplate(group.key, templates);
          const sample = sampleFor(group);
          const used = (products || []).filter((p) => p.printTemplateKey === group.key).length;
          return (
            <article key={group.key} style={{ ...card, padding: "0.85rem", display: "flex", flexDirection: "column", gap: "0.6rem" }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: "0.5rem" }}>
                <div>
                  <div style={{ fontWeight: 800 }}>{group.label}</div>
                  <div style={{ fontSize: "0.75rem", color: "#64748B" }}>
                    {t.isCustom ? "Adjusted by you" : "Built-in default"} · {used} product{used === 1 ? "" : "s"}
                    {sample?.name ? ` · sample: ${sample.name}` : ""}
                  </div>
                </div>
                {t.isCustom && (
                  <button type="button" className="btn btn-secondary" disabled={saving} onClick={() => { const next = { ...templates }; delete next[group.key]; save(next); }} style={{ padding: "0.3rem 0.55rem", fontSize: "0.75rem", display: "inline-flex", gap: 4, alignItems: "center", height: "fit-content" }}>
                    <RotateCcw size={12} /> Default
                  </button>
                )}
              </div>
              <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap" }}>
                {["front", "back"].map((side) => (
                  <div key={side} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                    <PrintAreaPreview image={sample?.[side]} calibration={t[side]} title={side === "front" ? "Front" : "Back"} />
                    <button
                      type="button"
                      className="btn btn-secondary"
                      disabled={!sample?.[side] || saving}
                      title={sample?.[side] ? "" : "Add a product of this type first to get a sample photo"}
                      onClick={() => setEditing({ key: group.key, side, image: sample[side], chestIn: sample.chestIn, calibration: t[side] })}
                      style={{ padding: "0.35rem 0.6rem", fontSize: "0.78rem", display: "inline-flex", gap: 4, alignItems: "center", justifyContent: "center" }}
                    >
                      <SlidersHorizontal size={13} /> Adjust
                    </button>
                  </div>
                ))}
              </div>
            </article>
          );
        })}
      </div>
      {editing && (
        <AdminGarmentCalibration
          isOpen
          imageUrl={editing.image}
          sideName={`${PRINT_TEMPLATE_GROUPS.find((g) => g.key === editing.key)?.label} — ${editing.side} (applies to all)`}
          initialCalibration={editing.calibration}
          onClose={() => setEditing(null)}
          onSaveCalibration={(cal) => {
            const current = templates[editing.key] || {};
            const builtIn = BUILT_IN_PRINT_TEMPLATES[editing.key];
            const next = {
              ...templates,
              [editing.key]: {
                front: current.front || null,
                back: current.back || null,
                ...current,
                [editing.side]: cal,
                sampleChestIn: editing.chestIn || current.sampleChestIn || builtIn?.sampleChestIn || null,
              },
            };
            save(next);
          }}
        />
      )}
    </section>
  );
}

/** Per-product settings: pricing tiers, SEO text and print-area override. */
export function SsProductMore({ product, globalTiers, onPatch, busy }) {
  const [tierMode, setTierMode] = useState(product.tierMode || "global");
  const [customTiers, setCustomTiers] = useState(() => (product.customTiers?.length ? product.customTiers : globalTiers || []));
  const [seo, setSeo] = useState(() => ({ ...product.seo }));
  const [editingSide, setEditingSide] = useState(null);
  const [panelTab, setPanelTab] = useState("details");
  const gen = product.seoGenerated || {};
  const example = product.startingPrice || 10;

  const seoField = (key, title, rows, max) => (
    <label key={key} style={{ display: "flex", flexDirection: "column", gap: 3 }}>
      <span style={{ ...label, display: "flex", justifyContent: "space-between" }}>
        <span>{title}</span>
        <span style={{ fontWeight: 600, textTransform: "none" }}>{(seo[key] || gen[key] || "").length}/{max}</span>
      </span>
      {rows > 1 ? (
        <textarea className="input" rows={rows} value={seo[key] || ""} placeholder={gen[key]} onChange={(e) => setSeo((s) => ({ ...s, [key]: e.target.value }))} style={{ resize: "vertical", fontFamily: "inherit" }} />
      ) : (
        <input className="input" value={seo[key] || ""} placeholder={gen[key]} onChange={(e) => setSeo((s) => ({ ...s, [key]: e.target.value }))} />
      )}
    </label>
  );

  return (
    <div style={{ borderTop: "1px solid #F1F5F9", paddingTop: "0.75rem" }}>
      <AdminProductTabs value={panelTab} onChange={setPanelTab} />
      {panelTab === "merchant" && <MerchantListingTab source="ss" productId={product.id} />}
    <div style={{ display: panelTab === "details" ? "grid" : "none", gap: "1rem" }}>
      <section style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
        <h3 style={{ fontSize: "0.9rem", fontWeight: 800, margin: 0 }}>Volume pricing</h3>
        <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap", fontSize: "0.85rem" }}>
          {[["global", "Use global S&S tiers"], ["custom", "Custom tiers for this product"], ["none", "No volume discount"]].map(([v, l]) => (
            <label key={v} style={{ display: "flex", gap: 6, alignItems: "center" }}>
              <input type="radio" name={`tier-${product.id}`} checked={tierMode === v} onChange={() => setTierMode(v)} /> {l}
            </label>
          ))}
        </div>
        {tierMode === "custom" && <TiersEditor tiers={customTiers} onChange={setCustomTiers} examplePrice={example} />}
        {tierMode === "global" && (
          <p style={{ fontSize: "0.8rem", color: "#64748B", margin: 0 }}>
            {(globalTiers || []).length ? (globalTiers || []).map((t) => `${t.minQty}+ ${t.discountPercent}% off`).join(" · ") : "No global tiers set."}
          </p>
        )}
        <div>
          <button type="button" className="btn btn-primary" disabled={busy} onClick={() => onPatch({ tierMode, customTiers: tierMode === "custom" ? customTiers : product.customTiers })} style={{ padding: "0.4rem 0.8rem", fontSize: "0.8rem", display: "inline-flex", gap: 4, alignItems: "center" }}>
            {busy ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />} Save pricing
          </button>
        </div>
      </section>

      <section style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
        <h3 style={{ fontSize: "0.9rem", fontWeight: 800, margin: 0 }}>Print areas</h3>
        <p style={{ fontSize: "0.8rem", color: "#64748B", margin: 0 }}>
          {product.printOverrides ? "This product has its own print areas." : "Uses the print-area template for its garment type (scaled to its size chart)."}
        </p>
        <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap", alignItems: "flex-end" }}>
          {["front", "back"].map((side) => (
            <div key={side} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <PrintAreaPreview image={side === "front" ? product.flatImage : product.backImage} calibration={product.printCalibration?.[side]} size={120} title={side === "front" ? "Front" : "Back"} />
              <button type="button" className="btn btn-secondary" disabled={busy || !(side === "front" ? product.flatImage : product.backImage)} onClick={() => setEditingSide(side)} style={{ padding: "0.3rem 0.55rem", fontSize: "0.75rem" }}>
                Adjust for this product
              </button>
            </div>
          ))}
          {product.printOverrides && (
            <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => onPatch({ printOverrides: null })} style={{ padding: "0.35rem 0.6rem", fontSize: "0.78rem", display: "inline-flex", gap: 4, alignItems: "center" }}>
              <RotateCcw size={13} /> Use template again
            </button>
          )}
        </div>
      </section>

      <section style={{ display: "flex", flexDirection: "column", gap: "0.6rem" }}>
        <h3 style={{ fontSize: "0.9rem", fontWeight: 800, margin: 0 }}>Search text</h3>
        <p style={{ fontSize: "0.8rem", color: "#64748B", margin: 0 }}>
          Generated from the S&amp;S data (shown greyed out). Type in a box only to replace that text; leave it empty to keep the generated version.
          Google Shopping titles and details are in the Google Merchant tab.
        </p>
        {seoField("seoTitle", "Page title (Google)", 1, 65)}
        {seoField("metaDescription", "Meta description", 2, 160)}
        {seoField("shortDescription", "Short description", 2, 240)}
        {seoField("longDescription", "Long description", 8, 5000)}
        <div>
          <button type="button" className="btn btn-primary" disabled={busy} onClick={() => onPatch({ seo })} style={{ padding: "0.4rem 0.8rem", fontSize: "0.8rem", display: "inline-flex", gap: 4, alignItems: "center" }}>
            {busy ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />} Save text
          </button>
        </div>
      </section>

      {editingSide && (
        <AdminGarmentCalibration
          isOpen
          imageUrl={editingSide === "front" ? product.flatImage : product.backImage}
          sideName={`${product.brandName} ${product.styleName} — ${editingSide} (this product only)`}
          initialCalibration={product.printCalibration?.[editingSide]}
          onClose={() => setEditingSide(null)}
          onSaveCalibration={(cal) => {
            const current = product.printOverrides || {};
            onPatch({
              printOverrides: {
                front: editingSide === "front" ? cal : current.front || product.printCalibration?.front,
                back: editingSide === "back" ? cal : current.back || product.printCalibration?.back,
              },
            });
          }}
        />
      )}
    </div>
    </div>
  );
}
