"use client";

// Admin → Apparel pricing → Decoration prices: which methods each category offers (DTF, screen
// printing, embroidery), and the screen-print / embroidery cost tables. Prices = cost × markup.
// Product-level ticks (DecorationTicks) override the category's.
import { useState } from "react";
import { Check } from "lucide-react";
import { APPAREL_DEPARTMENTS } from "@/lib/apparel-taxonomy";
import {
  DECORATION_METHODS, DEFAULT_CATEGORY_METHODS, cleanEmbroidery, cleanScreenPrint, methodList,
} from "@/lib/decoration-pricing";
import { Button, Card, CardHead, Input, Label, Note, Segmented, useConfirm } from "@/components/admin/ui";

const numIn = { width: 76, padding: "5px 8px" }; // height and font size come from .ax-input (44px / 16px on phones)
const ALL = { dtf: true, screen: true, embroidery: true };

/** One method tick. value = {dtf, screen, embroidery}; at least one stays ticked. */
function MethodBox({ m, value, onChange, disabled, muted, text }) {
  return (
    <label className="ax-check" style={{ alignItems: "center", gap: 6, fontSize: 12.5, opacity: muted ? 0.55 : 1 }}>
      <input
        type="checkbox"
        checked={Boolean(value?.[m.id])}
        disabled={disabled || (value?.[m.id] && methodList(value).length === 1)}
        onChange={(e) => onChange({ ...value, [m.id]: e.target.checked })}
        style={{ marginTop: 0 }}
      />
      {text ?? m.short}
    </label>
  );
}

/** The three method boxes in a row. */
function MethodBoxes({ value, onChange, disabled, muted }) {
  return (
    <span className="ax-row" style={{ gap: 14 }}>
      {DECORATION_METHODS.map((m) => (
        <MethodBox key={m.id} m={m} value={value} onChange={onChange} disabled={disabled} muted={muted} />
      ))}
    </span>
  );
}

/** Per-product: "Category default" or its own ticks. */
export function DecorationTicks({ product, onPatch, disabled }) {
  const own = product.decorationMethods;
  const effective = product.effectiveMethods?.methods || ALL;
  const source = product.effectiveMethods?.source || "default";
  const fromCategory = !own;
  return (
    <div className="ax-col" style={{ gap: 8 }}>
      <div className="ax-spread">
        <span style={{ fontSize: 13 }}>Decoration methods</span>
        <Segmented
          label="Decoration methods"
          value={fromCategory ? "category" : "custom"}
          options={[{ value: "category", label: "Category default" }, { value: "custom", label: "Custom" }]}
          onChange={(v) => {
            if (disabled) return;
            if (v === "category" && !fromCategory) onPatch({ decorationMethods: null });
            if (v === "custom" && fromCategory) onPatch({ decorationMethods: effective });
          }}
        />
      </div>
      <MethodBoxes value={effective} muted={fromCategory} disabled={disabled} onChange={(next) => onPatch({ decorationMethods: next })} />
      {fromCategory ? (
        <span className="ax-ter ax-small">
          Follows the category default{source.startsWith("category:") ? ` (${source.slice(9)})` : ""}. Ticking a box gives this product its own methods.
        </span>
      ) : null}
    </div>
  );
}

function ScreenTable({ value, onChange }) {
  const set = (i, c, v) => onChange({ ...value, tiers: value.tiers.map((t, ti) => (ti === i ? { ...t, costs: t.costs.map((x, ci) => (ci === c ? v : x)) } : t)) });
  const setQty = (i, v) => onChange({ ...value, tiers: value.tiers.map((t, ti) => (ti === i ? { ...t, minQty: v } : t)) });
  const colName = (c) => `${c} colour${c > 1 ? "s" : ""}`;
  return (
    <div className="ax-tblwrap">
      <table className="ax-tbl">
        <thead>
          <tr><th>From qty</th>{[1, 2, 3, 4].map((c) => <th key={c}>{colName(c)}</th>)}</tr>
        </thead>
        <tbody>
          {value.tiers.map((t, i) => (
            <tr key={i}>
              <td data-label="From qty"><Input type="number" min="1" value={t.minQty} onChange={(e) => setQty(i, e.target.value)} style={numIn} aria-label={`Tier ${i + 1} from quantity`} /></td>
              {t.costs.map((c, ci) => (
                <td key={ci} data-label={colName(ci + 1)}><Input type="number" min="0" step="0.01" value={c} onChange={(e) => set(i, ci, e.target.value)} style={numIn} aria-label={`Cost from ${t.minQty}, ${ci + 1} colours`} /></td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function EmbroideryTable({ value, onChange }) {
  const set = (i, c, v) => onChange({ ...value, rows: value.rows.map((r, ri) => (ri === i ? { ...r, costs: r.costs.map((x, ci) => (ci === c ? v : x)) } : r)) });
  const setMax = (i, v) => onChange({ ...value, rows: value.rows.map((r, ri) => (ri === i ? { ...r, maxStitches: v } : r)) });
  const cols = value.qtyBreaks.map((b, i) => `${b}${value.qtyBreaks[i + 1] ? `–${value.qtyBreaks[i + 1] - 1}` : `–${value.contactFromQty - 1}`}`);
  return (
    <div className="ax-tblwrap">
      <table className="ax-tbl">
        <thead>
          <tr><th>Up to stitches</th>{cols.map((c) => <th key={c}>{c} pcs</th>)}<th>{value.contactFromQty}+</th></tr>
        </thead>
        <tbody>
          {value.rows.map((r, i) => (
            <tr key={i}>
              <td data-label="Up to stitches"><Input type="number" min="1" value={r.maxStitches} onChange={(e) => setMax(i, e.target.value)} style={{ ...numIn, width: 92 }} aria-label={`Row ${i + 1} stitches`} /></td>
              {r.costs.map((c, ci) => (
                <td key={ci} data-label={`${cols[ci] ?? ""} pcs`}><Input type="number" min="0" step="0.01" value={c} onChange={(e) => set(i, ci, e.target.value)} style={numIn} aria-label={`Cost up to ${r.maxStitches} stitches, column ${ci + 1}`} /></td>
              ))}
              <td data-label={`${value.contactFromQty}+`} className="ax-ter">Contact us</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const field = (text, input, unit) => (
  <Label label={text} style={{ flex: "1 1 150px" }}>
    <span className="ax-row" style={{ gap: 6, flexWrap: "nowrap" }}>
      {input}
      {unit ? <span className="ax-ter ax-small" style={{ whiteSpace: "nowrap" }}>{unit}</span> : null}
    </span>
  </Label>
);

/**
 * header(actions) renders the page header with the save button in it (the page owns the header so
 * it can show the shared notices under it). Saving asks first: these prices reach the live shop.
 */
export default function DecorationSettings({ settings, onSave, header, liveNote }) {
  const confirm = useConfirm();
  const [cats, setCats] = useState(() => ({ ...DEFAULT_CATEGORY_METHODS, ...(settings?.decorationCategoryMethods || {}) }));
  const [screen, setScreen] = useState(() => cleanScreenPrint(settings?.screenPrint));
  const [emb, setEmb] = useState(() => cleanEmbroidery(settings?.embroidery));
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");
  const [msgOk, setMsgOk] = useState(true);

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
      setMsgOk(true);
      setMsg("Saved. Products set to \"Category default\" follow these ticks.");
    } catch (e) {
      setMsgOk(false);
      setMsg(e.message);
    } finally {
      setSaving(false);
    }
  };

  const askAndSave = async () => {
    const ok = await confirm({
      title: "Save decoration settings?",
      body: liveNote || "The methods by category, the screen print grid and the embroidery grid are saved together. Customers see the new decoration prices straight away.",
      confirmLabel: "Save decoration settings",
    });
    if (ok) save();
  };

  const numberInput = (value, onChange, props = {}) => (
    <Input type="number" value={value} onChange={(e) => onChange(e.target.value)} {...props} />
  );

  const saveButton = (
    <Button variant="primary" icon={Check} loading={saving} disabled={saving} onClick={askAndSave}>Save decoration settings…</Button>
  );

  return (
    <>
      {header ? header(saveButton) : null}
      <section className="ax-col" style={{ gap: 16 }}>
        <Card>
          <CardHead title="Methods by category" sub="Which decoration methods customers can choose. A subcategory without its own ticks follows its department." />
          <div className="ax-card-body ax-col" style={{ gap: 10 }}>
            <span className="ax-ter ax-small">
              Each product can override these under S&amp;S added. Prices start from the first method offered (DTF, then screen printing, then embroidery).
            </span>
            <div className="ax-tblwrap">
              <table className="ax-tbl">
                <thead>
                  <tr><th>Category</th>{DECORATION_METHODS.map((m) => <th key={m.id}>{m.short}</th>)}<th aria-label="Source" /></tr>
                </thead>
                <tbody>
                  {rows.map((r) => {
                    const own = Boolean(cats[r.key]);
                    const value = effective(r);
                    const onChange = (next) => setCats((c) => ({ ...c, [r.key]: next }));
                    return (
                      <tr key={r.key} style={{ background: r.depth === 0 ? "var(--surf2)" : undefined }}>
                        <td data-label="Category" style={{ paddingLeft: r.depth ? 30 : undefined }}>{r.depth ? <span>{r.name}</span> : <b>{r.name}</b>}</td>
                        {DECORATION_METHODS.map((m) => (
                          <td key={m.id} data-label={m.short}>
                            <MethodBox m={m} value={value} muted={!own} onChange={onChange} text={m.short} />
                          </td>
                        ))}
                        <td data-label="" className="ax-ter ax-small" style={{ whiteSpace: "nowrap" }}>
                          {own ? (
                            <Button variant="ghost" size="sm" onClick={() => setCats((c) => { const n = { ...c }; delete n[r.key]; return n; })}>
                              {r.depth ? "Follow department" : "Reset to all three"}
                            </Button>
                          ) : (r.depth ? "Follows department" : "All three (default)")}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </Card>

        <Card pad className="ax-col" style={{ gap: 12 }}>
          <h2 className="ax-t3">Screen printing</h2>
          <div className="ax-row" style={{ gap: 10, alignItems: "flex-end" }}>
            {field("Setup a screen", numberInput(screen.setupPerScreen, (v) => setScreen({ ...screen, setupPerScreen: v }), { min: 0, step: "0.01" }), "$")}
            {field("Minimum order", numberInput(screen.minQty, (v) => setScreen({ ...screen, minQty: v }), { min: 1 }))}
            {field("Markup", numberInput(screen.markup, (v) => setScreen({ ...screen, markup: v }), { min: 1, step: "0.1" }), "×")}
          </div>
          <span className="ax-ter ax-small">
            Your cost a piece, a printed location, by quantity and ink colours. Price = cost × markup. One screen a colour a location.
            The garment gets the S&amp;S volume discount; these charges don&apos;t.
          </span>
          <ScreenTable value={screen} onChange={setScreen} />
        </Card>

        <Card pad className="ax-col" style={{ gap: 12 }}>
          <h2 className="ax-t3">Embroidery</h2>
          <div className="ax-row" style={{ gap: 10, alignItems: "flex-end" }}>
            {field("Setup a design", numberInput(emb.setupFee, (v) => setEmb({ ...emb, setupFee: v }), { min: 0, step: "0.01" }), "$")}
            {field("Minimum order", numberInput(emb.minQty, (v) => setEmb({ ...emb, minQty: v }), { min: 1 }))}
            {field("Markup", numberInput(emb.markup, (v) => setEmb({ ...emb, markup: v }), { min: 1, step: "0.1" }), "×")}
            {field("Stitches a sq in", numberInput(emb.stitchesPerSqIn, (v) => setEmb({ ...emb, stitchesPerSqIn: v }), { min: 100 }))}
            {field("Minimum stitches charged", numberInput(emb.minStitches, (v) => setEmb({ ...emb, minStitches: v }), { min: 0, step: "100", title: "A smaller logo is priced as this many stitches (home and product page prices are for 9,000 stitches)" }))}
            {field("Above table, per 1,000 (cost)", numberInput(emb.extraPer1000, (v) => setEmb({ ...emb, extraPer1000: v }), { min: 0, step: "0.01" }), "$")}
            {field("Contact us from", numberInput(emb.contactFromQty, (v) => setEmb({ ...emb, contactFromQty: v }), { min: 1 }), "pcs")}
          </div>
          <span className="ax-ter ax-small">
            Your cost a piece, an embroidered location, by stitch count and quantity. Stitches are estimated from the logo size the
            customer sets (square inches × stitches a sq in), never fewer than the minimum stitches charged. Price = cost × markup. Setup is charged a design (location).
          </span>
          <EmbroideryTable value={emb} onChange={setEmb} />
        </Card>

        <div className="ax-row" style={{ gap: 12 }}>
          {saveButton}
          {msg && <Note tone={msgOk ? "ok" : "bad"}>{msg}</Note>}
        </div>
      </section>
    </>
  );
}
