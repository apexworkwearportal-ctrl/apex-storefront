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
//
// Each priced item also gets its staff-only profit line (lib/order-profit.js: what it cost us) and
// its "what the customer was charged" line (lib/charge-breakdown.js: apparel, printing, surcharge,
// setup ...). Those are returned apart from the items (profitLines, chargeLines), because the items
// go on the order document that customers can read; costs (and the garment price, a fixed multiple
// of the supplier cost) never do.
import { adminDb } from "@/lib/firebase-admin";
import { getSsProduct, getSsSettings } from "@/lib/ss-store";
import { cleanPrintPricing, quoteSsItem, SS_MARKUP_MULTIPLIER } from "@/lib/ss-catalog";
import { dtfPrintAreas, dtfSideCount, simpleLineProfit, ssLineProfit } from "@/lib/order-profit";
import { chargedForLine, inHouseApparelChargeLine, itemOptions, simpleChargeLine, ssChargeLine } from "@/lib/charge-breakdown";
import { ssStockProblemInfo } from "@/lib/ss-api";
import { quoteOptionIds, quoteRollLabel } from "@/lib/price-quote";
import { getRollLabelModel } from "@/lib/sinalite-catalog";
import { rollLabelSupplierOptions } from "@/lib/roll-labels";
import { loadProductPageConfig } from "@/lib/product-page-config";
import { buildCustomModel, computeCustomPrice } from "@/lib/custom-product-options";
import { quoteInHouseApparel, ssQuoteErrorInfo, ssQuoteRequest } from "@/lib/apparel-pricing";
import { linePriceChanged } from "@/lib/price-check";

const round2 = (n) => Math.round(n * 100) / 100;
const MAX_JOBS = 100; // print items: how many identical jobs one cart line may hold

// code / params: errors.<code> for the Quebec French site (the cart shows it inside
// errors.cart_item_problem); the English message is unchanged.
class ItemProblem extends Error {
  constructor(message, code = null, params = null) {
    super(message);
    this.code = code;
    this.params = params;
  }
}
const problem = (message, code = null, params = null) => { throw new ItemProblem(message, code, params); };

const plain = (v) => JSON.parse(JSON.stringify(v ?? null, (k, x) => (x && typeof x === "object" && typeof x.toDate === "function" ? x.toDate().toISOString() : x)));

// ── S&S apparel ──────────────────────────────────────────────────────────────────────────────
async function priceSs(item, opts = {}) {
  const [product, settings] = await Promise.all([getSsProduct(String(item.productId)), getSsSettings()]);
  if (!product || (product.isVisible === false && !opts.estimate)) problem("This product is no longer available.", "checkout_item_unavailable");
  // The same body the product page and the cart send to the quote: each placed logo's size, place
  // and turn (the oversize charge is on the combined area of the logos on a side).
  const { colorName, sizeQuantities, logos, method, printMethod, inkColors } = ssQuoteRequest(item);
  // A profit estimate for an old order doesn't ask S&S about stock.
  const short = opts.estimate ? null : await ssStockProblemInfo(product, colorName, sizeQuantities);
  if (short) problem(short.message, short.code, short.params);
  let q;
  try {
    q = quoteSsItem(product, { colorName, sizeQuantities, logos, method, printMethod, inkColors }, settings, { withChargeParts: true });
  } catch (e) {
    if (typeof e?.status === "number") {
      const info = ssQuoteErrorInfo(e);
      problem(e.message, info?.code || null, info?.params || null);
    }
    throw e;
  }
  if (!(q.totalQuantity > 0) || !(q.grandTotal > 0)) problem("Please choose your sizes again.", "apparel_choose_sizes");
  const color = (product.colors || []).find((c) => c.name === colorName);
  const profitArgs = {
    name: item.name || product.name,
    method: q.method,
    sizes: Object.entries(sizeQuantities).map(([size, qty]) => ({ size, qty, cost: Number(color?.sizes?.[size]?.cost) || null })),
    garmentMarkup: SS_MARKUP_MULTIPLIER,
    tierDiscountPercent: q.tierDiscountPercent,
    surchargePerGarment: q.surchargePerGarment,
    oversize: q.oversize,
    printSides: dtfSideCount(logos),
    // Requested logo size per side (raw artwork sizes, not the 6×5 default), for the DTF cost.
    printAreas: dtfPrintAreas(item.artworkFiles),
    printPricing: cleanPrintPricing(settings?.printPricing),
    decoration: q.decoration,
    screen: settings?.screenPrint,
    embroidery: settings?.embroidery,
    setupFee: q.setupFee || 0,
  };
  return { kind: "ss", quantity: q.totalQuantity, price: q.grandTotal / q.totalQuantity, total: q.grandTotal, setupFee: q.setupFee || 0, setupLabel: q.setupLabel || "", embroideryFee: q.embroiderySetupFee || 0, method: q.method, decoration: q.decoration || null, profit: (total) => ssLineProfit({ ...profitArgs, total }), charge: (total) => ssChargeLine({ ...q.chargeParts, name: item.name || product.name, total }) };
}

/** An in-house product's own cost per piece (blank + print), when the admin has entered one. */
function inHouseCostPerPiece(product) {
  for (const v of [product?.costPerPiece, product?.costPrice, product?.cost, product?.pricing?.cost]) {
    const n = parseFloat(v);
    if (Number.isFinite(n) && n > 0) return n;
  }
  return null;
}

// ── Other apparel (apparel_products, or a products doc marked isApparel) ───────────────────────
// The maths is shared with the cart's size editing (lib/apparel-pricing.js quoteInHouseApparel).
function priceApparel(product, item) {
  const r = quoteInHouseApparel(product, item);
  if (r.error) problem(r.error, r.code || null, r.params || null);
  const per = inHouseCostPerPiece(product);
  const profit = (total) => simpleLineProfit({ name: item.name || product.name, kind: "apparel", quantity: r.quantity, total, setupFee: r.setupFee, cost: per === null ? null : per * r.quantity, costPart: "garments", note: per === null ? "No cost entered on this product (garment and print together)" : "Garment and print together" });
  const charge = (total) => inHouseApparelChargeLine({ name: item.name || product.name, quantity: r.quantity, basePrice: r.basePrice, locationUpcharge: r.locationUpcharge, sizeUpcharges: r.sizeUpcharges, discountPercent: r.discountPercent, setupFee: r.setupFee, setupLabel: r.setupLabel, total });
  return { kind: "apparel", quantity: r.quantity, price: r.price, total: r.total, setupFee: r.setupFee, setupLabel: r.setupLabel, profit, charge };
}

async function loadApparelDoc(id) {
  const snap = await adminDb.collection("apparel_products").doc(id).get();
  if (snap.exists) return { id: snap.id, ...plain(snap.data()) };
  return null;
}

// ── Print ─────────────────────────────────────────────────────────────────────────────────────
function jobCount(item) {
  const n = parseInt(item.quantity, 10) || 1;
  if (n < 1 || n > MAX_JOBS) problem("Please check the quantity.", "checkout_item_quantity");
  return n;
}

async function priceCustom(id, doc, item) {
  const config = await loadProductPageConfig(id, doc);
  const product = config.product;
  const model = buildCustomModel(product);
  const sel = item.selectedOptionMap && typeof item.selectedOptionMap === "object" ? item.selectedOptionMap : {};
  for (const [group, optId] of Object.entries(sel)) {
    if (!(model.optionGroups[group] || []).some((o) => o.id === optId)) problem("The options for this item have changed. Please add it to your cart again.", "checkout_item_options_changed");
  }
  const r = computeCustomPrice(product, model.optionGroups, sel, config.customPrintSettings);
  if (!(r?.price > 0)) problem("This combination isn't available. Please add it to your cart again.", "checkout_item_combo_readd");
  const d = parseFloat(product.saleDiscountPercent);
  const price = !isNaN(d) && d > 0 && d < 100 ? round2(r.price * (1 - d / 100)) : r.price;
  const quantity = jobCount(item);
  // Paper + clicks per job (lib/custom-print-pricing.js), before the setup fee and markup.
  const jobCost = Number(r.breakdown?.totalCost);
  const profit = (total) => simpleLineProfit({ name: item.name || product.name, kind: "custom", quantity, total, cost: Number.isFinite(jobCost) ? jobCost * quantity : null, note: "Paper and printing cost" });
  return { kind: "custom", quantity, price, total: price * quantity, selectedOptionMap: sel, profit };
}

async function priceRollLabel(id, model, item) {
  const selection = item.rollLabelSelection && typeof item.rollLabelSelection === "object" ? item.rollLabelSelection : null;
  if (!selection) problem("Please add this item to your cart again so we can confirm its price.", "checkout_item_confirm_price");
  const q = await quoteRollLabel(id, model, selection);
  if (q.status !== 200) problem(q.body?.error || "Please check this item's options.", q.body?.error ? (q.body?.code || null) : "checkout_item_check_options", q.body?.error ? (q.body?.params || null) : null);
  const price = q.body.salePrice ?? q.body.price;
  const quantity = jobCount(item);
  const supplierCost = Number(q.body.rawBaseCost);
  const profit = (total) => simpleLineProfit({ name: item.name, kind: "roll-label", quantity, total, cost: Number.isFinite(supplierCost) ? supplierCost * quantity : null, note: "Supplier price" });
  // The options sent to the supplier with the order are the ones priced here.
  return { kind: "roll-label", quantity, price, total: price * quantity, selectedOptionMap: rollLabelSupplierOptions(model, selection), rollLabelSelection: selection, profit };
}

async function priceOptions(id, item) {
  const sel = item.selectedOptionMap && typeof item.selectedOptionMap === "object" ? item.selectedOptionMap : {};
  const ids = Object.values(sel).map((x) => parseInt(x, 10));
  if (!ids.length || ids.some((n) => !Number.isFinite(n))) problem("Please add this item to your cart again.", "checkout_item_readd");
  const q = await quoteOptionIds(id, ids);
  if (q.status !== 200) problem(q.body?.error || "This combination isn't available.", q.body?.error ? (q.body?.code || null) : "checkout_item_combo_unavailable", q.body?.error ? (q.body?.params || null) : null);
  const price = q.body.salePrice ?? q.body.price;
  const quantity = jobCount(item);
  const supplierCost = Number(q.body.rawBaseCost);
  const profit = (total) => simpleLineProfit({ name: item.name, kind: "print", quantity, total, cost: Number.isFinite(supplierCost) ? supplierCost * quantity : null, note: "Supplier price" });
  return { kind: "print", quantity, price, total: price * quantity, selectedOptionMap: sel, profit };
}

/**
 * Server price of one cart item: { kind, quantity, price (per unit), total, selectedOptionMap?,
 * profit(total) → its staff-only profit line }.
 * opts.estimate: pricing an existing order for its profit (hidden products allowed, no stock check).
 */
async function priceItem(item, opts = {}) {
  const id = String(item?.productId ?? "").trim();
  if (!id || id.length > 100) problem("This product is no longer available.", "checkout_item_unavailable");
  if (/^ss-\d+$/.test(id)) return priceSs(item, opts);

  const snap = await adminDb.collection("products").doc(id).get();
  if (!snap.exists) {
    const apparel = await loadApparelDoc(id);
    if (!apparel || (apparel.isVisible === false && !opts.estimate)) problem("This product is no longer available.", "checkout_item_unavailable");
    return priceApparel(apparel, item);
  }
  const doc = snap.data();
  // Same rule as the apparel page's fallback to the products collection.
  if (doc.isApparel || doc.apparelViews || doc.garmentViews) return priceApparel({ id, ...plain(doc) }, item);
  if (doc.isVisible === false && !opts.estimate) problem("This product is no longer available.", "checkout_item_unavailable");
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
 * profitLines: staff-only cost lines for those items (lib/order-profit.js), same order. Never put
 *           these on the order document or send them to the browser;
 * chargeLines: what the customer was charged for each item, split up (lib/charge-breakdown.js),
 *           same order. Admin only too (kept with the profit record, not on the order);
 * changed:  [{ id, name, was, now }] items whose price in the cart differs from today's price;
 * problems: [{ id, name, message, code?, params? }] items that can't be ordered as they are (code /
 *           params: errors.<code> for the Quebec French site).
 */
export async function priceCart(items) {
  const results = await Promise.all(items.map(async (item) => {
    try {
      return { item, r: await priceItem(item) };
    } catch (e) {
      if (e instanceof ItemProblem) return { item, problem: e.message, problemCode: e.code, problemParams: e.params };
      throw e;
    }
  }));
  const out = { items: [], changed: [], problems: [], profitLines: [], chargeLines: [] };
  for (const { item, r, problem: message, problemCode, problemParams } of results) {
    const name = String(item?.name || "An item").slice(0, 120);
    if (message) {
      out.problems.push({ id: item?.id || null, name, message, ...(problemCode ? { code: problemCode } : {}), ...(problemParams ? { params: problemParams } : {}) });
      continue;
    }
    const was = parseFloat(item.price);
    // Allows for the cart's 4-decimal price per piece (lib/price-check.js), so a big line isn't
    // "updated" on every try; a real change is still caught. The charge is always r.total.
    if (linePriceChanged({ cartPrice: item.price, cartQty: item.quantity, serverPrice: r.price, serverTotal: r.total, serverQty: r.quantity })) {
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
    // Staff-only profit maths: a bug here must never stop a customer paying.
    let line;
    try {
      line = r.profit(round2(r.total));
    } catch (e) {
      console.error("[order-profit] line profit failed:", e?.message);
      line = simpleLineProfit({ name, kind: r.kind, quantity: r.quantity, total: round2(r.total), cost: null, note: "Profit could not be worked out" });
    }
    out.profitLines.push(line);
    out.chargeLines.push(chargeLineFor(r, out.items[out.items.length - 1], round2(r.total)));
  }
  return out;
}

/**
 * The "what the customer was charged" line for a priced item (r: priceItem's result; item: the
 * order item; total: the line's charged total). Never stops a checkout: on a bug, the line is
 * shown as one amount.
 */
function chargeLineFor(r, item, total) {
  try {
    if (typeof r.charge === "function") return r.charge(total);
  } catch (e) {
    console.error("[charge-breakdown] line split failed:", e?.message);
  }
  return simpleChargeLine({ name: item?.name, kind: r.kind === "ss" || r.kind === "apparel" ? "apparel" : r.kind, quantity: r.quantity, total, setupFee: r.kind === "apparel" || r.kind === "ss" ? r.setupFee || 0 : 0, options: itemOptions(item) });
}

/**
 * Staff-only profit line for an item of an existing order, priced with today's costs and settings
 * (no stock check; hidden products are fine). Revenue is what the customer was charged for it
 * (price × quantity on the order). When the item can't be priced today, its cost is unknown.
 */
export async function estimateItemProfit(item) {
  const charged = round2((parseFloat(item?.price) || 0) * (parseInt(item?.quantity, 10) || 0));
  try {
    const r = await priceItem(item, { estimate: true });
    const line = r.profit(charged);
    if (Math.abs(r.total - charged) > 0.01) line.notes.push(`Today's price would be $${round2(r.total).toFixed(2)}`);
    return line;
  } catch (e) {
    const message = e instanceof ItemProblem ? e.message : "Couldn't price this item today";
    if (!(e instanceof ItemProblem)) console.warn("[order-profit] estimate failed:", e?.message);
    return simpleLineProfit({ name: item?.name, kind: item?.supplier === "ss" ? "ss" : item?.isApparel ? "apparel" : "print", quantity: item?.quantity, total: charged, cost: null, note: message });
  }
}

/**
 * "What the customer was charged" for an item of an older order (no split saved at checkout): the
 * item priced again with today's prices and settings, then fitted to what was really charged
 * (the line's serverTotal, or price × quantity on orders from before it was kept). Marked estimated; any gap between today's price and the charge
 * shows as its own part ("priceChange"), so the line still adds up to what was charged.
 */
export async function estimateItemCharge(item) {
  const charged = chargedForLine(item);
  const fallback = () => ({ ...simpleChargeLine({ name: item?.name, kind: item?.supplier === "ss" || item?.isApparel ? "apparel" : "print", quantity: item?.quantity, total: charged, setupFee: item?.isApparel ? parseFloat(item?.setupFee ?? item?.embroiderySetupFee) || 0 : 0, options: itemOptions(item) }), estimated: true });
  if (!(item?.supplier === "ss" || item?.isApparel)) return fallback();
  try {
    const r = await priceItem(item, { estimate: true });
    if (typeof r.charge !== "function") return fallback();
    const line = r.charge(round2(r.total));
    const gap = round2(charged - line.total);
    if (gap !== 0) {
      line.parts = { ...line.parts, priceChange: gap };
      line.total = charged;
      line.unitPrice = line.quantity > 0 ? Math.round((charged / line.quantity) * 10000) / 10000 : 0;
      line.note = [line.note, `Today's price would be $${round2(r.total).toFixed(2)}: the difference is shown as "price since changed"`].filter(Boolean).join(". ");
    }
    return { ...line, estimated: true };
  } catch {
    return fallback();
  }
}
