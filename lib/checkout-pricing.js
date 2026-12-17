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
import { quoteInHouseApparel, ssQuoteRequest } from "@/lib/apparel-pricing";

const round2 = (n) => Math.round(n * 100) / 100;
const MAX_JOBS = 100; // print items: how many identical jobs one cart line may hold

class ItemProblem extends Error {}
const problem = (message) => { throw new ItemProblem(message); };

const plain = (v) => JSON.parse(JSON.stringify(v ?? null, (k, x) => (x && typeof x === "object" && typeof x.toDate === "function" ? x.toDate().toISOString() : x)));

// ── S&S apparel ──────────────────────────────────────────────────────────────────────────────
async function priceSs(item) {
  const [product, settings] = await Promise.all([getSsProduct(String(item.productId)), getSsSettings()]);
  if (!product || product.isVisible === false) problem("This product is no longer available.");
  // The same body the product page and the cart send to the quote: each placed logo's size, place
  // and turn (the oversize charge is on the combined area of the logos on a side).
  const { colorName, sizeQuantities, logos, method, printMethod, inkColors } = ssQuoteRequest(item);
  const short = await ssStockProblem(product, colorName, sizeQuantities);
  if (short) problem(short);
  let q;
  try {
    q = quoteSsItem(product, { colorName, sizeQuantities, logos, method, printMethod, inkColors }, settings);
  } catch (e) {
    if (typeof e?.status === "number") problem(e.message);
    throw e;
  }
  if (!(q.totalQuantity > 0) || !(q.grandTotal > 0)) problem("Please choose your sizes again.");
  return { kind: "ss", quantity: q.totalQuantity, price: q.grandTotal / q.totalQuantity, total: q.grandTotal, setupFee: q.setupFee || 0, setupLabel: q.setupLabel || "", embroideryFee: q.embroiderySetupFee || 0, method: q.method, decoration: q.decoration || null };
}

// ── Other apparel (apparel_products, or a products doc marked isApparel) ───────────────────────
// The maths is shared with the cart's size editing (lib/apparel-pricing.js quoteInHouseApparel).
function priceApparel(product, item) {
  const r = quoteInHouseApparel(product, item);
  if (r.error) problem(r.error);
  return { kind: "apparel", quantity: r.quantity, price: r.price, total: r.total, setupFee: r.setupFee, setupLabel: r.setupLabel };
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
    // A supplier flag from the browser is dropped: only S&S items (decided here) carry one.
    const { supplier: _browserSupplier, ...rest } = item;
    out.items.push({
      ...rest,
      price: Math.round(r.price * 10000) / 10000,
      quantity: r.quantity,
      ...(r.selectedOptionMap ? { selectedOptionMap: r.selectedOptionMap } : {}),
      isApparel: r.kind === "ss" || r.kind === "apparel",
      isCustom: r.kind === "custom" || r.kind === "ss" || r.kind === "apparel",
      // S&S: the setup, method and per-location decoration (screen colours / stitches) priced here,
      // so the order record shows what was charged, not the browser's numbers.
      ...(r.kind === "ss" ? { supplier: "ss", setupFee: r.setupFee, setupLabel: r.setupLabel, embroiderySetupFee: r.embroideryFee, decorationMethod: r.method, decorationDetails: r.decoration } : {}),
      // In-house apparel: the setup charged here (fee × locations), not the browser's number.
      ...(r.kind === "apparel" ? { embroiderySetupFee: r.setupFee, setupFee: r.setupFee, setupLabel: r.setupLabel } : {}),
      // How this item was priced (print, roll-label, custom, ss, apparel): checkout shipping is
      // decided from this, not from the browser's flags.
      priceKind: r.kind,
      serverTotal: round2(r.total),
    });
  }
  return out;
}
