"use client";

// Admin → S&S Catalog → Decoration: which methods each category offers (DTF, screen printing,
// embroidery), and the screen-print / embroidery cost tables. Prices = cost × markup.
// Product-level ticks (DecorationTicks) override the category's.
import { useState } from "react";
import { Check, Loader2 } from "lucide-react";
import { APPAREL_DEPARTMENTS } from "@/lib/apparel-taxonomy";
import {
  DECORATION_METHODS, DEFAULT_CATEGORY_METHODS, cleanEmbroidery, cleanScreenPrint, methodList,
} from "@/lib/decoration-pricing";

const card = { background: "#FFFFFF", border: "1px solid #E2E8F0", borderRadius: 12 };
const label = { fontSize: "0.72rem", fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.04em", color: "#64748B" };
const cell = { padding: "0.3rem 0.4rem", borderBottom: "1px solid #F1F5F9", textAlign: "center" };
const numIn = { width: 70, padding: "0.25rem 0.35rem", fontSize: "0.82rem" };
const ALL = { dtf: true, screen: true, embroidery: true };

/** The three method boxes. value = {dtf, screen, embroidery}; at least one stays ticked. */
function MethodBoxes({ value, onChange, disabled, muted }) {
  return (
    <span style={{ display: "inline-flex", gap: "0.7rem", opacity: muted ? 0.55 : 1 }}>
      {DECORATION_METHODS.map((m) => (
        <label key={m.id} style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: "0.8rem", fontWeight: 600 }}>
          <input
            type="checkbox"
            checked={Boolean(value?.[m.id])}
            disabled={disabled || (value?.[m.id] && methodList(value).length === 1)}
            onChange={(e) => onChange({ ...value, [m.id]: e.target.checked })}
          />
          {m.short}
        </label>
      ))}
    </span>
  );
}

/** Per-product: "Use category default" or its own ticks. */
export function DecorationTicks({ product, onPatch, disabled }) {
  const own = product.decorationMethods;
  const effective = product.effectiveMethods?.methods || ALL;
  const source = product.effectiveMethods?.source || "default";
  const fromCategory = !own;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
      <span style={label}>Decoration</span>
      <div style={{ display: "flex", alignItems: "center", gap: "0.75rem", flexWrap: "wrap" }}>
        <MethodBoxes value={effective} muted={fromCategory} disabled={disabled} onChange={(next) => onPatch({ decorationMethods: next })} />
        <label style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: "0.76rem", color: "#475569" }}>
          <input type="checkbox" checked={fromCategory} disabled={disabled} onChange={(e) => onPatch({ decorationMethods: e.target.checked ? null : effective })} />
          Category default{fromCategory && source.startsWith("category:") ? ` (${source.slice(9)})` : ""}
        </label>
      </div>
    </div>
  );
}

function ScreenTable({ value, onChange }) {
  const set = (i, c, v) => onChange({ ...value, tiers: value.tiers.map((t, ti) => (ti === i ? { ...t, costs: t.costs.map((x, ci) => (ci === c ? v : x)) } : t)) });
  const setQty = (i, v) => onChange({ ...value, tiers: value.tiers.map((t, ti) => (ti === i ? { ...t, minQty: v } : t)) });
  return (
    <table style={{ borderCollapse: "collapse", fontSize: "0.82rem" }}>
      <thead>
        <tr style={{ color: "#64748B", fontSize: "0.72rem" }}>
          <th style={cell}>From qty</th>{[1, 2, 3, 4].map((c) => <th key={c} style={cell}>{c} colour{c > 1 ? "s" : ""}</th>)}
        </tr>
      </thead>
      <tbody>
        {value.tiers.map((t, i) => (
          <tr key={i}>
            <td style={cell}><input className="input" type="number" min="1" value={t.minQty} onChange={(e) => setQty(i, e.target.value)} style={numIn} aria-label={`Tier ${i + 1} from quantity`} /></td>
            {t.costs.map((c, ci) => (
              <td key={ci} style={cell}><input className="input" type="number" min="0" step="0.01" value={c} onChange={(e) => set(i, ci, e.target.value)} style={numIn} aria-label={`Cost from ${t.minQty}, ${ci + 1} colours`} /></td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function EmbroideryTable({ value, onChange }) {
  const set = (i, c, v) => onChange({ ...value, rows: value.rows.map((r, ri) => (ri === i ? { ...r, costs: r.costs.map((x, ci) => (ci === c ? v : x)) } : r)) });
  const setMax = (i, v) => onChange({ ...value, rows: value.rows.map((r, ri) => (ri === i ? { ...r, maxStitches: v } : r)) });
  const cols = value.qtyBreaks.map((b, i) => `${b}${value.qtyBreaks[i + 1] ? `–${value.qtyBreaks[i + 1] - 1}` : `–${value.contactFromQty - 1}`}`);
  return (
    <table style={{ borderCollapse: "collapse", fontSize: "0.82rem" }}>
      <thead>
        <tr style={{ color: "#64748B", fontSize: "0.72rem" }}>
          <th style={cell}>Up to stitches</th>{cols.map((c) => <th key={c} style={cell}>{c} pcs</th>)}<th style={cell}>{value.contactFromQty}+</th>
        </tr>
      </thead>
      <tbody>
        {value.rows.map((r, i) => (
          <tr key={i}>
            <td style={cell}><input className="input" type="number" min="1" value={r.maxStitches} onChange={(e) => setMax(i, e.target.value)} style={{ ...numIn, width: 84 }} aria-label={`Row ${i + 1} stitches`} /></td>
            {r.costs.map((c, ci) => (
              <td key={ci} style={cell}><input className="input" type="number" min="0" step="0.01" value={c} onChange={(e) => set(i, ci, e.target.value)} style={numIn} aria-label={`Cost up to ${r.maxStitches} stitches, column ${ci + 1}`} /></td>
            ))}
            <td style={{ ...cell, color: "#64748B" }}>Contact us</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const field = (text, input) => (
  <label style={{ display: "flex", flexDirection: "column", gap: 2 }}>
    <span style={label}>{text}</span>
    {input}
  </label>
);

export default function DecorationSettings({ settings, onSave }) {
  const [cats, setCats] = useState(() => ({ ...DEFAULT_CATEGORY_METHODS, ...(settings?.decorationCategoryMethods || {}) }));
  const [screen, setScreen] = useState(() => cleanScreenPrint(settings?.screenPrint));
  const [emb, setEmb] = useState(() => cleanEmbroidery(settings?.embroidery));
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");

  const rows = [];
  for (const top of APPAREL_DEPARTMENTS) {
    rows.push({ key: top.id, name: top.name, depth: 0 });
    for (const sub of top.children || []) rows.push({ key: `${top.id}/${sub.id}`, name: sub.name, depth: 1, parent: top.id });
  }
  const effective = (row) => cats[row.key] || (row.parent && cats[row.parent]) || ALL;

  const save = async () => {
    setSaving(true);
    setMsg("");
    try {
      const saved = await onSave({ decorationCategoryMethods: cats, screenPrint: screen, embroidery: emb });
      setScreen(cleanScreenPrint(saved.screenPrint));
      setEmb(cleanEmbroidery(saved.embroidery));
      setMsg("Saved. Products set to \"Category default\" follow these ticks.");
    } catch (e) {
      setMsg(e.message);
    } finally {
      setSaving(false);
    }
  };

  const numberInput = (value, onChange, props = {}) => (
    <input className="input" type="number" value={value} onChange={(e) => onChange(e.target.value)} style={{ width: 110 }} {...props} />
  );

  return (
    <section style={{ display: "flex", flexDirection: "column", gap: "1rem", maxWidth: 900 }}>
      <div style={{ ...card, padding: "1rem" }}>
        <h2 style={{ fontSize: "1.05rem", fontWeight: 800, margin: 0 }}>Methods by category</h2>
        <p style={{ fontSize: "0.85rem", color: "#64748B", margin: "0.25rem 0 0.75rem" }}>
          Which decoration methods customers can choose. A sub-category without its own ticks follows its department.
          Each product can override these under Added products. Prices start from the first method offered (DTF, then screen printing, then embroidery).
        </p>
        <table style={{ borderCollapse: "collapse", width: "100%", fontSize: "0.85rem" }}>
          <tbody>
            {rows.map((r) => {
              const own = Boolean(cats[r.key]);
              return (
                <tr key={r.key} style={{ background: r.depth === 0 ? "#F8FAFC" : "transparent" }}>
                  <td style={{ padding: "0.35rem 0.5rem", paddingLeft: r.depth ? "1.6rem" : "0.5rem", fontWeight: r.depth ? 500 : 800 }}>{r.name}</td>
                  <td style={{ padding: "0.35rem 0.5rem" }}>
                    <MethodBoxes value={effective(r)} muted={!own} onChange={(next) => setCats((c) => ({ ...c, [r.key]: next }))} />
                  </td>
                  <td style={{ padding: "0.35rem 0.5rem", fontSize: "0.75rem", color: "#64748B", whiteSpace: "nowrap" }}>
                    {own ? (
                      <button type="button" className="btn btn-secondary" style={{ padding: "0.15rem 0.5rem", fontSize: "0.72rem" }} onClick={() => setCats((c) => { const n = { ...c }; delete n[r.key]; return n; })}>
                        {r.depth ? "Follow department" : "Reset to all three"}
                      </button>
                    ) : (r.depth ? "Follows department" : "All three (default)")}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div style={{ ...card, padding: "1rem", display: "flex", flexDirection: "column", gap: "0.75rem" }}>
        <div>
          <h2 style={{ fontSize: "1.05rem", fontWeight: 800, margin: 0 }}>Screen printing</h2>
          <p style={{ fontSize: "0.85rem", color: "#64748B", margin: "0.25rem 0 0" }}>
            Your cost per piece, per printed location, by quantity and ink colours. Price = cost × markup. One screen per colour per location.
            The garment gets the S&amp;S volume discount; these charges don&apos;t.
          </p>
        </div>
        <div style={{ display: "flex", gap: "1rem", flexWrap: "wrap" }}>
          {field("Setup per screen ($)", numberInput(screen.setupPerScreen, (v) => setScreen({ ...screen, setupPerScreen: v }), { min: 0, step: "0.01" }))}
          {field("Minimum order", numberInput(screen.minQty, (v) => setScreen({ ...screen, minQty: v }), { min: 1 }))}
          {field("Markup (×)", numberInput(screen.markup, (v) => setScreen({ ...screen, markup: v }), { min: 1, step: "0.1" }))}
        </div>
        <ScreenTable value={screen} onChange={setScreen} />
      </div>

      <div style={{ ...card, padding: "1rem", display: "flex", flexDirection: "column", gap: "0.75rem" }}>
        <div>
          <h2 style={{ fontSize: "1.05rem", fontWeight: 800, margin: 0 }}>Embroidery</h2>
          <p style={{ fontSize: "0.85rem", color: "#64748B", margin: "0.25rem 0 0" }}>
            Your cost per piece, per embroidered location, by stitch count and quantity. Stitches are estimated from the logo size the
            customer sets (square inches × stitches per sq in), never fewer than the minimum stitches charged. Price = cost × markup. Setup is charged per design (location).
          </p>
        </div>
        <div style={{ display: "flex", gap: "1rem", flexWrap: "wrap" }}>
          {field("Setup per design ($)", numberInput(emb.setupFee, (v) => setEmb({ ...emb, setupFee: v }), { min: 0, step: "0.01" }))}
          {field("Minimum order", numberInput(emb.minQty, (v) => setEmb({ ...emb, minQty: v }), { min: 1 }))}
          {field("Markup (×)", numberInput(emb.markup, (v) => setEmb({ ...emb, markup: v }), { min: 1, step: "0.1" }))}
          {field("Stitches per sq in", numberInput(emb.stitchesPerSqIn, (v) => setEmb({ ...emb, stitchesPerSqIn: v }), { min: 100 }))}
          {field("Minimum stitches charged", numberInput(emb.minStitches, (v) => setEmb({ ...emb, minStitches: v }), { min: 0, step: "100", title: "A smaller logo is priced as this many stitches (home and product page prices are for 9,000 stitches)" }))}
          {field("Above table, per 1,000 ($ cost)", numberInput(emb.extraPer1000, (v) => setEmb({ ...emb, extraPer1000: v }), { min: 0, step: "0.01" }))}
          {field("Contact us from (pcs)", numberInput(emb.contactFromQty, (v) => setEmb({ ...emb, contactFromQty: v }), { min: 1 }))}
        </div>
        <EmbroideryTable value={emb} onChange={setEmb} />
      </div>

      <div style={{ display: "flex", gap: "0.75rem", alignItems: "center" }}>
        <button type="button" className="btn btn-primary" onClick={save} disabled={saving} style={{ display: "inline-flex", gap: "0.35rem", alignItems: "center" }}>
          {saving ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />} Save decoration settings
        </button>
        {msg && <span role="status" style={{ fontSize: "0.85rem", color: "#334155" }}>{msg}</span>}
      </div>
    </section>
  );
}
