"use client";

// Pieces of the S&S Catalog admin page: category picker, volume-tier editor, print-area
// preview, the print-area templates view and the per-product Pricing / Print areas / SEO /
// Google Merchant panels. Presentation uses the admin kit (components/admin/ui); every save
// still goes through the callbacks the page passes in (same API calls as before).
import { useState } from "react";
import { Check, Plus, RotateCcw, SlidersHorizontal, X } from "lucide-react";
import AdminGarmentCalibration from "@/components/AdminGarmentCalibration";
import TaxonomySelect from "@/components/admin/TaxonomySelect";
import MerchantListingTab from "@/components/admin/MerchantListingTab";
import { Button, Card, Input, Label, Note, Pill, Textarea, useConfirm } from "@/components/admin/ui";
import { BUILT_IN_PRINT_TEMPLATES, PRINT_TEMPLATE_GROUPS, getPrintTemplate } from "@/lib/apparel-print-templates";

const money = (n) => (n === null || n === undefined || Number.isNaN(Number(n)) ? "—" : `$${Number(n).toFixed(2)}`);

/** Where an S&S product sits. value: "auto" | "top" | "top/sub" | "top/sub/leaf" */
export function CategorySelect({ value, onChange, autoLabel = "Auto (from S&S category)", disabled, style }) {
  return (
    <TaxonomySelect
      value={value || "auto"}
      onChange={onChange}
      leading={[{ value: "auto", label: autoLabel }]}
      disabled={disabled}
      className="ax-select"
      style={{ minWidth: 0, ...style }}
    />
  );
}

/** A number box with a small unit after it ($, ×, pcs, sq in). */
function UnitInput({ unit, ...props }) {
  return (
    <span className="ax-row" style={{ gap: 6, flexWrap: "nowrap" }}>
      <Input type="number" {...props} />
      {unit ? <span className="ax-ter ax-small" style={{ whiteSpace: "nowrap" }}>{unit}</span> : null}
    </span>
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
  const field = (k, text, unit, props = {}) => (
    <Label label={text}>
      <UnitInput unit={unit} value={v[k] ?? ""} onChange={(e) => set(k, e.target.value)} {...props} />
    </Label>
  );
  const small = Math.round(n("smallOrderMaxQty"));
  return (
    <div className="ax-col" style={{ gap: 12 }}>
      <div className="ax-grid3">
        {field("costPerSqIn", "Your print cost a sq in", "$", { min: 0, step: 0.001 })}
        {field("frontMarkup", "Front markup", "×", { min: 1, step: 0.1 })}
        {field("backMarkup", "Back markup", "×", { min: 1, step: 0.1 })}
      </div>
      <div className="ax-grid3">
        {field("smallOrderMaxQty", "Small order, up to", "pcs", { min: 0, step: 1, title: "0 turns small-order pricing off" })}
        {field("smallOrderFrontMarkup", "Small order front", "×", { min: 1, step: 0.1 })}
        {field("smallOrderBackMarkup", "Small order back", "×", { min: 1, step: 0.1 })}
      </div>
      <div className="ax-grid2">
        {field("includedSqIn", "Standard print area", "sq in", { min: 1, step: 1, title: "100 = 10″ × 10″. No surcharge up to this area per side." })}
        {field("oversizeRatePerSqIn", "Oversize surcharge", "$ an extra sq in", { min: 0, step: 0.01, title: "Per garment, not discounted by volume tiers" })}
      </div>
      <div className="ax-small" style={{ background: "var(--surf2)", borderRadius: 10, padding: "10px 12px", color: "var(--l2)", lineHeight: "19px" }}>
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
  const exampleHead = `Example · ${money(examplePrice)} garment`;
  return (
    <div className="ax-col" style={{ gap: 10 }}>
      <div className="ax-tblwrap">
        <table className="ax-tbl">
          <thead><tr><th>From quantity</th><th>% off</th><th>{exampleHead}</th><th aria-label="Remove" /></tr></thead>
          <tbody>
            {list.map((t, i) => (
              <tr key={i}>
                <td data-label="From quantity"><Input type="number" min="2" value={t.minQty} onChange={(e) => set(i, "minQty", e.target.value)} aria-label={`Tier ${i + 1} minimum quantity`} style={{ maxWidth: 120 }} /></td>
                <td data-label="% off"><Input type="number" min="0" max="60" step="0.5" value={t.discountPercent} onChange={(e) => set(i, "discountPercent", e.target.value)} aria-label={`Tier ${i + 1} discount percent`} style={{ maxWidth: 120 }} /></td>
                <td data-label={exampleHead}>
                  <span className="ax-sub ax-num">
                    {t.minQty || "?"}+ pcs → {money(examplePrice * (1 - (parseFloat(t.discountPercent) || 0) / 100))} each
                  </span>
                </td>
                <td data-label="" className="r">
                  <Button variant="plain" size="sm" icon={X} onClick={() => onChange(list.filter((_, j) => j !== i))} aria-label={`Remove tier ${i + 1}`} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!list.length ? <span className="ax-ter ax-small">No tiers yet: every quantity pays the full price.</span> : null}
      <div>
        <Button
          variant="tinted"
          icon={Plus}
          onClick={() => onChange([...list, { minQty: (Number(list[list.length - 1]?.minQty) || 12) * 2, discountPercent: (Number(list[list.length - 1]?.discountPercent) || 0) + 3 }])}
        >
          Add tier
        </Button>
      </div>
    </div>
  );
}

/** Photo with the collar point and printable box drawn on it. */
function PrintAreaPreview({ image, calibration, size = 150, title }) {
  const pa = calibration?.hasPrintArea ? calibration.printArea : null;
  const a = calibration?.anchor;
  return (
    <figure style={{ margin: 0, display: "flex", flexDirection: "column", gap: 6, width: size, maxWidth: "100%" }}>
      <div style={{ position: "relative", width: "100%", aspectRatio: "4 / 5", background: "var(--surf2)", borderRadius: 12, overflow: "hidden" }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {image ? <img src={image} alt="" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "fill" }} /> : null}
        {pa && (
          <div style={{ position: "absolute", left: `${pa.x}%`, top: `${pa.y}%`, width: `${pa.width}%`, height: `${pa.height}%`, border: "2px dashed var(--blue)", background: "color-mix(in srgb, var(--blue) 12%, transparent)", borderRadius: 3 }} />
        )}
        {a && <div style={{ position: "absolute", left: `calc(${a.x}% - 4px)`, top: `calc(${a.y}% - 4px)`, width: 8, height: 8, borderRadius: 99, background: "var(--orange)", border: "1px solid var(--surf)" }} />}
      </div>
      {title && (
        <figcaption className="ax-small ax-sub">
          {title}{pa ? ` · ${pa.widthIn} × ${pa.heightIn} in` : ""}
        </figcaption>
      )}
    </figure>
  );
}

/** Print areas view: one template per garment type, applied to every S&S product of that type. */
export function PrintTemplatesTab({ settings, products, onSave }) {
  const confirm = useConfirm();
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

  const resetToDefault = async (group) => {
    const ok = await confirm({
      title: `Reset ${group.label} to the built-in default?`,
      body: "Your adjusted front and back print boxes for this garment type are replaced by the built-in default. Every S&S product of this type uses the default from now on.",
      confirmLabel: "Reset to default",
      danger: true,
    });
    if (!ok) return;
    const next = { ...templates };
    delete next[group.key];
    save(next);
  };

  return (
    <section className="ax-col" style={{ gap: 16 }}>
      <Note tone="info">
        <b>No per-product setup needed.</b> S&amp;S photographs every garment of a type the same way, so each type below has one
        calibration (garment scale, collar point and printable box) that every S&amp;S product of that type uses. Each product is then
        scaled by its own S&amp;S size chart, so a bigger garment automatically gets the right logo scale. Adjust a type once if it
        looks off; you can still override one product under S&amp;S added › Print areas.
      </Note>
      {msg && <Note tone={msg.startsWith("Print areas saved") ? "ok" : "bad"}>{msg}</Note>}
      <div className="ax-grid3">
        {PRINT_TEMPLATE_GROUPS.map((group) => {
          const t = getPrintTemplate(group.key, templates);
          const sample = sampleFor(group);
          const used = (products || []).filter((p) => p.printTemplateKey === group.key).length;
          return (
            <Card key={group.key} pad className="ax-col" style={{ gap: 12 }}>
              <div className="ax-spread" style={{ alignItems: "flex-start" }}>
                <h2 className="ax-t3" style={{ flex: 1, minWidth: 0 }}>{group.label}</h2>
                {t.isCustom ? (
                  <Button variant="ghost" size="sm" icon={RotateCcw} disabled={saving} onClick={() => resetToDefault(group)}>Reset to default…</Button>
                ) : (
                  <Pill dot={false}>Default</Pill>
                )}
              </div>
              <span className="ax-ter ax-small">
                {t.isCustom ? "Adjusted by you" : "Built-in default"} · {used} product{used === 1 ? "" : "s"}
                {sample?.name ? ` · sample ${sample.name}` : ""}
              </span>
              <div className="ax-grid2">
                {["front", "back"].map((side) => (
                  <PrintAreaPreview key={side} image={sample?.[side]} calibration={t[side]} size={240} title={side === "front" ? "Front" : "Back"} />
                ))}
              </div>
              <div className="ax-grid2">
                {["front", "back"].map((side) => (
                  <Button
                    key={side}
                    variant="ghost"
                    icon={SlidersHorizontal}
                    disabled={!sample?.[side] || saving}
                    title={sample?.[side] ? "" : "Add a product of this type first to get a sample photo"}
                    onClick={() => setEditing({ key: group.key, side, image: sample[side], chestIn: sample.chestIn, calibration: t[side] })}
                  >
                    Adjust {side}
                  </Button>
                ))}
              </div>
            </Card>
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

/**
 * Per-product settings: pricing tiers, print-area override, SEO text and the Google Merchant
 * listing. `view` picks the panel ("pricing" | "print" | "seo" | "merchant"); without it the three
 * detail panels show together. Hidden panels stay mounted so unsaved edits survive tab switches.
 */
export function SsProductMore({ product, globalTiers, onPatch, busy, view }) {
  const [tierMode, setTierMode] = useState(product.tierMode || "global");
  const [customTiers, setCustomTiers] = useState(() => (product.customTiers?.length ? product.customTiers : globalTiers || []));
  const [seo, setSeo] = useState(() => ({ ...product.seo }));
  const [editingSide, setEditingSide] = useState(null);
  const gen = product.seoGenerated || {};
  const example = product.startingPrice || 10;
  const shows = (id) => !view || view === id;

  const seoField = (key, title, rows, max) => (
    <label key={key} className="ax-label">
      <span className="ax-spread">
        <span>{title}</span>
        <span className="ax-ter ax-num" style={{ fontWeight: 500 }}>{(seo[key] || gen[key] || "").length}/{max}</span>
      </span>
      {rows > 1 ? (
        <Textarea rows={rows} value={seo[key] || ""} placeholder={gen[key]} onChange={(e) => setSeo((s) => ({ ...s, [key]: e.target.value }))} style={{ minHeight: rows * 22 }} />
      ) : (
        <Input value={seo[key] || ""} placeholder={gen[key]} onChange={(e) => setSeo((s) => ({ ...s, [key]: e.target.value }))} />
      )}
    </label>
  );

  return (
    <div className="ax-col" style={{ gap: 18 }}>
      {view === "merchant" && <MerchantListingTab source="ss" productId={product.id} />}

      <section className="ax-col" style={{ gap: 10, display: shows("pricing") ? "flex" : "none" }}>
        <h3 className="ax-t3" style={{ fontSize: 14.5 }}>Volume pricing</h3>
        <div className="ax-col" style={{ gap: 6 }}>
          {[["global", "Use global S&S tiers"], ["custom", "Custom tiers for this product"], ["none", "No volume discount"]].map(([v, l]) => (
            <label key={v} className={`ax-choice${tierMode === v ? " on" : ""}`}>
              <input type="radio" name={`tier-${product.id}`} checked={tierMode === v} onChange={() => setTierMode(v)} /> <span style={{ fontSize: 13.5 }}>{l}</span>
            </label>
          ))}
        </div>
        {tierMode === "custom" && <TiersEditor tiers={customTiers} onChange={setCustomTiers} examplePrice={example} />}
        {tierMode === "global" && (
          <p className="ax-ter ax-small" style={{ margin: 0 }}>
            {(globalTiers || []).length ? (globalTiers || []).map((t) => `${t.minQty}+ ${t.discountPercent}% off`).join(" · ") : "No global tiers set."}
          </p>
        )}
        <div>
          <Button variant="primary" icon={Check} loading={busy} disabled={busy} onClick={() => onPatch({ tierMode, customTiers: tierMode === "custom" ? customTiers : product.customTiers })}>
            Save pricing
          </Button>
        </div>
      </section>

      <section className="ax-col" style={{ gap: 10, display: shows("print") ? "flex" : "none" }}>
        <h3 className="ax-t3" style={{ fontSize: 14.5 }}>Print areas</h3>
        <p className="ax-ter ax-small" style={{ margin: 0 }}>
          {product.printOverrides ? "This product has its own print areas." : "Uses the print-area template for its garment type (scaled to its size chart)."}
        </p>
        <div className="ax-grid2">
          {["front", "back"].map((side) => (
            <div key={side} className="ax-col" style={{ gap: 8 }}>
              <PrintAreaPreview image={side === "front" ? product.flatImage : product.backImage} calibration={product.printCalibration?.[side]} size={200} title={side === "front" ? "Front" : "Back"} />
              <Button variant="ghost" size="sm" icon={SlidersHorizontal} disabled={busy || !(side === "front" ? product.flatImage : product.backImage)} onClick={() => setEditingSide(side)}>
                Adjust for this product
              </Button>
            </div>
          ))}
        </div>
        {product.printOverrides && (
          <div>
            <Button variant="ghost" size="sm" icon={RotateCcw} disabled={busy} onClick={() => onPatch({ printOverrides: null })}>
              Use template again
            </Button>
          </div>
        )}
      </section>

      <section className="ax-col" style={{ gap: 12, display: shows("seo") ? "flex" : "none" }}>
        <h3 className="ax-t3" style={{ fontSize: 14.5 }}>Search text</h3>
        <p className="ax-ter ax-small" style={{ margin: 0 }}>
          Generated from the S&amp;S data (shown greyed out). Type in a box only to replace that text; leave it empty to keep the generated version.
          Google Shopping titles and details are in the Google Merchant tab.
        </p>
        {seoField("seoTitle", "Page title (Google)", 1, 65)}
        {seoField("metaDescription", "Meta description", 2, 160)}
        {seoField("shortDescription", "Short description", 2, 240)}
        {seoField("longDescription", "Long description", 8, 5000)}
        <div>
          <Button variant="primary" icon={Check} loading={busy} disabled={busy} onClick={() => onPatch({ seo })}>
            Save text
          </Button>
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
  );
}
