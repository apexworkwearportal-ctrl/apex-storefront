// Roll labels (SinaLite BOPP / Poly / Paper / Willowpack roll labels).
//
// These products don't use SinaLite's usual "pick one option id per group" format. Their
// details come back as rows of { name, label, option_id, html_type, opt_val_id, option_val },
// width / length are typed in (inches), and the price request is a map keyed by option
// NAME with the option's VALUE text, e.g.
//   { shape: "rectangle", width: "2", length: "3", stock: "White Gloss BOPP Permanent",
//     qty: "500", color: "CMYK", ..., labels_per_roll: "Does Not Matter" }
// SinaLite does NOT validate these values (it happily prices a 0.25" label or 999 labels
// per roll), so everything is validated here before a price is requested.
//
// Pure module: safe to import from client components and server routes.

export const ROLL_LABEL_SIZE = { min: 0.5, max: 12, step: 0.125 };

const PLEASE_SELECT = /please select/i;

// Customer-facing labels and display order. Unknown groups are appended as dropdowns.
const GROUPS = {
  shape: { label: "Shape", order: 0, display: "cards" },
  stock: { label: "Material", order: 2, display: "dropdown" },
  color: { label: "Ink", order: 3, display: "cards" },
  finishing: { label: "Finish", order: 4, display: "cards" },
  qty: { label: "Quantity", order: 5, display: "quantity" },
  "labels per roll": { label: "Labels per roll", order: 6, display: "dropdown" },
  wind: { label: "Unwind direction", order: 7, display: "cards" },
  perforation: { label: "Perforation between labels", order: 8, display: "cards" },
  turnaround: { label: "Turnaround", order: 9, display: "cards" },
  foodlabel: { label: "Will these labels be used on food products?", order: 10, display: "cards" },
  foodcontact: { label: "What type of food contact will the label have?", order: 11, display: "cards" },
};
const SIZE_NAMES = new Set(["width", "length", "diameter"]);

/** SinaLite request key for an option name ("labels per roll" -> "labels_per_roll"). */
export const supplierKey = (name) => String(name).trim().replace(/\s+/g, "_");

const titleCase = (s) => String(s ?? "").replace(/\b([a-z])/g, (m) => m.toUpperCase());
const formatQty = (v) => {
  const n = parseInt(String(v).replace(/,/g, ""), 10);
  return Number.isFinite(n) ? n.toLocaleString("en-US") : String(v);
};

/** True when SinaLite product details are in the roll-label format. */
export function isRollLabelDetails(details) {
  const rows = Array.isArray(details) ? details[0] : null;
  return Array.isArray(rows) && rows.length > 0 && rows.some((r) => r && "option_id" in r && "html_type" in r);
}

/** Display/validation model built from SinaLite details. Returns null for other formats. */
export function buildRollLabelModel(details) {
  if (!isRollLabelDetails(details)) return null;
  const byName = new Map();
  for (const row of details[0]) {
    if (!row?.name) continue;
    if (!byName.has(row.name)) {
      byName.set(row.name, { name: row.name, supplierLabel: row.label, htmlType: row.html_type, sort: row.opt_sort_order ?? 99, rows: [] });
    }
    if (row.opt_val_id !== null && row.opt_val_id !== undefined && row.option_val !== null && row.option_val !== undefined) {
      byName.get(row.name).rows.push(row);
    }
  }

  const groups = [];
  for (const g of byName.values()) {
    if (g.name === "width" || g.name === "length") continue; // typed in, see `size`
    const meta = GROUPS[g.name] || { label: titleCase(g.supplierLabel || g.name), order: 50 + g.sort, display: "dropdown" };
    const options = [...g.rows]
      .sort((a, b) => (a.opt_val_sort_order ?? 0) - (b.opt_val_sort_order ?? 0))
      .map((r) => ({
        id: String(r.opt_val_id),
        value: String(r.option_val),
        label: g.name === "qty" ? formatQty(r.option_val)
          : g.name === "diameter" ? `${r.option_val}"`
          : g.name === "labels per roll" && /^\d+$/.test(String(r.option_val)) ? `${formatQty(r.option_val)} per roll`
          : titleCase(r.option_val),
        name: String(r.option_val),
        placeholder: PLEASE_SELECT.test(String(r.option_val)),
        ...(g.name === "shape" ? { icon: `shape-${String(r.option_val).toLowerCase()}` } : {}),
      }));
    if (!options.length) continue;
    groups.push({ key: supplierKey(g.name), supplierName: g.name, label: meta.label, display: meta.display, order: meta.order, options });
  }
  groups.sort((a, b) => a.order - b.order);

  const diameter = groups.find((g) => g.supplierName === "diameter");
  const visibleGroups = groups.filter((g) => g.supplierName !== "diameter");

  // details[1]: stock + ink combinations SinaLite lists as not printable (e.g. white ink on white stock).
  const optionIdOf = (name) => details[0].find((r) => r.name === name)?.option_id;
  const stockOptId = optionIdOf("stock");
  const colorOptId = optionIdOf("color");
  const blocked = [];
  for (const row of Array.isArray(details[1]) ? details[1] : []) {
    const pairs = [
      [row.pricing_product_option_entity_id_1, row.pricing_product_option_value_entity_id_1],
      [row.pricing_product_option_entity_id_2, row.pricing_product_option_value_entity_id_2],
    ];
    const stock = pairs.find(([o]) => o === stockOptId)?.[1];
    const color = pairs.find(([o]) => o === colorOptId)?.[1];
    if (stock !== undefined && color !== undefined) blocked.push({ stock: String(stock), color: String(color) });
  }

  // details[2]: material descriptions per stock value.
  const stockInfo = {};
  for (const row of Array.isArray(details[2]) ? details[2] : []) {
    const id = String(row.pricing_product_option_value_entity_id);
    (stockInfo[id] ||= {})[row.content_type] = row.content;
  }

  const model = {
    kind: "roll-label",
    groups: visibleGroups,
    diameter: diameter ? { key: diameter.key, label: "Diameter", options: diameter.options } : null,
    hasWidthLength: byName.has("width") && byName.has("length"),
    size: ROLL_LABEL_SIZE,
    blocked,
    stockInfo,
  };
  model.defaults = defaultRollLabelSelection(model);
  return model;
}

const groupByName = (model, name) => model.groups.find((g) => g.supplierName === name);
const optionById = (group, id) => group?.options.find((o) => o.id === String(id));

export function shapeValue(model, sel) {
  return optionById(groupByName(model, "shape"), sel?.shape)?.value || "";
}

export function isBlockedCombination(model, stockId, colorId) {
  return model.blocked.some((b) => b.stock === String(stockId) && b.color === String(colorId));
}

function defaultRollLabelSelection(model) {
  const sel = {};
  const prefer = {
    shape: (o) => o.value === "rectangle",
    qty: (o) => o.value === "500",
    foodlabel: (o) => o.value === "No",
  };
  for (const g of model.groups) {
    const choices = g.options.filter((o) => !o.placeholder);
    const pick = choices.find(prefer[g.supplierName] || (() => false)) || (g.supplierName === "foodcontact" ? g.options[0] : choices[0]) || g.options[0];
    if (pick) sel[g.key] = pick.id;
  }
  if (model.hasWidthLength) {
    sel.width = "2";
    sel.length = "3";
  }
  if (model.diameter) sel[model.diameter.key] = (model.diameter.options.find((o) => o.value === "2") || model.diameter.options[0]).id;
  // Never default to a blocked stock / ink pair.
  const stock = groupByName(model, "stock");
  const color = groupByName(model, "color");
  if (stock && color && isBlockedCombination(model, sel[stock.key], sel[color.key])) {
    const ok = color.options.find((o) => !isBlockedCombination(model, sel[stock.key], o.id));
    if (ok) sel[color.key] = ok.id;
  }
  return sel;
}

/** Parse a typed size: inches as a decimal or fraction ("2", "2.5", "2 1/2", "5/8"). */
export function parseInches(raw) {
  const s = String(raw ?? "").trim().replace(/["”]|in(ches)?$/gi, "").trim();
  if (!s) return NaN;
  let m = s.match(/^(\d+)\s+(\d+)\/(\d+)$/);
  if (m) return Number(m[1]) + Number(m[2]) / Number(m[3]);
  m = s.match(/^(\d+)\/(\d+)$/);
  if (m) return Number(m[1]) / Number(m[2]);
  return /^\d*\.?\d+$/.test(s) ? Number(s) : NaN;
}

const roundSize = (n) => Math.round(n * 1000) / 1000;

/** Dimensions in inches for the current selection: { shape, w, h } or null when invalid. */
export function rollLabelDimensions(model, sel) {
  const shape = shapeValue(model, sel);
  if (shape === "circle" && model.diameter) {
    const d = parseFloat(optionById(model.diameter, sel?.[model.diameter.key])?.value);
    return Number.isFinite(d) ? { shape, w: d, h: d } : null;
  }
  const w = parseInches(sel?.width);
  const h = shape === "square" ? w : parseInches(sel?.length);
  if (!Number.isFinite(w) || !Number.isFinite(h)) return null;
  return { shape, w: roundSize(w), h: roundSize(h) };
}

/**
 * Problems with a selection, as customer-facing messages keyed by field.
 * An empty object means the selection can be priced and ordered.
 * i18n (optional, display only): { t, label } from the product page, where t is the i18n function
 * (keys options.roll.*) and label(englishLabel) gives the display text of an option/group label
 * (lib/i18n/sinalite-glossary.js). Without it the messages are English (server callers).
 */
export function rollLabelIssues(model, sel, i18n = null) {
  const issues = {};
  const t = i18n?.t;
  const show = i18n?.label || ((s) => s);
  if (!model) return { _: t ? t("options.roll.stillLoading") : "Options are still loading." };
  for (const g of model.groups) {
    const opt = optionById(g, sel?.[g.key]);
    if (g.supplierName === "foodcontact") {
      const food = optionById(groupByName(model, "foodlabel"), sel?.foodlabel);
      if (food?.value === "Yes" && (!opt || opt.placeholder)) issues[g.key] = t ? t("options.roll.chooseFoodContact") : "Please choose the type of food contact.";
      continue;
    }
    if (!opt || opt.placeholder) {
      const shown = show(g.label);
      // English keeps the lower-cased label ("Please choose material."); a translated label stays as is.
      const label = (shown === g.label ? g.label.toLowerCase() : shown).replace(/\?$/, "");
      issues[g.key] = t ? t("options.roll.chooseGroup", { label }) : `Please choose ${label}.`;
    }
  }
  const shape = shapeValue(model, sel);
  if (shape === "circle" && model.diameter) {
    if (!optionById(model.diameter, sel?.[model.diameter.key])) issues.size = t ? t("options.roll.chooseDiameter") : "Please choose a diameter.";
  } else if (shape) {
    const { min, max } = model.size;
    const check = (field, label) => {
      const v = parseInches(sel?.[field]);
      const word = titleCase(label); // Size | Width | Height
      if (!Number.isFinite(v)) issues[field] = t ? t(`options.roll.enter${word}`) : `Enter the ${label} in inches.`;
      else if (v < min || v > max) issues[field] = t ? t(`options.roll.range${word}`, { min, max }) : `${word} must be between ${min}" and ${max}".`;
    };
    check("width", shape === "square" ? "size" : "width");
    if (shape !== "square") check("length", "height");
  }
  const stock = groupByName(model, "stock");
  const color = groupByName(model, "color");
  if (stock && color && isBlockedCombination(model, sel?.[stock.key], sel?.[color.key])) {
    const ink = optionById(color, sel[color.key])?.label;
    const stockLabel = optionById(stock, sel[stock.key])?.label;
    issues[color.key] = t ? t("options.roll.blockedInk", { ink: show(ink), stock: show(stockLabel) }) : `${ink} isn't available on ${stockLabel}.`;
  }
  return issues;
}

export function rollLabelQuantity(model, sel) {
  const q = optionById(groupByName(model, "qty"), sel?.qty);
  const n = parseInt(String(q?.value ?? "").replace(/,/g, ""), 10);
  return Number.isFinite(n) ? n : 0;
}

/**
 * The option map SinaLite expects (for both price requests and orders).
 * Only call with a selection that has no issues.
 */
export function rollLabelSupplierOptions(model, sel) {
  const out = {};
  const dims = rollLabelDimensions(model, sel);
  out.shape = shapeValue(model, sel);
  if (out.shape === "circle" && model.diameter) {
    out[model.diameter.key] = optionById(model.diameter, sel[model.diameter.key]).value;
  } else if (dims) {
    out.width = String(dims.w);
    out.length = String(dims.h);
  }
  for (const g of model.groups) {
    if (g.supplierName === "shape") continue;
    const opt = optionById(g, sel?.[g.key]);
    if (!opt || opt.placeholder) continue;
    out[g.key] = opt.value;
  }
  return out;
}

const fmtIn = (n) => `${roundSize(n)}"`;

/** Human-readable summary ("Shape: Rectangle | Size: 2" × 3" | ..."). */
export function rollLabelSummary(model, sel) {
  const parts = [];
  const dims = rollLabelDimensions(model, sel);
  for (const g of model.groups) {
    const opt = optionById(g, sel?.[g.key]);
    if (!opt || opt.placeholder) continue;
    parts.push(`${g.label.replace(/\?$/, "")}: ${opt.label}`);
    if (g.supplierName === "shape" && dims) {
      parts.push(dims.shape === "circle" ? `Diameter: ${fmtIn(dims.w)}` : `Size: ${fmtIn(dims.w)} × ${fmtIn(dims.h)}`);
    }
  }
  return parts.join(" | ");
}
