// S&S products: import mapping, customer-safe projection, and pricing (server only).
//
// Pricing rules (set by Apex):
//   garment price = 2 × S&S cost (the account's customerPrice), per colour and size
//   + decoration  = print cost per square inch × markup, per garment, for printed methods
//                   (screen print, DTF, vinyl). Embroidery uses the product's setup fee instead.
//                   Defaults: $0.017/sq in × 2 = $0.034 (front and back). Small orders (1–5 pieces)
//                   use × 3 on the front and × 4 on the back. All editable in S&S Catalog →
//                   Volume pricing (settings.printPricing).
// The decoration rate and the S&S cost are never sent to the browser: customers only receive
// final prices from /api/apparel/ss (garment prices) and /api/apparel/ss/quote (totals).
//
// Volume tiers: a % off the whole per-garment price by order quantity — the global S&S tiers
// (S&S Catalog → Settings) or the product's own (tierMode "custom" / "none").
import { getSsCategories, getSsStyles, getSsStyleProducts, getSsSpecs, ssImageUrl } from "@/lib/ss-api";
import { apparelCategoryPaths, classifySsStyle, isTaxonomyPath, normalizeTaxonomyPath, taxonomyCategoryName, taxonomyLabel } from "@/lib/apparel-taxonomy";
import { resolveProductPrintCalibration } from "@/lib/apparel-print-templates";
import { merchantAttributes, ssSeoFields } from "@/lib/apparel-seo";
import { sortSizes } from "@/lib/size-order";
import { chargedStitches, cleanEmbroidery, cleanScreenPrint, decorationCharges, embroideryCostPerPiece, embroiderySetupLabel, methodLabel, methodList, methodsFor, METHOD_IDS } from "@/lib/decoration-pricing";

// Logo used for "from" prices when a product is embroidery or screen print only (3.5" × 2", 1 colour).
export const STANDARD_DECORATION_LOGO = { side: "front", widthIn: 3.5, heightIn: 2, colors: 1 };

/** Decoration methods this product offers, in order (first = the one "from" prices use). */
export function ssMethodsFor(product, settings) {
  return methodList(methodsFor(product, apparelCategoryPaths(product), settings?.decorationCategoryMethods).methods);
}

export const SS_MARKUP_MULTIPLIER = 2;
// Print pricing: every printed side is a flat charge for a standard print area (10" × 10"),
// priced as that many square inches × cost × the side's markup. The front print is always included
// in the price shown; each further side (back, sleeve…) adds its own charge. A side whose logos
// cover more than the standard area adds an oversize surcharge per extra square inch, which volume
// discounts don't reduce.
export const DEFAULT_PRINT_PRICING = {
  costPerSqIn: 0.017, // what a printed square inch costs Apex
  frontMarkup: 2,
  backMarkup: 2,
  smallOrderMaxQty: 5, // orders of 1..this many pieces use the small-order markups (0 = off)
  smallOrderFrontMarkup: 3,
  smallOrderBackMarkup: 4.5,
  includedSqIn: 100, // standard print area per side, no surcharge up to this (10" × 10")
  oversizeRatePerSqIn: 0.04, // surcharge per square inch above the standard area, per garment
};
const MAX_LOGO_SIDE_IN = 20;
export const MAX_LOGOS = 12; // logos per order, all sides together (the customizer has the same limit)
const MAX_QTY_PER_SIZE = 10000;

const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
const decodeEntities = (s) => String(s || "")
  .replace(/&trade;/gi, "™").replace(/&reg;/gi, "®").replace(/&amp;/gi, "&")
  .replace(/&quot;/gi, "\"").replace(/&#39;|&apos;/gi, "'").replace(/&nbsp;/gi, " ");
// S&S descriptions are HTML (often <ul><li> lists); the apparel page shows plain text with line breaks.
const htmlToText = (s) => decodeEntities(String(s || "")
  .replace(/<li[^>]*>/gi, "\n• ")
  .replace(/<\/(p|div|ul|ol|h\d)>|<br\s*\/?>/gi, "\n")
  .replace(/<[^>]+>/g, ""))
  .split("\n").map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean).join("\n");
const stripHtml = (s) => decodeEntities(String(s || "").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();

export const ssPriceFromCost = (cost) => round2(Number(cost) * SS_MARKUP_MULTIPLIER);
export const ssProductId = (styleId) => `ss-${parseInt(styleId, 10)}`;

/** Find a style by id in the cached style list. */
export async function findSsStyle(styleId) {
  const id = parseInt(styleId, 10);
  return (await getSsStyles()).find((s) => Number(s.styleID) === id) || null;
}

function sizeChartFromSpecs(specs, sizeOrder) {
  if (!Array.isArray(specs) || !specs.length) return null;
  const columns = [];
  const rowsBySize = new Map();
  for (const s of specs) {
    const name = String(s.specName || "").trim();
    const size = String(s.sizeName || "").trim();
    if (!name || !size) continue;
    if (!columns.includes(name)) columns.push(name);
    if (!rowsBySize.has(size)) rowsBySize.set(size, { size });
    rowsBySize.get(size)[name] = String(s.value ?? "").trim();
  }
  if (!columns.length) return null;
  const order = (size) => sizeOrder.get(size) ?? 999;
  const tableData = [...rowsBySize.values()].sort((a, b) => order(a.size) - order(b.size));
  return { type: "table", url: "", columns, tableData };
}

// Typos in S&S's own spec data, corrected when the chart is shown (so a refresh from S&S can't bring
// them back). Only the exact wrong value is replaced: if S&S fixes theirs, the entry does nothing.
const SIZE_CHART_FIXES = {
  11682: [{ size: "2XL", wrong: "389 1/2", right: "39 1/2" }], // Champion S450, sleeve
  13223: [{ size: "M", wrong: "35 /12", right: "35 1/2" }], // Devon & Jones DG792, sleeve
  13189: [{ size: "4XL", wrong: "22 3/47", right: "23 3/4" }], // CORE365 CE10, sleeve
  13858: [{ size: "L", wrong: "2", right: "29" }], // Team 365 TT31, body length
  13902: [{ size: "S", wrong: "45", right: "25" }], // Team 365 TT51LW, body length
};

export function correctSizeChart(sizeChart, ssStyleId) {
  const fixes = SIZE_CHART_FIXES[ssStyleId];
  if (!fixes || !Array.isArray(sizeChart?.tableData)) return sizeChart || null;
  const fix = (size, value) => fixes.find((f) => f.size === size && f.wrong === value)?.right ?? value;
  return {
    ...sizeChart,
    tableData: sizeChart.tableData.map((row) =>
      Object.fromEntries(Object.entries(row).map(([k, v]) => [k, k === "size" ? v : fix(row.size, v)]))),
  };
}

const toCdn = (url) => String(url || "").replace(/^https?:\/\/www\.ssactivewear\.com\//i, "https://cdn.ssactivewear.com/");

/**
 * Build the stored product from S&S data. Costs are kept on the stored document (admin only)
 * and stripped by toPublicSsProduct().
 *   tagNames: names of the style's S&S categories (used to place it in the category tree)
 */
export function buildSsProduct({ style, skus, specs, tagNames = [], existing = null }) {
  const sizeMeta = new Map(); // sizeName -> sizeOrder
  const colors = new Map();
  let fabricContent = "";
  let countryOfOrigin = "";
  const weightsLb = []; // S&S unitWeight (lb) of every size, for the Google shipping weight
  for (const sku of skus) {
    const lb = Number(sku.unitWeight);
    if (Number.isFinite(lb) && lb > 0 && lb < 100) weightsLb.push(lb);
    const colorName = String(sku.colorName || "").trim();
    const sizeName = String(sku.sizeName || "").trim();
    const cost = Number(sku.customerPrice);
    if (!colorName || !sizeName || !Number.isFinite(cost) || cost <= 0) continue;
    const order = Number(sku.sizeOrder);
    if (!sizeMeta.has(sizeName)) sizeMeta.set(sizeName, Number.isFinite(order) ? order : 999);
    if (!fabricContent && sku.fabricContent) fabricContent = decodeEntities(sku.fabricContent).trim();
    if (!countryOfOrigin && sku.countryOfOrigin) countryOfOrigin = String(sku.countryOfOrigin).trim();
    if (!colors.has(colorName)) {
      colors.set(colorName, {
        name: colorName,
        hex: sku.color1 || "#CCCCCC",
        hex2: sku.color2 || "",
        family: sku.colorFamily || "",
        swatch: ssImageUrl(sku.colorSwatchImage, "fm"),
        // Flat garment photos: what the product designer shows and prints on.
        views: {
          front: { image: ssImageUrl(sku.colorFrontImage) || ssImageUrl(sku.colorOnModelFrontImage) },
          back: { image: ssImageUrl(sku.colorBackImage) || ssImageUrl(sku.colorOnModelBackImage) },
          side: { image: ssImageUrl(sku.colorSideImage) },
        },
        // On-model photo (shop card / link preview only).
        modelImage: ssImageUrl(sku.colorOnModelFrontImage),
        sizes: {},
      });
    }
    colors.get(colorName).sizes[sizeName] = {
      sku: String(sku.sku || ""),
      skuId: sku.skuID_Master ?? null,
      gtin: String(sku.gtin || "").replace(/\D/g, "") || null,
      cost: round2(cost),
      qty: Number.isFinite(Number(sku.qty)) ? Number(sku.qty) : null,
    };
  }

  const sizes = sortSizes([...sizeMeta.entries()].map(([name, order]) => ({ name, order })));
  const colorList = [...colors.values()].sort((a, b) => a.name.localeCompare(b.name));
  const costs = colorList.flatMap((c) => Object.values(c.sizes).map((s) => s.cost));
  const minCost = costs.length ? Math.min(...costs) : 0;
  const now = new Date().toISOString();
  // One shipping weight per style: the middle size's S&S unit weight, in kg.
  weightsLb.sort((a, b) => a - b);
  const shippingWeightKg = weightsLb.length ? Math.max(0.05, Math.round(weightsLb[Math.floor(weightsLb.length / 2)] * 0.45359237 * 100) / 100) : null;

  const brand = decodeEntities(style.brandName || "").trim();
  const styleName = decodeEntities(style.styleName || "").trim();
  const title = stripHtml(style.title || "");
  const name = [brand, styleName, title].filter(Boolean).join(" ");
  const firstFront = colorList.find((c) => c.views.front.image)?.views.front.image || "";
  const styleImage = ssImageUrl(style.styleImage); // S&S's main style photo (usually on a model)
  const firstModel = colorList.find((c) => c.modelImage)?.modelImage || "";

  // Category: from S&S data, unless the admin picked one for this product.
  const auto = classifySsStyle(style, tagNames);
  const override = normalizeTaxonomyPath(existing?.categoryOverride);
  const categoryPaths = override ? [override] : auto.paths;
  const primary = categoryPaths[0];

  return {
    id: ssProductId(style.styleID),
    source: "ss",
    supplier: "S&S Activewear Canada",
    isApparel: true,
    // Admin edits survive a refresh from S&S.
    isVisible: existing ? existing.isVisible !== false : true,
    name: existing?.nameOverride || name,
    nameOverride: existing?.nameOverride || "",
    sku: `SS-${style.partNumber || style.styleID}`,
    brandName: brand,
    styleName,
    title,
    ssStyleId: Number(style.styleID),
    ssPartNumber: String(style.partNumber || ""),
    ssBaseCategory: style.baseCategory || "",
    ssTags: tagNames.slice(0, 80),
    ssFeatures: htmlToText(style.description),
    fabricContent,
    countryOfOrigin,
    shippingWeightKg,
    description: stripHtml(style.description || "") || title,
    // Category tree (lib/apparel-taxonomy.js)
    categoryPaths,
    categoryAuto: auto.paths,
    categoryOverride: existing?.categoryOverride || null,
    audience: auto.audience,
    categoryId: primary?.top || "",
    subcategoryId: primary?.sub || "",
    category: taxonomyCategoryName(primary) || "Custom Apparel",
    images: [styleImage, firstFront].filter(Boolean),
    heroImage: styleImage || firstModel || firstFront,
    fit: "",
    sizes,
    colors: colorList,
    sizeChart: sizeChartFromSpecs(specs, sizeMeta),
    printLocations: [
      { id: "front", label: "Front", priceUpcharge: 0, sides: ["front"] },
      { id: "back", label: "Back", priceUpcharge: 0, sides: ["back"] },
      { id: "front_back", label: "Front + Back", priceUpcharge: 0, sides: ["front", "back"] },
    ],
    garmentViews: {
      front: { image: firstFront },
      back: { image: colorList.find((c) => c.views.back.image)?.views.back.image || "" },
    },
    // Admin settings kept across refreshes
    printOverrides: existing?.printOverrides || null,
    tierMode: existing?.tierMode || "global",
    customTiers: existing?.customTiers || [],
    seo: existing?.seo || {},
    // "Your Logo Here" hero made with the local mockup tool ({ url, color }), kept across refreshes.
    logoMockup: existing?.logoMockup || null,
    // null = use the global default (S&S Catalog → Ordering settings).
    minimumOrderQuantity: existing?.minimumOrderQuantity ?? null,
    embroiderySetupFee: existing?.embroiderySetupFee ?? 0,
    pricing: { startingPrice: ssPriceFromCost(minCost), basePrice: ssPriceFromCost(minCost), minCost },
    basePrice: ssPriceFromCost(minCost),
    importedAt: existing?.importedAt || now,
    lastSyncedAt: now,
    updatedAt: now,
  };
}

/** Fetch everything for one style from S&S and build the product. */
export async function importSsStyle(styleId, opts = {}) {
  const style = await findSsStyle(styleId);
  if (!style) throw Object.assign(new Error(`S&S style ${styleId} was not found.`), { status: 404 });
  const [skus, specs, categories] = await Promise.all([
    getSsStyleProducts(style.styleID),
    getSsSpecs(style.styleID).catch(() => []),
    getSsCategories().catch(() => []),
  ]);
  if (!skus.length) throw Object.assign(new Error(`S&S has no sizes or colours for style ${styleId}.`), { status: 404 });
  const byId = new Map(categories.map((c) => [String(c.categoryID), c.name]));
  const tagNames = String(style.categories || "").split(",").map((id) => byId.get(id.trim())).filter(Boolean);
  return buildSsProduct({ style, skus, specs, tagNames, ...opts });
}

/** Category placement override from the admin ("auto" clears it). */
export function parseCategoryChoice(value) {
  if (!value || value === "auto") return null;
  const [top, sub, leaf] = String(value).split("/");
  const path = { top, sub: sub || null, leaf: leaf || null };
  return isTaxonomyPath(path) ? path : null;
}

// ---------------------------------------------------------------------------
// Volume tiers
// ---------------------------------------------------------------------------
export function cleanTiers(list) {
  return (Array.isArray(list) ? list : [])
    .map((t) => ({
      minQty: Math.min(Math.max(parseInt(t?.minQty, 10) || 0, 1), 100000),
      discountPercent: Math.min(Math.max(Math.round((parseFloat(t?.discountPercent) || 0) * 10) / 10, 0), 60),
    }))
    .filter((t) => t.minQty > 1 && t.discountPercent > 0)
    .sort((a, b) => a.minQty - b.minQty)
    .filter((t, i, arr) => i === 0 || t.minQty !== arr[i - 1].minQty)
    .slice(0, 10);
}

const num = (v, min, max, dflt) => {
  const n = parseFloat(v);
  return Number.isFinite(n) ? Math.min(Math.max(n, min), max) : dflt;
};

/** Print pricing settings, validated (admin input or stored). */
export function cleanPrintPricing(v = {}) {
  const d = DEFAULT_PRINT_PRICING;
  return {
    costPerSqIn: Math.round(num(v.costPerSqIn, 0, 1, d.costPerSqIn) * 10000) / 10000,
    frontMarkup: num(v.frontMarkup, 1, 20, d.frontMarkup),
    backMarkup: num(v.backMarkup, 1, 20, d.backMarkup),
    smallOrderMaxQty: Math.round(num(v.smallOrderMaxQty, 0, 1000, d.smallOrderMaxQty)),
    smallOrderFrontMarkup: num(v.smallOrderFrontMarkup, 1, 20, d.smallOrderFrontMarkup),
    smallOrderBackMarkup: num(v.smallOrderBackMarkup, 1, 20, d.smallOrderBackMarkup),
    includedSqIn: Math.round(num(v.includedSqIn, 1, 400, d.includedSqIn)),
    oversizeRatePerSqIn: Math.round(num(v.oversizeRatePerSqIn, 0, 5, d.oversizeRatePerSqIn) * 10000) / 10000,
  };
}

/** Flat charge for one printed side (the standard area at that side's markup). */
export function ssSideCharge(pp, { small = false, front = true } = {}) {
  const markup = small ? (front ? pp.smallOrderFrontMarkup : pp.smallOrderBackMarkup) : (front ? pp.frontMarkup : pp.backMarkup);
  return pp.includedSqIn * pp.costPerSqIn * markup;
}

// Logo centre offsets come from the browser: anything further out than this is nonsense.
const MAX_OFFSET_IN = 30;

/** A logo's size in inches (clamped), as every print charge uses it. */
const logoSize = (l) => ({
  w: Math.min(Math.max(Number(l?.widthIn) || 0, 0), MAX_LOGO_SIDE_IN),
  h: Math.min(Math.max(Number(l?.heightIn) || 0, 0), MAX_LOGO_SIDE_IN),
});

const blank = (v) => v === null || v === undefined || v === "";

/**
 * Where a logo sits on its side: its centre in inches (placement.offsetXIn / offsetYIn, see
 * lib/mockup-geometry.js placementFromCenter) and its rotation in degrees. null when the logo has
 * no usable placement (e.g. the garment photo isn't calibrated, so the offsets are null).
 */
export function logoCentre(l) {
  const p = l?.placement && typeof l.placement === "object" ? l.placement : l;
  if (blank(p?.offsetXIn) || blank(p?.offsetYIn)) return null;
  const x = Number(p.offsetXIn);
  const y = Number(p.offsetYIn);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  const clamp = (n) => Math.min(Math.max(n, -MAX_OFFSET_IN), MAX_OFFSET_IN);
  const deg = Number(l?.rotationDeg);
  return { x: clamp(x), y: clamp(y), rotationDeg: Number.isFinite(deg) ? deg % 360 : 0 };
}

/**
 * The print area of one side's logos, in square inches: the combined area of the logos on a side.
 * Several placed logos are measured by the rectangle that holds them all (each logo turned by its
 * rotation), because together they cover that much of the garment. It is never less than the
 * logos' own areas added up, so overlapping logos can't lower it. One logo on its own is simply
 * width × height. Logos with no placement are added by their own area, and a side of two or more
 * logos where any lacks a placement is never less than those logos set side by side in a row.
 */
export function sidePrintArea(logos) {
  let sum = 0;
  let unplaced = 0;
  const placed = [];
  for (const l of logos || []) {
    const { w, h } = logoSize(l);
    sum += w * h;
    const c = logoCentre(l);
    if (c) placed.push({ ...c, w, h });
    else unplaced += w * h;
  }
  // Two or more logos and at least one without a placement (the customizer always sends one, so
  // this is an old cart or an edited request): price them as if set side by side in a row, so
  // leaving the placement out can't bring the charge back down to the logos' own areas.
  const all = (logos || []).map(logoSize);
  const rowEstimate = all.length >= 2 && placed.length < all.length
    ? all.reduce((n, s) => n + s.w, 0) * Math.max(...all.map((s) => s.h))
    : 0;
  if (placed.length < 2) return Math.max(sum, rowEstimate);
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const p of placed) {
    // Half the width / height of the turned logo's outline.
    const rad = (p.rotationDeg * Math.PI) / 180;
    const cos = Math.abs(Math.cos(rad));
    const sin = Math.abs(Math.sin(rad));
    const hw = (p.w * cos + p.h * sin) / 2;
    const hh = (p.w * sin + p.h * cos) / 2;
    minX = Math.min(minX, p.x - hw); maxX = Math.max(maxX, p.x + hw);
    minY = Math.min(minY, p.y - hh); maxY = Math.max(maxY, p.y + hh);
  }
  return Math.max((maxX - minX) * (maxY - minY) + unplaced, sum, rowEstimate);
}

/**
 * A logo as pricing needs it, from a quote request or a cart item's artworkFiles (browser data):
 * { side, widthIn, heightIn, colors, rotationDeg, placement: { offsetXIn, offsetYIn } | null }.
 * colors: the ink colours chosen for the order (screen print), else the logo's own, else 1.
 */
export function cleanQuoteLogo(l, colors = null) {
  const c = logoCentre(l);
  const own = parseInt(l?.colors, 10);
  return {
    side: l?.side ? String(l.side).slice(0, 20) : undefined,
    widthIn: Number(l?.widthIn) || 6,
    heightIn: Number(l?.heightIn) || 5,
    colors: Math.min(Math.max(parseInt(colors, 10) || own || 1, 1), 4),
    rotationDeg: c ? c.rotationDeg : 0,
    placement: c ? { offsetXIn: c.x, offsetYIn: c.y } : null,
  };
}

/**
 * Print charges per garment for a set of logos: { print, surcharge, oversize: [{side, areaSqIn, extraSqIn, amount}] }.
 * No logos = the included front print. The "front" side is charged at the front rate; when nothing
 * is on the front, the first printed side takes the front rate (a back-only shirt costs the same).
 * Oversize is measured on the combined area of the logos on each side (sidePrintArea).
 */
export function ssPrintCharges(logos, pp, small) {
  const bySide = new Map();
  for (const l of logos || []) {
    const side = String(l?.side || "back");
    if (!bySide.has(side)) bySide.set(side, []);
    bySide.get(side).push(l);
  }
  if (!bySide.size) bySide.set("front", []);
  const sides = [...bySide.keys()];
  const frontSide = sides.includes("front") ? "front" : sides[0];
  let print = 0;
  const oversize = [];
  for (const [side, list] of bySide) {
    print += ssSideCharge(pp, { small, front: side === frontSide });
    const area = sidePrintArea(list);
    const extra = Math.max(0, area - pp.includedSqIn);
    if (extra > 0.0001) oversize.push({ side, areaSqIn: round2(area), extraSqIn: round2(extra), amount: round2(extra * pp.oversizeRatePerSqIn) });
  }
  return { print, surcharge: round2(oversize.reduce((n, o) => n + o.amount, 0)), oversize };
}

/** Minimum order for a product: its own setting, else the global default (1 = no minimum). */
export function effectiveSsMinimum(product, settings) {
  const own = parseInt(product?.minimumOrderQuantity, 10);
  if (own > 0) return own;
  const global = parseInt(settings?.defaultMinimumQty, 10);
  return global > 0 ? global : 1;
}

/** Tiers that apply to a product: [{minQty, maxQty, discountPercent}] (format used by the storefront). */
export function effectiveSsTiers(product, settings) {
  const mode = product?.tierMode || "global";
  if (mode === "none") return [];
  const list = cleanTiers(mode === "custom" ? product.customTiers : settings?.tiers);
  return list.map((t, i) => ({ ...t, maxQty: list[i + 1] ? list[i + 1].minQty - 1 : null }));
}

function tierFor(tiers, qty) {
  return tiers.find((t) => qty >= t.minQty && (t.maxQty === null || qty <= t.maxQty)) || null;
}

/**
 * Storefront tier table: the small-order row (higher print price), the regular row, then the
 * discount tiers. Rows below the product's minimum are left out.
 */
function publicTierLadder(tiers, settings, minimum, fromGarment = 0, method = "dtf") {
  const pp = cleanPrintPricing(settings?.printPricing);
  if (method !== "dtf") {
    // Screen print / embroidery: no garment volume discount. The price only changes at the
    // decoration's own quantity steps (embroidery 1 / 11 / 51 / 101 / 251, screen 25 / 51 / 100 ...),
    // starting at the method's own minimum.
    const min = Math.max(minimum, decorationMinimum(method, settings));
    const ladder = splitAtDecorationSteps([{ minQty: min, maxQty: null, discountPercent: 0 }], method, settings);
    if (!(fromGarment > 0)) return ladder;
    const prices = ladderPrices(ladder, fromGarment, pp, method, settings);
    return ladder.map((t, i) => ({ ...t, unitPrice: prices[i] }));
  }
  const firstDiscount = tiers[0]?.minQty || null;
  const rows = [];
  const small = pp.smallOrderMaxQty;
  if (small > 0 && minimum <= small && (!firstDiscount || small < firstDiscount)) {
    rows.push({ minQty: minimum, maxQty: small, discountPercent: 0, smallOrder: true });
  }
  const baseStart = Math.max(minimum, small > 0 ? small + 1 : 1);
  if (!firstDiscount || baseStart < firstDiscount) {
    rows.push({ minQty: baseStart, maxQty: firstDiscount ? firstDiscount - 1 : null, discountPercent: 0 });
  }
  if (!rows.length && !tiers.length) return [];
  const ladder = [...rows, ...tiers.filter((t) => t.maxQty === null || t.maxQty >= minimum)];
  // "From" price per piece for each row: the lowest-priced garment with its front print.
  if (!(fromGarment > 0)) return ladder;
  const prices = ladderPrices(ladder, fromGarment, pp, "dtf", settings);
  return ladder.map((t, i) => ({ ...t, unitPrice: prices[i] }));
}

/**
 * Screen print / embroidery charges have their own quantity steps (embroidery 1-10, 11-50, …; screen
 * 25, 51, 100, …) that don't line up with the garment discount tiers. A row priced at its first
 * quantity would then show the wrong price for the rest of the row (e.g. "10-24 pcs $21.66" when
 * 11-24 is $16.46), so rows are split wherever the decoration charge changes. Split rows keep the
 * same discount %. Embroidery rows from the "contact us" quantity on are left out.
 */
function splitAtDecorationSteps(ladder, method, settings) {
  let steps = [];
  let maxQty = null;
  if (method === "embroidery") {
    const cfg = cleanEmbroidery(settings?.embroidery);
    steps = cfg.qtyBreaks;
    maxQty = cfg.contactFromQty - 1;
  } else if (method === "screen") {
    steps = cleanScreenPrint(settings?.screenPrint).tiers.map((t) => t.minQty);
  }
  const out = [];
  for (const row of ladder) {
    const end = maxQty === null ? row.maxQty : row.maxQty === null ? maxQty : Math.min(row.maxQty, maxQty);
    if (end !== null && row.minQty > end) continue;
    let start = row.minQty;
    for (const s of [...new Set(steps)].sort((a, b) => a - b)) {
      if (s > start && (end === null || s <= end)) {
        out.push({ ...row, minQty: start, maxQty: s - 1 });
        start = s;
      }
    }
    out.push({ ...row, minQty: start, maxQty: end });
  }
  return out;
}

/** Minimum order for screen print / embroidery (from S&S Catalog → Decoration pricing). */
export function decorationMinimum(method, settings) {
  if (method === "screen") return cleanScreenPrint(settings?.screenPrint).minQty;
  if (method === "embroidery") return cleanEmbroidery(settings?.embroidery).minQty;
  return 1;
}

/** Per-piece price of each tier row for one garment price (front print included). */
function ladderPrices(ladder, garment, pp, method = "dtf", settings = null) {
  return ladder.map((t) => {
    const d = 1 - (t.discountPercent || 0) / 100;
    if (method !== "dtf") {
      // The volume discount is on the garment only; decoration has its own quantity tiers.
      const deco = decorationCharges(method, [STANDARD_DECORATION_LOGO], t.minQty, { screen: settings?.screenPrint, embroidery: settings?.embroidery });
      return round2(garment * d + (deco?.perPiece || 0));
    }
    const isSmall = pp.smallOrderMaxQty > 0 && t.minQty <= pp.smallOrderMaxQty;
    const print = ssSideCharge(pp, { small: isSmall, front: true });
    return round2((garment + print) * d);
  });
}

/** Lowest garment price of a stored product (before print). */
function lowestGarmentPrice(p) {
  const costs = (p?.colors || []).flatMap((c) => Object.values(c.sizes || {}).map((x) => Number(x?.cost) || 0)).filter((n) => n > 0);
  return costs.length ? ssPriceFromCost(Math.min(...costs)) : (p?.pricing?.basePrice || 0);
}

/** What the product page tells customers about each method (prices only, never costs). Embroidery
 * setup per location: the product's own fee when it has one (quoteSsItem charges that), else the global fee. */
function publicDecorationRules(methods, settings, dtfMinimum, ownEmbroideryFee = 0) {
  const sp = cleanScreenPrint(settings?.screenPrint);
  const em = cleanEmbroidery(settings?.embroidery);
  const out = {};
  for (const m of methods) {
    if (m === "dtf") out.dtf = { label: methodLabel("dtf"), minQty: dtfMinimum };
    if (m === "screen") out.screen = { label: methodLabel("screen"), minQty: Math.max(dtfMinimum, sp.minQty), setupPerScreen: sp.setupPerScreen, maxColors: sp.maxColors };
    if (m === "embroidery") out.embroidery = { label: methodLabel("embroidery"), minQty: Math.max(dtfMinimum, em.minQty), setupPerDesign: Number(ownEmbroideryFee) > 0 ? Number(ownEmbroideryFee) : em.setupFee, stitchesPerSqIn: em.stitchesPerSqIn, contactFromQty: em.contactFromQty };
  }
  return out;
}

/** Customer-safe copy: no costs, no S&S SKUs, no per-size garment prices (see quoteSsItem). */
export function toPublicSsProduct(p, settings = null) {
  if (!p) return null;
  const categoryPaths = apparelCategoryPaths(p);
  const print = resolveProductPrintCalibration({
    path: categoryPaths[0],
    sizeChart: p.sizeChart,
    savedTemplates: settings?.printTemplates,
    overrides: p.printOverrides,
  });
  const resolvedMethods = ssMethodsFor(p, settings);
  const seo = ssSeoFields({ ...p, resolvedMethods, minimumOrderQuantity: Math.max(effectiveSsMinimum(p, settings), resolvedMethods[0] && resolvedMethods[0] !== "dtf" ? decorationMinimum(resolvedMethods[0], settings) : 1) });
  const views = p.garmentViews || {};
  const colors = (p.colors || []).map((c) => ({
    name: c.name,
    hex: c.hex,
    hex2: c.hex2,
    family: c.family || "",
    swatch: toCdn(c.swatch),
    // Colour photos follow the product's front/back calibration (no per-colour override).
    views: Object.fromEntries(Object.entries(c.views || {}).map(([k, v]) => [k, { image: toCdn(v?.image) }])),
    modelImage: toCdn(c.modelImage),
    // Sizes made in this colour. Prices are not sent: the customer only sees final quoted prices.
    availableSizes: Object.keys(c.sizes || {}),
    inStock: Object.values(c.sizes || {}).some((s) => s.qty === null || s.qty > 0),
  }));
  const minimumOrderQuantity = effectiveSsMinimum(p, settings);
  const methods = ssMethodsFor(p, settings);
  const fromMethod = methods[0] || "dtf";
  const fromGarment = lowestGarmentPrice(p);
  const ownTiers = effectiveSsTiers(p, settings);
  const tiersByMethod = Object.fromEntries((methods.length ? methods : ["dtf"]).map((m) => [m, publicTierLadder(ownTiers, settings, minimumOrderQuantity, fromGarment, m)]));
  const tiers = tiersByMethod[fromMethod] || publicTierLadder(ownTiers, settings, minimumOrderQuantity, fromGarment, fromMethod);
  // Price shown before any logo is added: the lowest-priced garment with its front print included.
  const fromPrice = tiers[0]?.unitPrice || fromGarment;
  const pp = cleanPrintPricing(settings?.printPricing);
  // Each colour's own tier prices (its lowest-priced size), so the page shows the selected colour's numbers.
  for (const c of colors) {
    const src = (p.colors || []).find((x) => x.name === c.name);
    const costs = Object.values(src?.sizes || {}).map((x) => Number(x?.cost) || 0).filter((n) => n > 0);
    if (costs.length && tiers.length) c.tierPrices = ladderPrices(tiers, ssPriceFromCost(Math.min(...costs)), pp, fromMethod, settings);
    if (costs.length) {
      const g = ssPriceFromCost(Math.min(...costs));
      c.tierPricesByMethod = Object.fromEntries(Object.entries(tiersByMethod).map(([m, t]) => [m, ladderPrices(t, g, pp, m, settings)]));
    }
  }
  return {
    id: p.id,
    source: "ss",
    isApparel: true,
    isVisible: p.isVisible !== false,
    name: p.name,
    // The shop card shows "BRAND · STYLE" above this shorter title.
    cardTitle: p.nameOverride || p.title || p.name,
    // Customers know S&S styles by their style number ("5000"), not our internal SS- code.
    sku: p.styleName || "",
    brandName: p.brandName,
    styleName: p.styleName,
    shortDescription: seo.shortDescription,
    longDescription: seo.longDescription,
    description: seo.metaDescription,
    seoTitle: seo.seoTitle,
    metaDescription: seo.metaDescription,
    merchantTitle: seo.merchantTitle,
    fabricContent: p.fabricContent || "",
    categoryPaths,
    audience: p.audience || [],
    categoryId: categoryPaths[0]?.top || p.categoryId || "",
    subcategoryId: categoryPaths[0]?.sub || "",
    category: taxonomyCategoryName(categoryPaths[0]) || p.category || "Custom Apparel",
    categoryLabel: taxonomyLabel(categoryPaths[0]),
    images: (p.images || []).map(toCdn),
    heroImage: toCdn(p.heroImage || p.images?.[0] || ""),
    // Shop cards only: the "Your Logo Here" mockup (the product page keeps the plain garment photos).
    cardImage: p.logoMockup?.url || "",
    fit: p.fit || "",
    sizes: sortSizes(p.sizes || []).map((s) => ({ name: s.name, priceUpcharge: 0 })),
    colors,
    sizeChart: correctSizeChart(p.sizeChart, p.ssStyleId),
    printLocations: p.printLocations || [],
    garmentViews: {
      front: { image: toCdn(views.front?.image), calibration: print.front },
      back: { image: toCdn(views.back?.image), calibration: print.back },
    },
    minimumOrderQuantity: fromMethod === "dtf" ? minimumOrderQuantity : Math.max(minimumOrderQuantity, decorationMinimum(fromMethod, settings)),
    embroiderySetupFee: p.embroiderySetupFee || 0,
    // Methods offered (first = the one prices start from) and the customer-facing rules for each.
    decorationMethods: methods,
    decorationRules: publicDecorationRules(methods, settings, minimumOrderQuantity, p.embroiderySetupFee),
    tieredPricing: tiers,
    // The same boxes for each decoration method (the page switches with the chosen method).
    tieredPricingByMethod: tiersByMethod,
    pricing: { startingPrice: fromPrice, basePrice: fromPrice },
    basePrice: fromPrice,
    printIncluded: fromMethod !== "dtf" ? null : { sqIn: pp.includedSqIn, ratePerSqIn: pp.oversizeRatePerSqIn },
    merchant: merchantAttributes({ ...p, categoryPaths }),
    updatedAt: p.updatedAt || p.lastSyncedAt || null,
    addedAt: p.importedAt || null,
  };
}

/**
 * Price a configured S&S garment order. Throws {status, message} on invalid input.
 * input: { colorName, sizeQuantities: {size: qty}, logos: [{side, widthIn, heightIn, rotationDeg, placement: {offsetXIn, offsetYIn}}],
 *         method, inkColors }
 * Returns only final prices (decoration is folded into the per-garment price).
 * opts.withChargeParts (checkout only, never the public quote): also returns chargeParts, the split
 * of the price into garment, print, small-order markup, surcharge and setup (lib/charge-breakdown.js
 * ssChargeLine). Admin only: the garment price per piece is a fixed multiple of the S&S cost.
 */
export function quoteSsItem(product, input = {}, settings = null, opts = {}) {
  const color = (product.colors || []).find((c) => c.name === input.colorName);
  if (!color) throw { status: 400, message: "Please choose an available colour." };

  const lines = [];
  for (const [size, rawQty] of Object.entries(input.sizeQuantities || {})) {
    const qty = parseInt(rawQty, 10) || 0;
    if (qty <= 0) continue;
    if (qty > MAX_QTY_PER_SIZE) throw { status: 400, message: "Quantity is too large." };
    const s = color.sizes?.[size];
    if (!s) throw { status: 400, message: `${size} isn't available in ${color.name}.` };
    lines.push({ size, qty, garment: ssPriceFromCost(s.cost) });
  }
  const totalQuantity = lines.reduce((n, l) => n + l.qty, 0);

  // Decoration method: the customer's choice, but only among the methods this product offers
  // (product ticks → category ticks → all three). Unknown values fall back to the first offered.
  const allowed = ssMethodsFor(product, settings);
  const asked = METHOD_IDS.includes(input.method) ? input.method
    : input.printMethod === "embroidery" ? "embroidery" : input.printMethod === "screenprint" ? "screen" : null;
  const method = asked || allowed[0] || "dtf";
  if (!allowed.includes(method)) throw { status: 400, message: `${methodLabel(method)} isn't available for this product.` };
  const isEmbroidery = method === "embroidery";
  // Screen printing: the ink colours chosen for the order apply to every printed location (the
  // page has one ink colour choice, not one per logo), so one location's screens can't be skipped.
  const inkColors = parseInt(input.inkColors, 10);
  const chosenColors = method === "screen" && inkColors >= 1 ? inkColors : null;
  const inputLogos = Array.isArray(input.logos) ? input.logos : [];
  // Every logo is priced, so a request with more than the limit is refused rather than cut short.
  if (inputLogos.length > MAX_LOGOS) throw { status: 400, message: `Up to ${MAX_LOGOS} logos per order.` };
  const rawLogos = inputLogos.map((l) => cleanQuoteLogo(l, chosenColors));
  // Screen printing before artwork is placed: price the standard front logo at the chosen ink colours.
  const logos = rawLogos.length || method !== "screen" || !(inkColors > 1) ? rawLogos
    : [{ ...STANDARD_DECORATION_LOGO, colors: inkColors }];
  const minimum = Math.max(effectiveSsMinimum(product, settings), method === "dtf" ? 1 : decorationMinimum(method, settings));
  if (totalQuantity > 0 && totalQuantity < minimum) {
    throw { status: 400, message: `${methodLabel(method)} has a minimum of ${minimum} pieces.` };
  }
  const deco = method === "dtf" ? null
    : decorationCharges(method, logos, totalQuantity, { screen: settings?.screenPrint, embroidery: settings?.embroidery });
  if (deco?.contactUs && totalQuantity > 0) {
    throw { status: 400, message: `For ${deco.contactFromQty}+ embroidered pieces, please contact us for a quote.`, contactUs: true };
  }
  // Print per garment (see ssPrintCharges): a flat charge per printed side, front included even
  // before a logo is added, at the small-order markups for small orders. Oversize surcharge is
  // added after the volume discount, so it's never discounted.
  const pp = cleanPrintPricing(settings?.printPricing);
  const isSmallOrder = pp.smallOrderMaxQty > 0 && totalQuantity > 0 && totalQuantity <= pp.smallOrderMaxQty;
  const charges = deco ? { print: 0, surcharge: 0, oversize: [] } : ssPrintCharges(logos, pp, isSmallOrder);
  const decorationPerGarment = round2(charges.print);
  const surchargePerGarment = charges.surcharge;

  // Volume discount on the garment applies to DTF only. Screen print / embroidery prices move at
  // the decoration's own quantity steps instead (see publicTierLadder).
  const tier = deco ? null : tierFor(effectiveSsTiers(product, settings), totalQuantity);
  const discount = tier ? tier.discountPercent / 100 : 0;
  // Screen print / embroidery charges are added after the garment discount (they have their own tiers).
  const decoPerPiece = deco ? deco.perPiece : 0;
  const regularBySize = Object.fromEntries(lines.map((l) => [l.size, round2(l.garment + decorationPerGarment + surchargePerGarment + decoPerPiece)]));
  const unitPriceBySize = Object.fromEntries(lines.map((l) => [l.size, round2((l.garment + decorationPerGarment) * (1 - discount) + surchargePerGarment + decoPerPiece)]));
  const garmentsSubtotal = round2(lines.reduce((sum, l) => sum + unitPriceBySize[l.size] * l.qty, 0));
  const regularSubtotal = round2(lines.reduce((sum, l) => sum + regularBySize[l.size] * l.qty, 0));
  // Setup: screens × fee (screen print) or locations × fee (embroidery; a product's own fee wins).
  const ownFee = Number(product.embroiderySetupFee) > 0 ? Number(product.embroiderySetupFee) : null;
  const setupFee = deco && totalQuantity > 0
    ? (isEmbroidery && ownFee ? round2(ownFee * deco.locations.length) : deco.setup)
    : 0;
  const embroiderySetupFee = isEmbroidery ? setupFee : 0;
  const grandTotal = round2(garmentsSubtotal + setupFee);

  return {
    totalQuantity,
    unitPriceBySize,
    averageUnitPrice: totalQuantity > 0 ? round2(garmentsSubtotal / totalQuantity) : 0,
    regularAverageUnitPrice: totalQuantity > 0 ? round2(regularSubtotal / totalQuantity) : 0,
    tierDiscountPercent: tier ? tier.discountPercent : 0,
    tierMinQty: tier ? tier.minQty : null,
    smallOrder: isSmallOrder && method === "dtf",
    // Logos larger than the standard print area: extra per garment, shown to the customer.
    oversize: charges.oversize,
    surchargePerGarment,
    includedPrintArea: { sqIn: pp.includedSqIn, ratePerSqIn: pp.oversizeRatePerSqIn },
    garmentsSubtotal,
    regularGrandTotal: round2(regularSubtotal + setupFee),
    embroiderySetupFee,
    isEmbroidery,
    method,
    methods: allowed,
    minimumOrderQuantity: minimum,
    setupFee,
    setupLabel: deco && setupFee > 0 ? (isEmbroidery && ownFee ? embroiderySetupLabel(deco.locations.length, ownFee) : deco.setupLabel) : "",
    // Decorated locations the setup was charged for (embroidery / screen print).
    setupLocations: deco ? deco.locations.length : 0,
    // Per location: screen colours or estimated stitches, and the per-piece charge (prices only).
    decoration: deco ? deco.locations : null,
    grandTotal,
    ...(opts.withChargeParts ? { chargeParts: ssChargeParts({ lines, logos, pp, isSmallOrder, charges, deco, method, settings, totalQuantity, setupFee, setupLabel: deco && setupFee > 0 ? (isEmbroidery && ownFee ? embroiderySetupLabel(deco.locations.length, ownFee) : deco.setupLabel) : "", grandTotal, tierDiscountPercent: tier ? tier.discountPercent : 0 }) } : {}),
  };
}

/**
 * The pieces of an S&S price (for lib/charge-breakdown.js ssChargeLine): per size the garment price,
 * the print per garment and its small-order part, the oversize surcharge, and for embroidery the
 * charge at the base stitch count (the minimum, 9,000) so a bigger logo's extra shows as a surcharge.
 * Screen printing has no size surcharge: its base is its full charge.
 */
function ssChargeParts({ lines, logos, pp, isSmallOrder, charges, deco, method, settings, totalQuantity, setupFee, setupLabel, grandTotal, tierDiscountPercent }) {
  const regularPrint = deco ? 0 : ssPrintCharges(logos, pp, false).print;
  let decoBasePerPiece = deco ? deco.perPiece : 0;
  if (deco && method === "embroidery") {
    const cfg = cleanEmbroidery(settings?.embroidery);
    const base = embroideryCostPerPiece(cfg, Math.max(totalQuantity, cfg.minQty), chargedStitches(0, cfg));
    if (Number.isFinite(base)) decoBasePerPiece = Math.min(deco.perPiece, round2(round2(base * cfg.markup) * deco.locations.length));
  }
  return {
    method,
    sizes: lines.map((l) => ({ size: l.size, qty: l.qty, garment: l.garment })),
    discountPercent: tierDiscountPercent || 0,
    printPerGarment: round2(charges.print),
    smallOrderPerGarment: isSmallOrder && !deco ? Math.max(0, round2(charges.print) - round2(regularPrint)) : 0,
    surchargePerGarment: charges.surcharge,
    oversize: charges.oversize,
    decoPerPiece: deco ? deco.perPiece : 0,
    decoBasePerPiece,
    setupFee,
    setupLabel,
    total: grandTotal,
  };
}

// S&S order lines (SKU + qty) for an order item: the rule lives in lib/ss-orders.js (no "@/"
// imports, so the plain-node tests use the same function); re-exported here for existing callers.
export { ssOrderLinesFor } from "@/lib/ss-orders";
