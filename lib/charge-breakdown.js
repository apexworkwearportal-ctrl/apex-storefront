// "What the customer was charged": each order line split into what the customer paid for (the
// apparel, the printing / decoration, the printing surcharge, setup ...) and the order's totals.
// These are SELL prices (what the customer was charged), never our costs. Pure (no database, no
// network), so checkout (lib/checkout-pricing.js), the admin route (app/api/admin/orders/charges)
// and tests/charge-breakdown.test.mjs use the same maths.
//
// Kept admin-only all the same (in the orderCosts record, never on the order document customers can
// read): the garment price per piece is a fixed multiple of the supplier's cost.
//
// Every line adds up to its charged total to the cent: what the parts don't cover (rounding of the
// price per piece) is a "rounding" part of its own, shown when it isn't 0.

// Never -0 (a difference of nothing shows as 0).
const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100 || 0;
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);

// The parts a line can have, in the order they're shown, with the admin's wording.
export const CHARGE_PARTS = [
  ["apparel", "Apparel (garments)"],
  ["printing", "Printing / decoration"],
  ["smallOrder", "Small-order print charge"],
  ["surcharge", "Printing surcharge"],
  ["sizeUpcharge", "Size upcharges (2XL+)"],
  ["locationUpcharge", "Print location upcharge"],
  ["item", "Item"],
  ["setup", "Setup"],
  ["priceChange", "Price since changed (estimate only)"],
  ["rounding", "Rounding (price per piece)"],
];

/** The line's parts with the rounding worked out so they add up to `total` exactly. */
function finish(line, parts, total) {
  const clean = {};
  for (const [k] of CHARGE_PARTS) if (k !== "rounding" && k !== "priceChange" && num(parts[k]) !== 0) clean[k] = round2(parts[k]);
  const covered = round2(Object.values(clean).reduce((a, b) => a + b, 0));
  const rounding = round2(round2(total) - covered);
  if (rounding !== 0) clean.rounding = rounding;
  const quantity = parseInt(line.quantity, 10) || 0;
  return { ...line, quantity, total: round2(total), unitPrice: quantity > 0 ? Math.round((round2(total) / quantity) * 10000) / 10000 : 0, parts: clean };
}

/**
 * An S&S apparel line, from the quote's own inputs (lib/ss-catalog.js ssChargeInputs):
 *   sizes                 [{ size, qty, garment }]  garment = the garment's price per piece (before the tier)
 *   discountPercent       the DTF volume tier (garment and print), 0 for screen / embroidery
 *   printPerGarment       DTF print per garment (flat per side, small-order markup included)
 *   smallOrderPerGarment  the part of printPerGarment that is the small-order markup (DTF, 1–9 pieces)
 *   surchargePerGarment   DTF oversize charge per garment (logos larger than the included area)
 *   oversize              [{ side, areaSqIn, extraSqIn, amount }] (the quote's)
 *   decoPerPiece          screen / embroidery charge per piece, all locations
 *   decoBasePerPiece      the same at the base size: embroidery at the minimum stitches (9,000); for
 *                         screen printing the same as decoPerPiece (no size surcharge, by design)
 *   setupFee, setupLabel  setup charged (screens / digitizing)
 *   total                 what the line was charged
 * Per size: price per piece = (garment + print) × (1 − tier) + surcharge + decoration (the quote's
 * formula, rounded to the cent per piece).
 */
export function ssChargeLine(p) {
  const d = num(p.discountPercent) / 100;
  const print = num(p.printPerGarment);
  const small = Math.min(num(p.smallOrderPerGarment), print);
  const deco = num(p.decoPerPiece);
  const decoBase = Math.min(num(p.decoBasePerPiece ?? deco), deco);
  const sur = num(p.surchargePerGarment);
  const parts = { apparel: 0, printing: 0, smallOrder: 0, surcharge: 0, setup: num(p.setupFee) };
  const sizes = [];
  const all = (Array.isArray(p.sizes) ? p.sizes : []).filter((s) => parseInt(s?.qty, 10) > 0);
  const lowest = all.length ? Math.min(...all.map((s) => num(s.garment))) : 0;
  for (const s of all) {
    const q = parseInt(s.qty, 10);
    const g = num(s.garment);
    const unit = round2((g + print) * (1 - d) + sur + deco);
    const apparel = round2(g * (1 - d));
    const smallPart = round2(small * (1 - d));
    const printing = round2((print - small) * (1 - d) + decoBase);
    const surcharge = round2(sur + (deco - decoBase));
    parts.apparel += apparel * q;
    parts.smallOrder += smallPart * q;
    parts.printing += printing * q;
    parts.surcharge += surcharge * q;
    sizes.push({ size: String(s.size).slice(0, 20), qty: q, unitPrice: unit, apparel, printing: round2(printing + smallPart), surcharge, lineTotal: round2(unit * q), sizeUpcharge: round2((g - lowest) * (1 - d)) });
  }
  const quantity = sizes.reduce((n, s) => n + s.qty, 0);
  const total = p.total !== undefined && p.total !== null ? num(p.total) : sizes.reduce((n, s) => n + s.lineTotal, 0) + parts.setup;
  const method = ["dtf", "screen", "embroidery"].includes(p.method) ? p.method : "dtf";
  return finish({
    name: String(p.name || "Apparel").slice(0, 120),
    kind: "apparel",
    method,
    quantity,
    sizes,
    discountPercent: num(p.discountPercent),
    setupLabel: String(p.setupLabel || "").slice(0, 120),
    surchargeNote: method === "dtf"
      ? (Array.isArray(p.oversize) && p.oversize.length ? `Oversize print: ${p.oversize.map((o) => `${o.side} ${o.areaSqIn} sq in (${o.extraSqIn} over)`).join(", ")}` : "")
      : method === "embroidery" && deco > decoBase ? "Embroidery above the base stitch count" : "",
  }, parts, total);
}

/**
 * An in-house apparel line (lib/apparel-pricing.js quoteInHouseApparel): the base price per piece
 * (garment and standard print together), the print location upcharge, size upcharges, the volume
 * tier, and setup.
 */
export function inHouseApparelChargeLine({ name, quantity, basePrice, locationUpcharge = 0, sizeUpcharges = 0, discountPercent = 0, setupFee = 0, setupLabel = "", total }) {
  const q = parseInt(quantity, 10) || 0;
  const k = 1 - num(discountPercent) / 100;
  return finish({ name: String(name || "Apparel").slice(0, 120), kind: "apparel", method: "in-house", quantity: q, discountPercent: num(discountPercent), setupLabel: String(setupLabel || "").slice(0, 120), note: "Base price includes the garment and the standard print" }, {
    apparel: num(basePrice) * k * q,
    locationUpcharge: num(locationUpcharge) * k * q,
    sizeUpcharge: num(sizeUpcharges) * k,
    setup: num(setupFee),
  }, total);
}

/** Any other line (print products): price per unit, line total, setup if any, and its options. */
export function simpleChargeLine({ name, kind = "print", quantity, total, setupFee = 0, options = [] }) {
  return finish({
    name: String(name || "Item").slice(0, 120),
    kind,
    quantity,
    options: (Array.isArray(options) ? options : []).slice(0, 20).map((o) => ({ label: String(o?.label || "").slice(0, 60), value: String(o?.value || "").slice(0, 120) })).filter((o) => o.label || o.value),
  }, { item: num(total) - num(setupFee), setup: num(setupFee) }, total);
}

/**
 * What checkout charged for an order line: its serverTotal (kept on every order line since checkout
 * started pricing on the server); price × quantity only for older orders without it. (The price is
 * kept to 4 decimals, so price × quantity can be a cent off the real charge.)
 */
export function chargedForLine(item) {
  const kept = item?.serverTotal;
  if (kept !== undefined && kept !== null && kept !== "" && Number.isFinite(Number(kept))) return round2(Number(kept));
  return round2((parseFloat(item?.price) || 0) * (parseInt(item?.quantity, 10) || 0));
}

/** An order item's options in plain words, from what the order stores (labels when it has them). */
export function itemOptions(item) {
  const out = [];
  const seen = new Set();
  const add = (label, value) => {
    const key = `${label}|${value}`;
    if (!value || seen.has(key)) return;
    seen.add(key);
    out.push({ label, value });
  };
  const named = item?.selectedOptions || item?.options || item?.optionLabels;
  if (Array.isArray(named)) for (const o of named) add(String(o?.group || o?.label || o?.name || ""), String(o?.value || o?.option || o?.name || ""));
  else if (named && typeof named === "object") for (const [k, v] of Object.entries(named)) add(k, typeof v === "object" ? String(v?.name || v?.label || v?.value || "") : String(v));
  if (!out.length && item?.selectedOptionMap && typeof item.selectedOptionMap === "object") {
    for (const [k, v] of Object.entries(item.selectedOptionMap)) add(k, String(v));
  }
  if (item?.color || item?.colorName) add("Colour", String(item.color || item.colorName));
  if (item?.decorationMethod) add("Decoration", String(item.decorationMethod));
  return out.slice(0, 20);
}

/**
 * The whole order: its lines and totals, with any difference shown, never hidden.
 *   lines   the charge lines above (this order's items, in order)
 *   totals  the order's totals { subtotal, discount, shipping, tax, grandTotal }
 * Returns { lines, totals, itemsTotal, subtotalDifference (lines vs subtotal), totalDifference
 * (subtotal − discount + shipping + tax vs grand total), parts (all lines' parts added up) }.
 */
export function orderChargeBreakdown({ lines = [], totals = {} } = {}) {
  const t = {
    subtotal: round2(num(totals.subtotal)),
    discount: round2(num(totals.discount)),
    shipping: round2(num(totals.shipping)),
    tax: round2(num(totals.tax)),
    grandTotal: round2(num(totals.grandTotal)),
  };
  const itemsTotal = round2(lines.reduce((n, l) => n + num(l.total), 0));
  const parts = {};
  for (const l of lines) for (const [k, v] of Object.entries(l.parts || {})) parts[k] = round2((parts[k] || 0) + v);
  return {
    lines,
    totals: t,
    itemsTotal,
    parts,
    subtotalDifference: round2(t.subtotal - itemsTotal),
    totalDifference: round2(t.grandTotal - (t.subtotal - t.discount + t.shipping + t.tax)),
  };
}
