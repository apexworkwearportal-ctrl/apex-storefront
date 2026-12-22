// Decoration methods for S&S apparel: DTF, screen printing and embroidery.
// Pure (no database): used by the quote (lib/ss-catalog.js quoteSsItem), the Merchant feed and admin.
//
// Prices are cost × markup from fixed tables (S&S Catalog → Decoration pricing). The garment still gets
// the S&S volume tier discount; screen-print and embroidery charges never do (they have their own
// quantity tiers in these tables). Setup is charged once per order line, per decorated location:
// embroidery = setup fee × locations (a beanie embroidered front and back pays it twice); screen
// print = fee per screen × ink colours added up over the locations.
import { taxonomyKey } from "./apparel-taxonomy.js"; // relative: also loaded by node --test

export const DECORATION_METHODS = [
  { id: "dtf", label: "DTF print", short: "DTF" },
  { id: "screen", label: "Screen printing", short: "Screen print" },
  { id: "embroidery", label: "Embroidery", short: "Embroidery" },
];
export const METHOD_IDS = DECORATION_METHODS.map((m) => m.id);
// Display labels in French (customer pages only; stored order data, the feed and admin keep English).
const METHOD_LABELS_FR = { dtf: "Impression DTF", screen: "Sérigraphie", embroidery: "Broderie" };
const isFrench = (lang) => /^fr/i.test(String(lang || ""));
export const methodLabel = (id, lang = "en") => (isFrench(lang)
  ? METHOD_LABELS_FR[id] || METHOD_LABELS_FR.dtf
  : DECORATION_METHODS.find((m) => m.id === id)?.label || "DTF print");

const ALL_ON = { dtf: true, screen: true, embroidery: true };
const EMBROIDERY_ONLY = { dtf: false, screen: false, embroidery: true };

// Category defaults (taxonomy key → methods). Most specific key wins (top/sub/leaf → top/sub → top).
// Hats and toques (beanies) are embroidery only.
export const DEFAULT_CATEGORY_METHODS = {
  headwear: EMBROIDERY_ONLY,
};

// Screen printing: cost per piece by quantity and number of ink colours (1-4), per printed location.
// Quantities under the minimum (25) are not sold.
export const DEFAULT_SCREEN_PRINT = {
  setupPerScreen: 40,
  minQty: 25,
  maxColors: 4,
  markup: 2,
  tiers: [
    { minQty: 25, costs: [1.75, 2.25, 2.70, 3.00] },
    { minQty: 51, costs: [1.50, 2.05, 2.45, 2.50] },
    { minQty: 100, costs: [1.25, 1.00, 1.80, 2.05] },
    { minQty: 251, costs: [1.15, 1.35, 1.55, 1.75] },
    { minQty: 500, costs: [1.05, 1.25, 1.45, 1.50] },
    { minQty: 1000, costs: [0.95, 1.15, 1.35, 1.55] },
    { minQty: 2501, costs: [0.85, 0.95, 1.05, 1.15] },
    { minQty: 5001, costs: [0.80, 0.85, 0.90, 0.95] },
  ],
};

// Embroidery: cost per piece by stitch count (rows) and quantity (columns), per embroidered location.
// Stitches are estimated from the logo size: ~1,200 stitches per square inch at 60% coverage.
// A logo is never charged for fewer than minStitches (9,000): the "from" prices on the home and
// product pages are for a 9,000-stitch logo, so a smaller logo can't come out cheaper than that.
export const DEFAULT_EMBROIDERY = {
  setupFee: 50,
  minQty: 10,
  markup: 2,
  stitchesPerSqIn: 1200,
  minStitches: 9000,
  qtyBreaks: [1, 11, 51, 101, 251],
  contactFromQty: 500,
  rows: [
    { maxStitches: 3000, costs: [5.30, 3.30, 3.00, 2.70, 2.30] },
    { maxStitches: 5000, costs: [5.65, 3.55, 3.25, 2.95, 2.75] },
    { maxStitches: 7000, costs: [6.15, 3.80, 3.50, 3.20, 3.00] },
    { maxStitches: 9000, costs: [6.65, 4.05, 3.75, 3.45, 3.25] },
    { maxStitches: 10000, costs: [7.15, 4.30, 4.00, 3.70, 3.50] },
    { maxStitches: 11000, costs: [7.45, 4.55, 4.25, 3.95, 3.75] },
    { maxStitches: 12000, costs: [7.75, 4.80, 4.50, 4.20, 4.00] },
    { maxStitches: 13000, costs: [8.05, 5.05, 4.75, 4.45, 4.25] },
    { maxStitches: 14000, costs: [8.35, 5.30, 5.00, 4.70, 4.50] },
  ],
  extraPer1000: 0.30, // above the last row, per 1,000 stitches (cost)
};

const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
const num = (v, min, max, fallback) => {
  const n = Number(v);
  return Number.isFinite(n) && n >= min && n <= max ? n : fallback;
};
const costList = (list, len, fallback) => Array.from({ length: len }, (_, i) => round2(num(list?.[i], 0, 1000, fallback[i] ?? 0)));

export function cleanScreenPrint(v = {}) {
  const d = DEFAULT_SCREEN_PRINT;
  const tiers = (Array.isArray(v.tiers) && v.tiers.length ? v.tiers : d.tiers)
    .map((t, i) => ({ minQty: Math.round(num(t?.minQty, 1, 1e6, d.tiers[i]?.minQty || 1)), costs: costList(t?.costs, 4, d.tiers[i]?.costs || d.tiers.at(-1).costs) }))
    .sort((a, b) => a.minQty - b.minQty)
    .slice(0, 20);
  return {
    setupPerScreen: round2(num(v.setupPerScreen, 0, 1000, d.setupPerScreen)),
    minQty: Math.round(num(v.minQty, 1, 10000, d.minQty)),
    maxColors: 4,
    markup: num(v.markup, 1, 20, d.markup),
    tiers,
  };
}

export function cleanEmbroidery(v = {}) {
  const d = DEFAULT_EMBROIDERY;
  const qtyBreaks = costList(Array.isArray(v.qtyBreaks) && v.qtyBreaks.length === d.qtyBreaks.length ? v.qtyBreaks : d.qtyBreaks, d.qtyBreaks.length, d.qtyBreaks).map((n) => Math.max(1, Math.round(n)));
  const rows = (Array.isArray(v.rows) && v.rows.length ? v.rows : d.rows)
    .map((r, i) => ({ maxStitches: Math.round(num(r?.maxStitches, 1, 1e6, d.rows[i]?.maxStitches || 1000)), costs: costList(r?.costs, d.qtyBreaks.length, d.rows[i]?.costs || d.rows.at(-1).costs) }))
    .sort((a, b) => a.maxStitches - b.maxStitches)
    .slice(0, 30);
  return {
    setupFee: round2(num(v.setupFee, 0, 1000, d.setupFee)),
    minQty: Math.round(num(v.minQty, 1, 10000, d.minQty)),
    markup: num(v.markup, 1, 20, d.markup),
    stitchesPerSqIn: Math.round(num(v.stitchesPerSqIn, 100, 10000, d.stitchesPerSqIn)),
    minStitches: Math.round(num(v.minStitches, 0, 100000, d.minStitches)),
    qtyBreaks,
    contactFromQty: Math.round(num(v.contactFromQty, 1, 1e6, d.contactFromQty)),
    rows,
    extraPer1000: round2(num(v.extraPer1000, 0, 100, d.extraPer1000)),
  };
}

export function cleanMethods(v) {
  if (!v || typeof v !== "object") return null;
  const out = Object.fromEntries(METHOD_IDS.map((id) => [id, v[id] === true]));
  return METHOD_IDS.some((id) => out[id]) ? out : null; // at least one method, or "not set"
}

export function cleanCategoryMethods(map) {
  const out = {};
  for (const [key, v] of Object.entries(map && typeof map === "object" ? map : {})) {
    const k = String(key).slice(0, 120);
    const m = cleanMethods(v);
    if (k && m) out[k] = m;
  }
  return out;
}

/**
 * Methods a product offers: its own ticks, else its category's (most specific first), else all three.
 * (A product's embroiderySetupFee is now only its own setup fee per location, not a method switch.)
 */
export function methodsFor(product, paths, categoryMethods) {
  const own = cleanMethods(product?.decorationMethods);
  if (own) return { methods: own, source: "product" };
  const map = { ...DEFAULT_CATEGORY_METHODS, ...(categoryMethods || {}) };
  for (const p of paths || []) {
    if (!p) continue;
    for (const key of [taxonomyKey(p), taxonomyKey({ top: p.top, sub: p.sub }), p.top]) {
      if (key && map[key]) return { methods: { ...map[key] }, source: `category:${key}` };
    }
  }
  return { methods: { ...ALL_ON }, source: "default" };
}

export const methodList = (methods) => METHOD_IDS.filter((id) => methods?.[id]);

/** Estimated stitches for a logo: area × stitches per sq in (rounded to the nearest 100). */
export function estimateStitches(widthIn, heightIn, cfg = DEFAULT_EMBROIDERY) {
  const area = Math.max(0, Number(widthIn) || 0) * Math.max(0, Number(heightIn) || 0);
  return Math.max(100, Math.round((area * cfg.stitchesPerSqIn) / 100) * 100);
}

/** Stitches a logo is charged for: the estimate, but never below the minimum (9,000 by default). */
export const chargedStitches = (stitches, cfg = DEFAULT_EMBROIDERY) => Math.max(Number(stitches) || 0, Number(cfg?.minStitches) || 0);

const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

// French: 0 and 1 are singular ("1 emplacement", "2 emplacements").
const pluralFr = (n, word) => `${n} ${word}${n > 1 ? "s" : ""}`;

/**
 * Embroidery setup, as the customer sees it: "2 locations × $50.00".
 * lang "fr-CA": "2 emplacements × $50.00" (display only; orders store the English label).
 */
export const embroiderySetupLabel = (locations, fee, lang = "en") => (isFrench(lang)
  ? `${pluralFr(locations, "emplacement")} × $${Number(fee).toFixed(2)}`
  : `${plural(locations, "location")} × $${Number(fee).toFixed(2)}`);

/** Screen print setup: "3 screens × $40.00", or "2 locations, 6 screens × $40.00" (lang as above). */
export const screenSetupLabel = (locations, screens, fee, lang = "en") => (isFrench(lang)
  ? `${locations > 1 ? `${pluralFr(locations, "emplacement")}, ` : ""}${pluralFr(screens, "écran")} × $${Number(fee).toFixed(2)}`
  : `${locations > 1 ? `${plural(locations, "location")}, ` : ""}${plural(screens, "screen")} × $${Number(fee).toFixed(2)}`);

const tierIndex = (breaks, qty) => {
  let idx = -1;
  breaks.forEach((b, i) => { if (qty >= b) idx = i; });
  return idx;
};

/** Screen print per-piece cost for one location. */
export function screenCostPerPiece(cfg, qty, colors) {
  const tier = [...cfg.tiers].reverse().find((t) => qty >= t.minQty);
  if (!tier) return null;
  const c = Math.min(Math.max(parseInt(colors, 10) || 1, 1), cfg.maxColors);
  return tier.costs[c - 1];
}

/** Embroidery per-piece cost for one location. null = "contact us". */
export function embroideryCostPerPiece(cfg, qty, stitches) {
  if (qty >= cfg.contactFromQty) return null;
  const col = Math.max(0, tierIndex(cfg.qtyBreaks, qty));
  const row = cfg.rows.find((r) => stitches <= r.maxStitches);
  if (row) return row.costs[col];
  const last = cfg.rows.at(-1);
  const extraThousands = Math.ceil((stitches - last.maxStitches) / 1000);
  return round2(last.costs[col] + extraThousands * cfg.extraPer1000);
}

/** Logos grouped per printed side: [{ side, widthIn, heightIn, colors }] (largest logo per side). */
function sidesOf(logos) {
  const bySide = new Map();
  for (const l of logos || []) {
    const side = String(l?.side || "front").slice(0, 20);
    const w = Math.min(Math.max(Number(l?.widthIn) || 0, 0), 16);
    const h = Math.min(Math.max(Number(l?.heightIn) || 0, 0), 20);
    const colors = Math.min(Math.max(parseInt(l?.colors, 10) || 1, 1), 4);
    const cur = bySide.get(side);
    // Several logos on one side: combined area, the most ink colours.
    bySide.set(side, cur
      ? { side, area: cur.area + w * h, widthIn: Math.max(cur.widthIn, w), heightIn: Math.max(cur.heightIn, h), colors: Math.max(cur.colors, colors) }
      : { side, area: w * h, widthIn: w, heightIn: h, colors });
  }
  // No logo placed yet: a typical left-chest / cap logo (3.5" × 2", 1 colour).
  if (!bySide.size) bySide.set("front", { side: "front", area: 7, widthIn: 3.5, heightIn: 2, colors: 1 });
  return [...bySide.values()];
}

/**
 * Screen print or embroidery charges for an order line.
 * Returns { perPiece (price, not discounted), setup (price), locations: [...], minQty, contactUs }.
 */
export function decorationCharges(method, logos, qty, { screen, embroidery }) {
  if (method === "screen") {
    const cfg = cleanScreenPrint(screen);
    const locations = sidesOf(logos).map((s) => {
      const cost = screenCostPerPiece(cfg, Math.max(qty, cfg.minQty), s.colors);
      return { side: s.side, colors: s.colors, screens: s.colors, perPiece: round2((cost || 0) * cfg.markup) };
    });
    const screens = locations.reduce((n, l) => n + l.screens, 0);
    return {
      method,
      minQty: cfg.minQty,
      perPiece: round2(locations.reduce((n, l) => n + l.perPiece, 0)),
      setup: round2(screens * cfg.setupPerScreen),
      setupLabel: screenSetupLabel(locations.length, screens, cfg.setupPerScreen),
      locations,
      contactUs: false,
    };
  }
  if (method === "embroidery") {
    const cfg = cleanEmbroidery(embroidery);
    let contactUs = false;
    const locations = sidesOf(logos).map((s) => {
      // Stitches from the logo area (a side's logos combined).
      const stitches = Math.max(100, Math.round((s.area * cfg.stitchesPerSqIn) / 100) * 100);
      // A small logo is charged as the minimum (9,000 stitches), never less.
      const charged = chargedStitches(stitches, cfg);
      const cost = embroideryCostPerPiece(cfg, Math.max(qty, cfg.minQty), charged);
      if (cost === null) contactUs = true;
      // The price band the charged stitches fall in: everything up to this many stitches costs the same.
      const band = cfg.rows.find((r) => charged <= r.maxStitches);
      const stitchBand = band ? band.maxStitches : Math.ceil(charged / 1000) * 1000;
      return { side: s.side, stitches, chargedStitches: charged, stitchBand, areaSqIn: round2(s.area), perPiece: round2((cost || 0) * cfg.markup) };
    });
    return {
      method,
      minQty: cfg.minQty,
      perPiece: round2(locations.reduce((n, l) => n + l.perPiece, 0)),
      setup: round2(locations.length * cfg.setupFee),
      setupLabel: embroiderySetupLabel(locations.length, cfg.setupFee),
      locations,
      contactUs,
      contactFromQty: cfg.contactFromQty,
    };
  }
  return null;
}
