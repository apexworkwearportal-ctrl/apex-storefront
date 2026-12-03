// Shared option model for print product pages (SinaLite and custom-print products).
// Pure functions only: safe to import on both server and client.
//
// Input: raw groups { [groupName]: [{ id, name, ...extra }] } in supplier order.
// Output: a view model that hides single-choice groups (while keeping them selected),
// orders groups Size → Paper/Sides → Finishing → Quantity → Turnaround, cleans
// supplier labels, picks cards vs dropdown, and applies per-product admin overrides.

export const GROUP_ORDER = ["size", "paper", "finishing", "quantity", "turnaround"];

const KIND_LABELS = {
  size: "Size",
  paper: "Paper",
  quantity: "Quantity",
  turnaround: "Production time",
};

const MAX_CARD_OPTIONS = 4;
const MAX_CARD_LABEL_LENGTH = 26;

/** Classify a supplier group name into one of GROUP_ORDER. */
export function classifyGroup(groupName) {
  const lower = String(groupName || "").toLowerCase();
  if (/\b(qty|quantity|copies|pieces|units)\b/.test(lower)) return "quantity";
  if (/turnaround|delivery|rush|business day|production time/.test(lower)) return "turnaround";
  if (/size|dimension/.test(lower)) return "size";
  if (/stock|paper|material|substrate|sides|pages|print mode|^mode$|colou?r|ink|cover/.test(lower)) return "paper";
  return "finishing";
}

/** Leading number of an option name ("1,000 copies" → 1000). Infinity when none. */
export function parseQuantity(name) {
  if (name === undefined || name === null) return Infinity;
  const match = String(name).replace(/,/g, "").match(/\d+(?:\.\d+)?/);
  return match ? parseFloat(match[0]) : Infinity;
}

/** Slowest business-day count in a turnaround label ("2 - 4 Business Days" → 4, "Next Business Day" → 1). */
export function parseTurnaroundDays(name) {
  const lower = String(name || "").toLowerCase();
  if (/next|same/.test(lower)) return /same/.test(lower) ? 0 : 1;
  const nums = (lower.match(/\d+/g) || []).map(Number);
  return nums.length ? Math.max(...nums) : Infinity;
}

function titleCaseGroup(groupName) {
  return String(groupName || "Options")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

/** Customer-facing label for a group. */
export function cleanGroupLabel(groupName, kind) {
  const lower = String(groupName || "").toLowerCase().trim();
  if (/corner/.test(lower)) return "Corners";
  if (kind === "size" && /^size$/.test(lower)) return KIND_LABELS.size;
  if (kind === "quantity") return KIND_LABELS.quantity;
  if (kind === "turnaround") return KIND_LABELS.turnaround;
  if (kind === "paper" && /^(stock|paper)$/.test(lower)) return KIND_LABELS.paper;
  return titleCaseGroup(groupName);
}

/** Customer-facing label for an option, removing supplier jargon. */
export function cleanOptionLabel(name, kind) {
  let label = String(name ?? "").replace(/\s+/g, " ").trim();
  if (!label) return label;

  if (kind === "quantity") {
    const qty = parseQuantity(label);
    if (Number.isFinite(qty) && /^\d[\d,]*(\.\d+)?$/.test(label)) return qty.toLocaleString("en-CA");
    return label;
  }

  if (kind === "size") {
    // 24 x 36 → 24" × 36"  (leave labels that already carry units alone)
    const m = label.match(/^(\d+(?:\.\d+)?)\s*[xX×]\s*(\d+(?:\.\d+)?)$/);
    if (m) return `${m[1]}" × ${m[2]}"`;
    return label;
  }

  if (kind === "turnaround") {
    return label.replace(/(\d+)\s*-\s*(\d+)/g, "$1–$2").replace(/business days?/i, (m) => m.toLowerCase());
  }

  if (/^(no|yes|none)$/i.test(label)) return label.charAt(0).toUpperCase() + label.slice(1).toLowerCase();

  // Colour codes: (4/0) one side, (4/4) both sides, (1/0) black one side, etc.
  const sides = sidesOf(label);
  if (sides) {
    const stock = stockPart(label);
    return stock ? `${stock}, ${SIDES_LABELS[sides]}` : SIDES_LABELS[sides];
  }

  return label.replace(/(\d+)\s*PT\b/gi, "$1pt");
}

export const SIDES_LABELS = { one: "Front Only", two: "Front & Back" };

/** "one" | "two" | null — how many sides an option prints. */
export function sidesOf(name) {
  const s = String(name || "").trim();
  if (/\(\s*\d\s*\/\s*[1-9]\s*\)|printed\s+2\s+sides|^2[\s-]*sided?$|^double[\s-]*sided$/i.test(s)) return "two";
  if (/\(\s*\d\s*\/\s*0\s*\)|printed\s+1\s+side|^1[\s-]*sided?$|^single[\s-]*sided$/i.test(s)) return "one";
  return null;
}

/** The stock/material part of a sides option ("14PT Printed 1 Side (4/0)" → "14pt"). */
function stockPart(name) {
  return String(name || "")
    .replace(/\(\s*\d\s*\/\s*\d\s*\)/g, "")
    .replace(/printed\s+[12]\s+sides?/gi, "")
    .replace(/^\s*[12][\s-]*sided?\s*$/i, "")
    .replace(/^\s*(single|double)[\s-]*sided\s*$/i, "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/(\d+)\s*PT\b/gi, "$1pt");
}

/**
 * Group-level label rules that need to see every option at once:
 *  - a sides group whose options differ only by sides → "Printing: Front Only / Front & Back"
 *  - a yes/no corners group → "Corners: Standard / Rounded"
 * Adds an `icon` hint for cards. Returns { groupLabel?, labels: { [id]: label }, icons: { [id]: icon } }.
 */
function groupLabelRules(groupName, kind, options) {
  const labels = {};
  const icons = {};
  let groupLabel;

  const sides = options.map((o) => sidesOf(o.name));
  if ((kind === "paper" || kind === "finishing") && options.length > 1 && sides.every(Boolean)) {
    const stocks = new Set(options.map((o) => stockPart(o.name).toLowerCase()));
    options.forEach((o, i) => { icons[o.id] = sides[i] === "two" ? "sides-two" : "sides-one"; });
    if (stocks.size === 1 && new Set(sides).size === options.length) {
      groupLabel = "Printing";
      options.forEach((o, i) => { labels[o.id] = SIDES_LABELS[sides[i]]; });
    }
  }

  if (/corner/i.test(groupName) && options.length === 2 && options.every((o) => /^(yes|no)$/i.test(String(o.name).trim()))) {
    groupLabel = "Corners";
    options.forEach((o) => {
      const rounded = /^yes$/i.test(String(o.name).trim());
      labels[o.id] = rounded ? "Rounded" : "Standard";
      icons[o.id] = rounded ? "corner-round" : "corner-square";
    });
  }

  return { groupLabel, labels, icons };
}

function pickAutomaticDefault(kind, options) {
  if (!options.length) return undefined;
  if (kind === "quantity") {
    return [...options].sort((a, b) => parseQuantity(a.name) - parseQuantity(b.name))[0];
  }
  if (kind === "turnaround") {
    // Slowest turnaround is the cheapest and the most likely to be available.
    return [...options].sort((a, b) => parseTurnaroundDays(b.name) - parseTurnaroundDays(a.name))[0];
  }
  return options[0];
}

function parseDimensions(name) {
  const m = String(name || "").match(/(\d+(?:\.\d+)?)\s*["”']?\s*[xX×]\s*(\d+(?:\.\d+)?)/);
  return m ? [parseFloat(m[1]), parseFloat(m[2])] : null;
}

function sortOptions(kind, options) {
  if (kind === "size" && options.every((o) => parseDimensions(o.name))) {
    return [...options].sort((a, b) => {
      const [aw, ah] = parseDimensions(a.name);
      const [bw, bh] = parseDimensions(b.name);
      return aw - bw || ah - bh;
    });
  }
  if (kind === "quantity") return [...options].sort((a, b) => parseQuantity(a.name) - parseQuantity(b.name));
  if (kind === "turnaround") return [...options].sort((a, b) => parseTurnaroundDays(a.name) - parseTurnaroundDays(b.name));
  return options;
}

/**
 * Build the option view model.
 * @param {Record<string, Array<{id:any,name:string}>>} rawGroups supplier groups, in supplier order
 * @param {object} [overrides] products/{id}.optionOverrides:
 *   { groups: { [groupName]: { hidden?, label?, defaultOptionId?, options?: { [optionId]: { hidden?, label?, recommended? } } } } }
 * @param {object} [opts] { cleanLabels = true, kindOf?: (groupName) => kind }
 * @returns {{ groups: Array, optionGroups: object, defaultSelections: object }}
 */
export function buildOptionModel(rawGroups, overrides = {}, opts = {}) {
  const { cleanLabels = true, kindOf = classifyGroup } = opts;
  const groupOverrides = overrides?.groups || {};
  const groups = [];

  Object.entries(rawGroups || {}).forEach(([groupName, rawOptions], supplierIndex) => {
    const kind = kindOf(groupName);
    const ov = groupOverrides[groupName] || {};
    const optionOv = ov.options || {};

    const normalized = (rawOptions || []).map((o) => ({ ...o, id: String(o.id) }));
    const rules = cleanLabels ? groupLabelRules(groupName, kind, normalized) : { labels: {}, icons: {} };

    const all = normalized.map((o) => {
      const id = o.id;
      const oov = optionOv[id] || {};
      const autoLabel = rules.labels[id] || (cleanLabels ? cleanOptionLabel(o.name, kind) : String(o.name));
      return {
        ...o,
        id,
        name: o.name,
        icon: rules.icons[id] || null,
        label: (oov.label && String(oov.label).trim()) || autoLabel,
        recommended: !!oov.recommended,
        hiddenByAdmin: !!oov.hidden,
      };
    });

    // Admin may hide options, but never every option in a group.
    let options = all.filter((o) => !o.hiddenByAdmin);
    if (!options.length) options = all;

    const overrideDefault = ov.defaultOptionId !== undefined && ov.defaultOptionId !== null && ov.defaultOptionId !== ""
      ? options.find((o) => o.id === String(ov.defaultOptionId))
      : undefined;
    // Automatic default is chosen from supplier order (SinaLite lists its standard size first).
    const defaultOption = overrideDefault || pickAutomaticDefault(kind, options);
    options = sortOptions(kind, options);

    const singleChoice = options.length <= 1;
    const longestLabel = Math.max(0, ...options.map((o) => o.label.length));
    const display = kind === "quantity" || options.length > MAX_CARD_OPTIONS || longestLabel > MAX_CARD_LABEL_LENGTH
      ? "dropdown"
      : "cards";

    groups.push({
      key: groupName,
      label: (ov.label && String(ov.label).trim()) || rules.groupLabel || (cleanLabels ? cleanGroupLabel(groupName, kind) : groupName),
      kind,
      display,
      visible: !singleChoice && !ov.hidden,
      hiddenReason: singleChoice ? "single-choice" : ov.hidden ? "admin" : null,
      defaultOptionId: defaultOption?.id,
      options: options.map(({ hiddenByAdmin, ...o }) => o),
      _supplierIndex: supplierIndex,
    });
  });

  groups.sort((a, b) => {
    const ka = GROUP_ORDER.indexOf(a.kind);
    const kb = GROUP_ORDER.indexOf(b.kind);
    return (ka === -1 ? 99 : ka) - (kb === -1 ? 99 : kb) || a._supplierIndex - b._supplierIndex;
  });
  groups.forEach((g) => delete g._supplierIndex);

  const optionGroups = {};
  const defaultSelections = {};
  for (const g of groups) {
    optionGroups[g.key] = g.options;
    if (g.defaultOptionId !== undefined) defaultSelections[g.key] = g.defaultOptionId;
  }
  return { groups, optionGroups, defaultSelections };
}

/** Find the quantity group key in a model (or undefined). */
export function findGroupKey(model, kind) {
  return model?.groups?.find((g) => g.kind === kind)?.key;
}

/** Quantity number for a selection, using the model's quantity group. */
export function selectedQuantity(model, selection) {
  const key = findGroupKey(model, "quantity");
  if (!key) return 1;
  const opt = model.optionGroups[key]?.find((o) => o.id === String(selection?.[key]));
  const qty = opt ? (Number(opt.value) || parseQuantity(opt.name)) : NaN;
  return Number.isFinite(qty) && qty > 0 ? qty : 1;
}

/**
 * Check that a list of option ids holds exactly one option for every group of the model.
 * Returns { ok, selection, missing, unknown, duplicated }.
 */
export function validateOptionIds(model, optionIds) {
  const idToGroup = new Map();
  for (const g of model.groups) for (const o of g.options) idToGroup.set(String(o.id), g.key);
  const selection = {};
  const unknown = [];
  const duplicated = [];
  for (const raw of optionIds || []) {
    const id = String(raw);
    const group = idToGroup.get(id);
    if (!group) { unknown.push(id); continue; }
    if (selection[group] !== undefined && selection[group] !== id) duplicated.push(group);
    selection[group] = id;
  }
  const missing = model.groups.map((g) => g.key).filter((k) => selection[k] === undefined);
  return { ok: !missing.length && !unknown.length && !duplicated.length, selection, missing, unknown, duplicated };
}

/** Validate an admin optionOverrides object; returns a cleaned copy (drops empty entries). */
export function sanitizeOverrides(input) {
  const out = { groups: {} };
  for (const [groupName, g] of Object.entries(input?.groups || {})) {
    const clean = {};
    if (g?.hidden) clean.hidden = true;
    if (g?.label && String(g.label).trim()) clean.label = String(g.label).trim().slice(0, 60);
    if (g?.defaultOptionId !== undefined && g.defaultOptionId !== null && g.defaultOptionId !== "") clean.defaultOptionId = String(g.defaultOptionId);
    const options = {};
    for (const [optId, o] of Object.entries(g?.options || {})) {
      const co = {};
      if (o?.hidden) co.hidden = true;
      if (o?.recommended) co.recommended = true;
      if (o?.label && String(o.label).trim()) co.label = String(o.label).trim().slice(0, 60);
      if (Object.keys(co).length) options[String(optId)] = co;
    }
    if (Object.keys(options).length) clean.options = options;
    if (Object.keys(clean).length) out.groups[groupName] = clean;
  }
  return out;
}
