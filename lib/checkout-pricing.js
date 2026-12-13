// Checkout: the price of every cart item, worked out again on the server (server only).
//
// The browser's cart says what the customer chose; it never decides what they pay. Each item is
// priced here from the product's stored data with the same code the product pages use, so the
// amount charged is the amount the customer was shown:
//   print (SinaLite option list)  lib/price-quote.js quoteOptionIds (same cached supplier price)
//   roll labels                   lib/price-quote.js quoteRollLabel
//   custom (in-house) print       lib/custom-product-options.js computeCustomPrice
//   S&S apparel                   lib/ss-catalog.js quoteSsItem (+ live stock check)
//   other apparel                 the customizer's maths (base + location + size upcharges, tiers)
// Which of these applies is decided from the stored product, never from flags the browser sends.
import { adminDb } from "@/lib/firebase-admin";
import { getSsProduct, getSsSettings } from "@/lib/ss-store";
import { quoteSsItem } from "@/lib/ss-catalog";
import { ssStockProblem } from "@/lib/ss-api";
import { quoteOptionIds, quoteRollLabel } from "@/lib/price-quote";
import { getRollLabelModel } from "@/lib/sinalite-catalog";
import { rollLabelSupplierOptions } from "@/lib/roll-labels";
import { loadProductPageConfig } from "@/lib/product-page-config";
import { buildCustomModel, computeCustomPrice } from "@/lib/custom-product-options";

const round2 = (n) => Math.round(n * 100) / 100;
const MAX_JOBS = 100; // print items: how many identical jobs one cart line may hold

class ItemProblem extends Error {}
const problem = (message) => { throw new ItemProblem(message); };

const plain = (v) => JSON.parse(JSON.stringify(v ?? null, (k, x) => (x && typeof x === "object" && typeof x.toDate === "function" ? x.toDate().toISOString() : x)));

function sizeTotals(sizeBreakdown) {
  const out = {};
  for (const [size, raw] of Object.entries(sizeBreakdown && typeof sizeBreakdown === "object" ? sizeBreakdown : {})) {
    const q = parseInt(raw, 10) || 0;
    if (q > 0) out[String(size).slice(0, 20)] = q;
  }
  return out;
}
const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);

// ── S&S apparel ──────────────────────────────────────────────────────────────────────────────
async function priceSs(item) {
  const [product, settings] = await Promise.all([getSsProduct(String(item.productId)), getSsSettings()]);
  if (!product || product.isVisible === false) problem("This product is no longer available.");
  const colorName = (item.color && typeof item.color === "object" ? item.color.name : item.colorName) || "";
  const sizeQuantities = sizeTotals(item.sizeBreakdown);
  const inkColors = parseInt(item.inkColors, 10) || 1;
  const logos = (Array.isArray(item.artworkFiles) ? item.artworkFiles : []).map((a) => ({
    side: a?.side, widthIn: Number(a?.widthIn) || 6, heightIn: Number(a?.heightIn) || 5, colors: inkColors,
  }));
  const short = await ssStockProblem(product, colorName, sizeQuantities);
  if (short) problem(short);
  let q;
  try {
    q = quoteSsItem(product, { colorName, sizeQuantities, logos, method: item.decorationMethod, printMethod: item.printMethod, inkColors }, settings);
  } catch (e) {
    if (typeof e?.status === "number") problem(e.message);
    throw e;
  }
  if (!(q.totalQuantity > 0) || !(q.grandTotal > 0)) problem("Please choose your sizes again.");
  return { kind: "ss", quantity: q.totalQuantity, price: q.grandTotal / q.totalQuantity, total: q.grandTotal, setupFee: q.setupFee || 0 };
}

// ── Other apparel (apparel_products, or a products doc marked isApparel) ───────────────────────
function locationUpcharge(product, locationId) {
  const two = parseFloat(product.twoSidedUpcharge || 5.0);
  const list = Array.isArray(product.printLocations) ? product.printLocations : [];
  if (!list.length) return locationId === "front_back" ? two : 0;
  if (locationId === "front") return parseFloat(list.find((p) => p.id === "front")?.priceUpcharge ?? 0) || 0;
  if (locationId === "back") return parseFloat(list.find((p) => p.id === "back")?.priceUpcharge ?? 0) || 0;
  const fb = list.find((p) => p.id === "front_back" || (p.sides?.includes("front") && p.sides?.includes("back")));
  return parseFloat(fb?.priceUpcharge ?? two) || 0;
}
const DEFAULT_SIZES = [
  { name: "S", priceUpcharge: 0 }, { name: "M", priceUpcharge: 0 }, { name: "L", priceUpcharge: 0 },
  { name: "XL", priceUpcharge: 0 }, { name: "2XL", priceUpcharge: 3.5 }, { name: "3XL", priceUpcharge: 5.0 },
];

function priceApparel(product, item) {
  const sizes = sizeTotals(item.sizeBreakdown);
  const totalQuantity = sum(sizes);
  if (totalQuantity <= 0) problem("Please choose your sizes again.");
  const moq = Math.max(1, parseInt(product.minimumOrderQuantity || 12, 10) || 12);
  if (totalQuantity < moq) problem(`The minimum order is ${moq} pieces.`);
  const sizeList = Array.isArray(product.sizes) && product.sizes.length ? product.sizes : DEFAULT_SIZES;
  let sizeUpcharges = 0;
  for (const [name, q] of Object.entries(sizes)) {
    const s = sizeList.find((x) => x.name === name);
    if (!s) problem(`Size ${name} is not available.`);
    sizeUpcharges += (parseFloat(s.priceUpcharge || 0) || 0) * q;
  }
  const basePrice = parseFloat(product.pricing?.basePrice || product.pricing?.startingPrice || product.basePrice || 28);
  const locId = ["front", "back", "front_back"].includes(item.printLocation?.id) ? item.printLocation.id : "front";
  const regularUnit = basePrice + locationUpcharge(product, locId) + sizeUpcharges / totalQuantity;
  const tiers = Array.isArray(product.tieredPricing) && product.tieredPricing.length
    ? [...product.tieredPricing].sort((a, b) => (Number(a.minQty) || 0) - (Number(b.minQty) || 0)) : null;
  const tier = tiers?.find((t) => totalQuantity >= Number(t.minQty) && (!t.maxQty || totalQuantity <= Number(t.maxQty))) || null;
  const pct = tier ? parseFloat(tier.discountPercent) || 0 : 0;
  const unit = pct > 0 ? round2(regularUnit * (1 - pct / 100)) : regularUnit;
  const setup = parseFloat(product.embroiderySetupFee || 0) || 0;
  const total = unit * totalQuantity + setup;
  return { kind: "apparel", quantity: totalQuantity, price: total / totalQuantity, total };
}

async function loadApparelDoc(id) {
  const snap = await adminDb.collection("apparel_products").doc(id).get();
  if (snap.exists) return { id: snap.id, ...plain(snap.data()) };
  return null;
}

// ── Print ─────────────────────────────────────────────────────────────────────────────────────
function jobCount(item) {
  const n = parseInt(item.quantity, 10) || 1;
  if (n < 1 || n > MAX_JOBS) problem("Please check the quantity.");
  return n;
}

async function priceCustom(id, doc, item) {
  const config = await loadProductPageConfig(id, doc);
  const product = config.product;
  const model = buildCustomModel(product);
  const sel = item.selectedOptionMap && typeof item.selectedOptionMap === "object" ? item.selectedOptionMap : {};
  for (const [group, optId] of Object.entries(sel)) {
    if (!(model.optionGroups[group] || []).some((o) => o.id === optId)) problem("The options for this item have changed. Please add it to your cart again.");
  }
  const r = computeCustomPrice(product, model.optionGroups, sel, config.customPrintSettings);
  if (!(r?.price > 0)) problem("This combination isn't available. Please add it to your cart again.");
  const d = parseFloat(product.saleDiscountPercent);
  const price = !isNaN(d) && d > 0 && d < 100 ? round2(r.price * (1 - d / 100)) : r.price;
  const quantity = jobCount(item);
  return { kind: "custom", quantity, price, total: price * quantity, selectedOptionMap: sel };
}

async function priceRollLabel(id, model, item) {
  const selection = item.rollLabelSelection && typeof item.rollLabelSelection === "object" ? item.rollLabelSelection : null;
  if (!selection) problem("Please add this item to your cart again so we can confirm its price.");
  const q = await quoteRollLabel(id, model, selection);
  if (q.status !== 200) problem(q.body?.error || "Please check this item's options.");
  const price = q.body.salePrice ?? q.body.price;
  const quantity = jobCount(item);
  // The options sent to the supplier with the order are the ones priced here.
  return { kind: "roll-label", quantity, price, total: price * quantity, selectedOptionMap: rollLabelSupplierOptions(model, selection), rollLabelSelection: selection };
}

async function priceOptions(id, item) {
  const sel = item.selectedOptionMap && typeof item.selectedOptionMap === "object" ? item.selectedOptionMap : {};
  const ids = Object.values(sel).map((x) => parseInt(x, 10));
  if (!ids.length || ids.some((n) => !Number.isFinite(n))) problem("Please add this item to your cart again.");
  const q = await quoteOptionIds(id, ids);
  if (q.status !== 200) problem(q.body?.error || "This combination isn't available.");
  const price = q.body.salePrice ?? q.body.price;
  const quantity = jobCount(item);
  return { kind: "print", quantity, price, total: price * quantity, selectedOptionMap: sel };
}

/** Server price of one cart item: { kind, quantity, price (per unit), total, selectedOptionMap? }. */
async function priceItem(item) {
  const id = String(item?.productId ?? "").trim();
  if (!id || id.length > 100) problem("This product is no longer available.");
  if (/^ss-\d+$/.test(id)) return priceSs(item);

  const snap = await adminDb.collection("products").doc(id).get();
  if (!snap.exists) {
    const apparel = await loadApparelDoc(id);
    if (!apparel || apparel.isVisible === false) problem("This product is no longer available.");
    return priceApparel(apparel, item);
  }
  const doc = snap.data();
  // Same rule as the apparel page's fallback to the products collection.
  if (doc.isApparel || doc.apparelViews || doc.garmentViews) return priceApparel({ id, ...plain(doc) }, item);
  if (doc.isVisible === false) problem("This product is no longer available.");
  if (doc.isCustom) return priceCustom(id, doc, item);
  const rollModel = await getRollLabelModel(id);
  if (rollModel) return priceRollLabel(id, rollModel, item);
  return priceOptions(id, item);
}

/**
 * Price every cart item on the server. Returns
 *   { items, changed, problems }
 * items:    the cart items with the server's price, quantity and supplier options (and isApparel /
 *           isCustom set from the stored product), in the same order;
 * changed:  [{ id, name, was, now }] items whose price in the cart differs from today's price;
 * problems: [{ id, name, message }] items that can't be ordered as they are.
 */
export async function priceCart(items) {
  const results = await Promise.all(items.map(async (item) => {
    try {
      return { item, r: await priceItem(item) };
    } catch (e) {
      if (e instanceof ItemProblem) return { item, problem: e.message };
      throw e;
    }
  }));
  const out = { items: [], changed: [], problems: [] };
  for (const { item, r, problem: message } of results) {
    const name = String(item?.name || "An item").slice(0, 120);
    if (message) {
      out.problems.push({ id: item?.id || null, name, message });
      continue;
    }
    const was = parseFloat(item.price);
    const cartTotal = (Number.isFinite(was) ? was : 0) * (parseInt(item.quantity, 10) || 0);
    if (Math.abs(cartTotal - r.total) > 0.01 || (parseInt(item.quantity, 10) || 0) !== r.quantity) {
      out.changed.push({ id: item?.id || null, name, was: Number.isFinite(was) ? round2(was) : null, now: Math.round(r.price * 10000) / 10000, quantity: r.quantity });
    }
    out.items.push({
      ...item,
      price: Math.round(r.price * 10000) / 10000,
      quantity: r.quantity,
      ...(r.selectedOptionMap ? { selectedOptionMap: r.selectedOptionMap } : {}),
      isApparel: r.kind === "ss" || r.kind === "apparel",
      isCustom: r.kind === "custom" || r.kind === "ss" || r.kind === "apparel",
      ...(r.kind === "ss" ? { supplier: "ss", setupFee: r.setupFee } : {}),
      serverTotal: round2(r.total),
    });
  }
  return out;
}
