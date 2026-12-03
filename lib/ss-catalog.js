// S&S products: import mapping, customer-safe projection, and pricing (server only).
//
// Pricing rules (set by Apex):
//   garment price = 2 × S&S cost (the account's customerPrice), per colour and size
//   + decoration  = $0.034 per square inch of logo area, per garment, for printed methods
//                   (screen print, DTF, vinyl). Embroidery uses the product's setup fee instead.
// The decoration rate and the S&S cost are never sent to the browser: customers only receive
// final prices from /api/apparel/ss (garment prices) and /api/apparel/ss/quote (totals).
import { getSsStyles, getSsStyleProducts, getSsSpecs, ssImageUrl } from "@/lib/ss-api";

export const SS_MARKUP_MULTIPLIER = 2;
const DECORATION_RATE_PER_SQ_IN = 0.034;
const MAX_LOGO_SIDE_IN = 20;
const MAX_LOGOS = 12;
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

/**
 * Build the stored product from S&S data. Costs are kept on the stored document (admin only)
 * and stripped by toPublicSsProduct().
 */
export function buildSsProduct({ style, skus, specs, categoryId, categoryName, existing = null, defaultMinimumQty = 12 }) {
  const sizeMeta = new Map(); // sizeName -> sizeOrder
  const colors = new Map();
  for (const sku of skus) {
    const colorName = String(sku.colorName || "").trim();
    const sizeName = String(sku.sizeName || "").trim();
    const cost = Number(sku.customerPrice);
    if (!colorName || !sizeName || !Number.isFinite(cost) || cost <= 0) continue;
    const order = Number(sku.sizeOrder);
    if (!sizeMeta.has(sizeName)) sizeMeta.set(sizeName, Number.isFinite(order) ? order : 999);
    if (!colors.has(colorName)) {
      colors.set(colorName, {
        name: colorName,
        hex: sku.color1 || "#CCCCCC",
        hex2: sku.color2 || "",
        family: sku.colorFamily || "",
        swatch: ssImageUrl(sku.colorSwatchImage, "fm"),
        views: {
          front: { image: ssImageUrl(sku.colorFrontImage) || ssImageUrl(sku.colorOnModelFrontImage) },
          back: { image: ssImageUrl(sku.colorBackImage) || ssImageUrl(sku.colorOnModelBackImage) },
          side: { image: ssImageUrl(sku.colorSideImage) },
        },
        sizes: {},
      });
    }
    colors.get(colorName).sizes[sizeName] = {
      sku: String(sku.sku || ""),
      skuId: sku.skuID_Master ?? null,
      cost: round2(cost),
      qty: Number.isFinite(Number(sku.qty)) ? Number(sku.qty) : null,
    };
  }

  const sizes = [...sizeMeta.entries()].sort((a, b) => a[1] - b[1]).map(([name, order]) => ({ name, order }));
  const colorList = [...colors.values()].sort((a, b) => a.name.localeCompare(b.name));
  const costs = colorList.flatMap((c) => Object.values(c.sizes).map((s) => s.cost));
  const minCost = costs.length ? Math.min(...costs) : 0;
  const now = new Date().toISOString();

  const brand = decodeEntities(style.brandName || "").trim();
  const styleName = decodeEntities(style.styleName || "").trim();
  const title = stripHtml(style.title || "");
  const name = [brand, styleName, title].filter(Boolean).join(" ");
  const firstFront = colorList.find((c) => c.views.front.image)?.views.front.image || "";
  const styleImage = ssImageUrl(style.styleImage);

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
    shortDescription: title,
    longDescription: htmlToText(style.description),
    description: stripHtml(style.description || "") || title,
    categoryId: existing?.categoryId || categoryId || "",
    category: existing?.category || categoryName || "Custom Apparel",
    images: [styleImage, firstFront].filter(Boolean),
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
    minimumOrderQuantity: existing?.minimumOrderQuantity ?? defaultMinimumQty,
    embroiderySetupFee: existing?.embroiderySetupFee ?? 0,
    tieredPricing: [],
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
  const [skus, specs] = await Promise.all([getSsStyleProducts(style.styleID), getSsSpecs(style.styleID).catch(() => [])]);
  if (!skus.length) throw Object.assign(new Error(`S&S has no sizes or colours for style ${styleId}.`), { status: 404 });
  return buildSsProduct({ style, skus, specs, ...opts });
}

/** Customer-safe copy: no costs, no S&S SKUs, no per-size garment prices (see quoteSsItem). */
export function toPublicSsProduct(p) {
  if (!p) return null;
  return {
    id: p.id,
    source: "ss",
    isApparel: true,
    isVisible: p.isVisible !== false,
    name: p.name,
    sku: p.sku,
    brandName: p.brandName,
    styleName: p.styleName,
    shortDescription: p.shortDescription,
    longDescription: p.longDescription,
    description: p.description,
    categoryId: p.categoryId,
    category: p.category,
    images: p.images || [],
    fit: p.fit || "",
    sizes: (p.sizes || []).map((s) => ({ name: s.name, priceUpcharge: 0 })),
    colors: (p.colors || []).map((c) => ({
      name: c.name,
      hex: c.hex,
      hex2: c.hex2,
      swatch: c.swatch,
      views: c.views,
      // Sizes made in this colour. Prices are not sent: the customer only sees final quoted prices.
      availableSizes: Object.keys(c.sizes || {}),
    })),
    sizeChart: p.sizeChart || null,
    printLocations: p.printLocations || [],
    garmentViews: p.garmentViews || {},
    minimumOrderQuantity: p.minimumOrderQuantity ?? 12,
    embroiderySetupFee: p.embroiderySetupFee || 0,
    tieredPricing: [],
    pricing: { startingPrice: p.pricing?.startingPrice || 0, basePrice: p.pricing?.basePrice || 0 },
    basePrice: p.basePrice || p.pricing?.basePrice || 0,
  };
}

/**
 * Price a configured S&S garment order. Throws {status, message} on invalid input.
 * input: { colorName, sizeQuantities: {size: qty}, logos: [{widthIn, heightIn}], printMethod }
 * Returns only final prices (decoration is folded into the per-garment price).
 */
export function quoteSsItem(product, input = {}) {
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

  // Embroidery is a product setting (setup fee > 0), never the customer's choice, so the
  // per-square-inch print cost can't be skipped by sending printMethod: "embroidery".
  const isEmbroidery = Number(product.embroiderySetupFee) > 0;
  const logos = (Array.isArray(input.logos) ? input.logos : []).slice(0, MAX_LOGOS);
  const area = logos.reduce((sum, l) => {
    const w = Math.min(Math.max(Number(l?.widthIn) || 0, 0), MAX_LOGO_SIDE_IN);
    const h = Math.min(Math.max(Number(l?.heightIn) || 0, 0), MAX_LOGO_SIDE_IN);
    return sum + w * h;
  }, 0);
  const decorationPerGarment = isEmbroidery ? 0 : round2(area * DECORATION_RATE_PER_SQ_IN);

  const unitPriceBySize = Object.fromEntries(lines.map((l) => [l.size, round2(l.garment + decorationPerGarment)]));
  const garmentsSubtotal = round2(lines.reduce((sum, l) => sum + unitPriceBySize[l.size] * l.qty, 0));
  const embroiderySetupFee = isEmbroidery && totalQuantity > 0 ? round2(product.embroiderySetupFee || 0) : 0;
  const grandTotal = round2(garmentsSubtotal + embroiderySetupFee);

  return {
    totalQuantity,
    unitPriceBySize,
    averageUnitPrice: totalQuantity > 0 ? round2(garmentsSubtotal / totalQuantity) : 0,
    garmentsSubtotal,
    embroiderySetupFee,
    isEmbroidery,
    grandTotal,
  };
}

/** S&S order lines (SKU + qty) for an order item, resolved from the stored product. */
export function ssOrderLinesFor(product, colorName, sizeBreakdown) {
  const color = (product?.colors || []).find((c) => c.name === colorName);
  if (!color) return { lines: [], missing: [`colour "${colorName}"`] };
  const lines = [];
  const missing = [];
  for (const [size, rawQty] of Object.entries(sizeBreakdown || {})) {
    const qty = parseInt(rawQty, 10) || 0;
    if (qty <= 0) continue;
    const sku = color.sizes?.[size]?.sku;
    if (sku) lines.push({ identifier: sku, qty, size, color: colorName });
    else missing.push(`${colorName} / ${size}`);
  }
  return { lines, missing };
}
