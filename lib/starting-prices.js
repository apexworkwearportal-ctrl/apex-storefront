// Automatic "starting from" prices for SinaLite print products (server only).
//
// The starting price is the cheapest option combination a customer can pick on the product page.
// Finding it needs SinaLite price calls, so the result is saved and reused:
//
//   search   (SinaLite calls, about once a week per product): coordinate search over the product's
//            option groups. Start from the smallest quantity and slowest turnaround, then try every
//            option of each group while the others stay put and keep whatever lowers the customer
//            price; repeat until a full pass finds nothing cheaper. Options the admin hides are never
//            tried (they aren't in the option model). Saves the supplier cost and the selection.
//   reprice  (no SinaLite calls): customer price + sale from the saved supplier cost with today's
//            markup and sale settings. Runs daily, so markup changes reach the product cards quickly.
//
// Readers: product cards (pricing.startingPrice / pricing.auto in the product doc), the product page
// (its default selection = the saved cheapest selection), the Google feed and structured data
// (computed live from the saved supplier cost, so they always match /api/price).
//
// Storage: production writes products/{id}.pricing; local development writes
// .data/starting-prices.json and never touches live Firestore (STARTING_PRICE_STORE overrides).
import fs from "fs/promises";
import path from "path";
import { adminDb } from "@/lib/firebase-admin";
import {
  customerPrice,
  getPricingContext,
  getProductModel,
  getRollLabelModel,
  getRollLabelSupplierPrice,
  getSupplierPrice,
  resolveAvailability,
} from "@/lib/sinalite-catalog";
import { getSitewisePricingSettings, resolveSaleDiscount } from "@/lib/markup-engine";
import { cheapestCustomSelection, normalizeCustomPrintSettings } from "@/lib/custom-product-options";
import { getCustomPrintSettings } from "@/lib/custom-print-pricing-server";
import { parseQuantity, selectedQuantity } from "@/lib/product-options";
import { rollLabelQuantity } from "@/lib/roll-labels";

const LOCAL_FILE = path.join(process.cwd(), ".data", "starting-prices.json");
export const SEARCH_MAX_AGE_MS = 6.5 * 24 * 60 * 60 * 1000; // searched again after about a week
const SEARCH_CONCURRENCY = 3; // SinaLite price calls at once, per product
const PRODUCTS_AT_ONCE = 2;    // products searched side by side by the job
const QUANTITY_TRIES = 3;      // only the smallest quantities: a bigger order never costs less in total
const MAX_PASSES = 3;
const MAX_CALLS = 400; // safety cap per product
// Bump when the search changes: saved results from an older search are searched again on the next
// job run instead of waiting a week (v2: quantity + turnaround searched together).
const SEARCH_VERSION = 2;

export function startingPriceStoreMode() {
  if (process.env.APEX_LOCAL_PREVIEW === "1") return "local"; // local production preview: never live
  const forced = (process.env.STARTING_PRICE_STORE || "").toLowerCase();
  if (forced === "local" || forced === "firestore") return forced;
  return process.env.NODE_ENV === "production" ? "firestore" : "local";
}

// ---------------------------------------------------------------------------
// Store
// ---------------------------------------------------------------------------

async function readLocal() {
  try {
    return JSON.parse(await fs.readFile(LOCAL_FILE, "utf8")) || {};
  } catch {
    return {};
  }
}

async function writeLocal(data) {
  await fs.mkdir(path.dirname(LOCAL_FILE), { recursive: true });
  await fs.writeFile(LOCAL_FILE, JSON.stringify(data, null, 1));
}

let localWrite = Promise.resolve();

/** Saved results: Map productId -> auto ({ price, salePrice, selection, baseCost, ... }). */
export async function listStartingPrices(products) {
  if (startingPriceStoreMode() === "local") {
    return new Map(Object.entries(await readLocal()));
  }
  const out = new Map();
  if (products) {
    for (const p of products) if (p?.pricing?.auto) out.set(String(p.id), p.pricing.auto);
    return out;
  }
  if (!adminDb) return out;
  const snap = await adminDb.collection("products").get();
  snap.forEach((d) => { const a = d.data()?.pricing?.auto; if (a) out.set(d.id, a); });
  return out;
}

/** The saved result for one product (product doc given = no extra read in production). */
export async function getStartingPrice(productId, productDoc) {
  if (startingPriceStoreMode() === "local") return (await readLocal())[String(productId)] || null;
  if (productDoc) return productDoc.pricing?.auto || null;
  if (!adminDb) return null;
  const snap = await adminDb.collection("products").doc(String(productId)).get();
  return snap.exists ? snap.data()?.pricing?.auto || null : null;
}

async function saveStartingPrice(productId, auto) {
  const id = String(productId);
  if (startingPriceStoreMode() === "local") {
    localWrite = localWrite.then(async () => {
      const all = await readLocal();
      all[id] = auto;
      await writeLocal(all);
    });
    return localWrite;
  }
  if (!adminDb) throw new Error("Firestore is not available.");
  // The product cards read pricing.startingPrice. The sale is not stored as a percentage: cards work
  // it out from today's product / category / site-wide sale, so an ended sale never lingers.
  await adminDb.collection("products").doc(id).set({
    pricing: {
      auto,
      startingPrice: auto.price,
      salePrice: auto.salePrice ?? null,
      saleDiscountPercent: null,
      // In-house (custom) products have no SinaLite cost; Firestore rejects undefined.
      rawBaseCost: auto.baseCost ?? null,
      markupPercent: auto.markupPercent ?? null,
      currency: "CAD",
      priceLastCalculatedAt: new Date(),
    },
  }, { merge: true });
}

// ---------------------------------------------------------------------------
// Price maths
// ---------------------------------------------------------------------------

/** Customer price for a saved supplier cost, with a pricing context (live markup + sale). */
export function priceFromAuto(auto, ctx) {
  if (!ctx) return null;
  if (auto?.kind === "custom") {
    // In-house products: the price is worked out from their own settings; only the sale is applied here.
    if (!(auto.price > 0)) return null;
    const d = resolveSaleDiscount(ctx);
    return { price: auto.price, salePrice: d !== null ? Math.round(auto.price * (1 - d / 100) * 100) / 100 : null, saleDiscountPercent: d, markupPercent: null };
  }
  if (!auto?.baseCost) return null;
  const p = customerPrice(ctx, auto.baseCost, auto.quantity || 1);
  return { price: p.price, salePrice: p.salePrice, saleDiscountPercent: p.saleDiscountPercent, markupPercent: p.markupPercent };
}

const slug = (s) => String(s || "").toLowerCase().trim().replace(/\s+/g, "-").replace(/[^\w-]+/g, "");

/**
 * Pricing contexts for many products from already-loaded docs (same rules as getPricingContext,
 * without a Firestore read per product). Returns (product) => ctx.
 */
export async function bulkPricingContexts() {
  const sitewiseSettings = await getSitewisePricingSettings();
  const byId = new Map();
  const byName = new Map();
  if (adminDb) {
    const snap = await adminDb.collection("categories").get();
    snap.forEach((d) => {
      const c = d.data();
      byId.set(d.id, c);
      if (c?.name && !byName.has(c.name)) byName.set(c.name, c);
    });
  }
  return (product) => {
    const categoryName = product?.categoryOverride || product?.sinalite?.category || null;
    const categoryId = product?.categoryId || (categoryName ? slug(categoryName) : null);
    const category = (categoryId && byId.get(categoryId)) || (categoryName && byName.get(categoryName)) || null;
    const parentCategory = category?.parentId ? byId.get(category.parentId) || null : null;
    return { sitewiseSettings, product, category, parentCategory };
  };
}

// ---------------------------------------------------------------------------
// Search
// ---------------------------------------------------------------------------

async function mapLimit(items, limit, fn) {
  const out = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      try { out[i] = await fn(items[i], i); } catch (e) { out[i] = { error: e.message }; }
    }
  }));
  return out;
}

function signatureOf(model) {
  return model.groups.map((g) => `${g.key}:${g.options.map((o) => o.id).join(",")}`).join("|");
}

/** Start: smallest quantity, slowest turnaround, the model's defaults for everything else. */
function startSelection(model) {
  const sel = { ...model.defaultSelections };
  for (const g of model.groups) {
    if (!g.options.length) continue;
    if (g.kind === "quantity") sel[g.key] = [...g.options].sort((a, b) => parseQuantity(a.name) - parseQuantity(b.name))[0].id;
  }
  return sel;
}

/**
 * Find the cheapest option combination of a SinaLite product (SinaLite price calls, read-only).
 * Returns the auto record to save.
 */
export async function searchCheapest(productId) {
  const id = String(productId);
  const startedAt = Date.now();
  const ctx = await getPricingContext(id);

  // In-house products: every combination is priced locally (the same code as the product page).
  if (ctx.product?.isCustom) return customAuto(ctx, startedAt);

  // Roll labels: typed-in sizes, not a list of options; the starting price is their defaults.
  const roll = await getRollLabelModel(id);
  if (roll) {
    const supplier = await getRollLabelSupplierPrice(id, roll, roll.defaults || {});
    if (!supplier.ok || !supplier.available) throw new Error("The roll label's default size can't be priced.");
    const quantity = rollLabelQuantity(roll, roll.defaults || {}) || 1;
    const auto = { kind: "roll-label", baseCost: supplier.baseCost, quantity, selection: roll.defaults || {}, optionIds: [], calls: 1 };
    return finish(auto, ctx, startedAt);
  }

  const model = await getProductModel(id);
  if (!model.groups.length) throw new Error("This product has no options to price.");
  let calls = 0;
  const priceCache = new Map();
  const evaluate = async (sel) => {
    const ids = model.groups.map((g) => sel[g.key]).filter((v) => v !== undefined);
    if (ids.length !== model.groups.length) return null;
    const key = [...ids].sort().join(",");
    if (priceCache.has(key)) return priceCache.get(key);
    if (calls >= MAX_CALLS) return null;
    calls += 1;
    const s = await getSupplierPrice(id, ids);
    const quantity = selectedQuantity(model, sel) || 1;
    const r = s.available
      ? { sel, ids, baseCost: s.baseCost, quantity, price: customerPrice(ctx, s.baseCost, quantity).price }
      : null;
    priceCache.set(key, r);
    return r;
  };

  // SinaLite often offers a turnaround only for some quantities (e.g. 5–6 days only from 250 up), so
  // quantity and turnaround are searched together: every turnaround at each of the smallest
  // quantities. Changing one at a time can get stuck on a big default quantity (product 97 showed
  // $918 for 250 signs while 1 sign was $11.84).
  const qtyGroup = model.groups.find((g) => g.kind === "quantity" && g.options.length);
  const turnGroup = model.groups.find((g) => g.kind === "turnaround" && g.options.length);
  const smallQtys = qtyGroup ? [...qtyGroup.options].sort((a, b) => parseQuantity(a.name) - parseQuantity(b.name)).slice(0, QUANTITY_TRIES) : [null];
  const qtyTurnPairs = (sel) => smallQtys.flatMap((q) => (turnGroup ? turnGroup.options : [null]).map((t) => ({
    ...sel, ...(q ? { [qtyGroup.key]: q.id } : {}), ...(t ? { [turnGroup.key]: t.id } : {}),
  })));
  const cheapestOf = (list) => list.filter((t) => t && !t.error).sort((a, b) => a.price - b.price)[0] || null;

  let first = cheapestOf(await mapLimit(qtyTurnPairs(startSelection(model)), SEARCH_CONCURRENCY, evaluate));
  if (!first) first = await evaluate({ ...model.defaultSelections });
  if (!first) {
    // Start isn't available: try every option of each group from the start until one prices.
    const start = startSelection(model);
    for (const g of model.groups) {
      const tries = await mapLimit(g.options, SEARCH_CONCURRENCY, (o) => evaluate({ ...start, [g.key]: o.id }));
      first = tries.filter((t) => t && !t.error).sort((a, b) => a.price - b.price)[0] || null;
      if (first) break;
    }
  }
  if (!first) {
    // Options that only work together: let the product page's own availability finder pick one.
    const found = await resolveAvailability(id, startSelection(model)).catch(() => null);
    if (found?.available && found.selection) first = await evaluate(found.selection);
  }
  if (!first) throw new Error("No priceable option combination found near the defaults.");

  // Downhill search from a starting point: change one option at a time (plus quantity and
  // turnaround together) and keep anything cheaper, until a full pass finds nothing.
  let passes = 0;
  const descend = async (start) => {
    let best = start;
    for (let pass = 0; pass < MAX_PASSES; pass++, passes++) {
      let improved = false;
      for (const g of model.groups) {
        if (g.options.length < 2) continue;
        const candidates = g.kind === "quantity"
          ? [...g.options].sort((a, b) => parseQuantity(a.name) - parseQuantity(b.name)).slice(0, QUANTITY_TRIES)
          : g.options;
        const tries = await mapLimit(
          candidates.filter((o) => o.id !== String(best.sel[g.key])),
          SEARCH_CONCURRENCY,
          (o) => evaluate({ ...best.sel, [g.key]: o.id }),
        );
        // Lower price wins; on a tie keep the current pick (stable, no flip-flopping).
        const cheaper = tries.filter((t) => t && !t.error && t.price < best.price - 0.0001).sort((a, b) => a.price - b.price)[0];
        if (cheaper) { best = cheaper; improved = true; }
      }
      // Quantity and turnaround together (a smaller quantity may need a different turnaround).
      if (qtyGroup || turnGroup) {
        const pair = cheapestOf(await mapLimit(qtyTurnPairs(best.sel), SEARCH_CONCURRENCY, evaluate));
        if (pair && pair.price < best.price - 0.0001) { best = pair; improved = true; }
      }
      if (!improved) break;
    }
    return best;
  };
  // Several starting points (cheap combinations can sit in different corners of the options);
  // the cheapest end result wins, so adding a start can never make the price worse.
  const previous = await getStartingPrice(id, ctx.product || {}).catch(() => null);
  const starts = [first, await evaluate(startSelection(model)), await evaluate({ ...model.defaultSelections }),
    previous?.kind === "sinalite" && previous.selection ? await evaluate({ ...startSelection(model), ...previous.selection }) : null]
    .filter((x, i, all) => x && all.findIndex((y) => y && y.ids.join() === x.ids.join()) === i);
  let best = null;
  for (const st of starts) {
    const r = await descend(st);
    if (!best || r.price < best.price - 0.0001) best = r;
  }

  // Safety net: the starting price must be for one of the smallest quantities. If none of them
  // could be priced with any turnaround, say so instead of quietly showing a bulk price.
  if (qtyGroup && !smallQtys.some((q) => q.id === String(best.sel[qtyGroup.key]))) {
    const found = await resolveAvailability(id, { ...best.sel, [qtyGroup.key]: smallQtys[0].id }).catch(() => null);
    const alt = found?.available && found.selection ? await evaluate(found.selection) : null;
    if (alt && alt.price < best.price - 0.0001) best = alt;
  }
  const smallestQty = qtyGroup ? parseQuantity(smallQtys[0].name) : null;
  const warning = smallestQty && best.quantity > smallestQty * 10
    ? `Starting price uses quantity ${best.quantity}: smaller quantities couldn't be priced.`
    : null;

  const labels = {};
  const specs = [];
  for (const g of model.groups) {
    const o = g.options.find((x) => x.id === String(best.sel[g.key]));
    if (o) labels[g.label || g.key] = o.label || o.name;
    // What the customer can choose (for Google's product details), without another SinaLite call.
    if (g.options.length) {
      const name = (x) => x.label || x.name;
      specs.push({ kind: g.kind, label: g.label || g.key, count: g.options.length, first: name(g.options[0]), last: name(g.options[g.options.length - 1]), picked: o ? name(o) : "", choices: g.options.length <= 8 ? g.options.map(name) : [] });
    }
  }
  const auto = {
    kind: "sinalite",
    baseCost: best.baseCost,
    quantity: best.quantity,
    selection: Object.fromEntries(model.groups.map((g) => [g.key, String(best.sel[g.key])])),
    optionIds: best.ids.map(String),
    labels,
    specs,
    signature: signatureOf(model),
    searchVersion: SEARCH_VERSION,
    warning,
    calls,
    passes: passes + 1,
  };
  return finish(auto, ctx, startedAt);
}

async function customAuto(ctx, startedAt) {
  const settings = normalizeCustomPrintSettings(await getCustomPrintSettings());
  const c = cheapestCustomSelection(ctx.product, settings);
  if (!c) throw new Error("This in-house product has no priceable option combination.");
  const auto = { kind: "custom", price: c.price, quantity: c.quantity, selection: c.selection, labels: c.labels, specs: c.specs, calls: 0 };
  const now = new Date().toISOString();
  return { ...auto, ...priceFromAuto(auto, ctx), searchedAt: now, pricedAt: now, ms: Date.now() - startedAt };
}

function finish(auto, ctx, startedAt) {
  const now = new Date().toISOString();
  return { ...auto, ...priceFromAuto(auto, ctx), searchedAt: now, pricedAt: now, ms: Date.now() - startedAt };
}

/** Search one product and save the result. */
export async function refreshStartingPrice(productId) {
  const auto = await searchCheapest(productId);
  await saveStartingPrice(productId, auto);
  return auto;
}

/** Recompute customer prices from saved supplier costs (no SinaLite calls). Returns count changed. */
export async function repriceAll() {
  const getCtx = await bulkPricingContexts();
  const customSettings = normalizeCustomPrintSettings(await getCustomPrintSettings());
  const saved = startingPriceStoreMode() === "local" ? await listStartingPrices() : null;
  let changed = 0;
  if (!adminDb) return changed;
  const snap = await adminDb.collection("products").get();
  const updates = [];
  snap.forEach((d) => {
    const product = { id: d.id, ...d.data() };
    let auto = saved ? saved.get(d.id) : product.pricing?.auto;
    if (product.isCustom && auto) {
      const c = cheapestCustomSelection(product, customSettings);
      if (c) auto = { ...auto, price: c.price, quantity: c.quantity, selection: c.selection, labels: c.labels, specs: c.specs };
      const p = priceFromAuto(auto, getCtx(product));
      if (p && (p.price !== (saved ? saved.get(d.id) : product.pricing?.auto)?.price || (p.salePrice ?? null) !== (auto.salePrice ?? null) || JSON.stringify(auto.selection) !== JSON.stringify((saved ? saved.get(d.id) : product.pricing?.auto)?.selection))) {
        updates.push([d.id, { ...auto, ...p, pricedAt: new Date().toISOString() }]);
      }
      return;
    }
    if (!auto?.baseCost) return;
    const p = priceFromAuto(auto, getCtx(product));
    if (!p) return;
    if (p.price !== auto.price || (p.salePrice ?? null) !== (auto.salePrice ?? null) || p.markupPercent !== auto.markupPercent) {
      updates.push([d.id, { ...auto, ...p, pricedAt: new Date().toISOString() }]);
    }
  });
  for (const [id, auto] of updates) { await saveStartingPrice(id, auto); changed += 1; }
  return changed;
}

/**
 * The scheduled job: reprice everything, then search the products whose search is oldest (never
 * searched first) until the time budget runs out. Products that are hidden or custom are skipped.
 */
export async function runStartingPriceJob({ budgetMs = 200_000, onlyIds = null, force = false, onProgress } = {}) {
  const started = Date.now();
  const result = { repriced: 0, searched: [], failed: [], remaining: 0, storeMode: startingPriceStoreMode() };
  if (!adminDb) throw new Error("Firestore is not available.");
  const snap = await adminDb.collection("products").get();
  const saved = await listStartingPrices(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
  const due = [];
  snap.forEach((d) => {
    const p = d.data();
    if (onlyIds && !onlyIds.includes(d.id)) return;
    if (!onlyIds && (p.isVisible === false || p.isActive === false || (!p.isCustom && p.sinalite && p.sinalite.enabled === 0))) return;
    const a = saved.get(d.id);
    const stale = a?.kind === "sinalite" && (a.searchVersion || 1) < SEARCH_VERSION;
    const age = a?.searchedAt && !stale ? Date.now() - Date.parse(a.searchedAt) : Infinity;
    if (force || onlyIds || age > SEARCH_MAX_AGE_MS) due.push({ id: d.id, name: p.name || p.sinalite?.name || d.id, age });
  });
  due.sort((a, b) => b.age - a.age);

  let next = 0;
  await Promise.all(Array.from({ length: PRODUCTS_AT_ONCE }, async () => {
    while (next < due.length && Date.now() - started <= budgetMs) {
      const item = due[next++];
      try {
        const auto = await refreshStartingPrice(item.id);
        result.searched.push({ id: item.id, name: item.name, price: auto.price, salePrice: auto.salePrice, calls: auto.calls, ...(auto.warning ? { warning: auto.warning } : {}) });
        onProgress?.({ status: "updated", ...result.searched.at(-1) });
      } catch (e) {
        result.failed.push({ id: item.id, name: item.name, reason: e.message });
        onProgress?.({ status: "failed", id: item.id, name: item.name, reason: e.message });
      }
    }
  }));
  result.remaining = due.length - result.searched.length - result.failed.length;
  if (!onlyIds) result.repriced = await repriceAll();
  result.ms = Date.now() - started;
  return result;
}

/**
 * The starting price customers see everywhere (category cards, the product page, its structured
 * data): the saved cheapest selection, priced from the shared SinaLite price cache with the shared
 * pricing context. That is exactly what /api/price returns for the same selection, so a card and the
 * product page can never show two different numbers. Null when it can't be priced.
 */
export async function shownStartingPrice(productId, auto) {
  if (!auto) return null;
  const id = String(productId);
  const ctx = await getPricingContext(id);
  const quote = (baseCost) => {
    const p = customerPrice(ctx, baseCost, auto.quantity || 1);
    return { price: p.price, salePrice: p.salePrice, saleDiscountPercent: p.saleDiscountPercent, markupPercent: p.markupPercent, baseCost };
  };
  if (auto.kind === "sinalite" && auto.optionIds?.length) {
    const s = await getSupplierPrice(id, auto.optionIds);
    return s.available ? quote(s.baseCost) : null;
  }
  if (auto.kind === "roll-label") {
    const roll = await getRollLabelModel(id);
    const s = roll ? await getRollLabelSupplierPrice(id, roll, auto.selection || {}) : null;
    return s?.ok && s.available ? quote(s.baseCost) : null;
  }
  if (auto.kind === "custom" || ctx.product?.isCustom) {
    // In-house products: worked out from today's settings, like the product page does.
    const c = await customAuto(ctx, Date.now()).catch(() => null);
    return c ? { price: c.price, salePrice: c.salePrice ?? null, saleDiscountPercent: c.saleDiscountPercent ?? null, markupPercent: null } : null;
  }
  return priceFromAuto(auto, ctx);
}

/**
 * Daily SinaLite check (run right after the SinaLite caches are cleared, lib/site-refresh.js): price
 * every product's saved cheapest selection again and save the new supplier cost where it changed,
 * so the Google feed and structured data agree with the pages. Returns { checked, changed, failed }.
 */
export async function recheckSavedCosts({ concurrency = 4 } = {}) {
  const out = { checked: 0, changed: [], failed: [] };
  if (!adminDb) throw new Error("Firestore is not available.");
  const snap = await adminDb.collection("products").get();
  const docs = snap.docs.filter((d) => { const p = d.data(); return p.isVisible !== false && p.isActive !== false && !p.isCustom; });
  const saved = await listStartingPrices(docs.map((d) => ({ id: d.id, ...d.data() })));
  const todo = docs.map((d) => [d.id, saved.get(d.id)]).filter(([, a]) => a && (a.kind === "sinalite" || a.kind === "roll-label") && a.baseCost);
  let next = 0;
  await Promise.all(Array.from({ length: concurrency }, async () => {
    while (next < todo.length) {
      const [id, auto] = todo[next++];
      try {
        const p = await shownStartingPrice(id, auto);
        out.checked += 1;
        if (!p) { out.failed.push({ id, reason: "No longer available with its saved options" }); continue; }
        if (p.baseCost !== auto.baseCost) {
          await saveStartingPrice(id, { ...auto, baseCost: p.baseCost, price: p.price, salePrice: p.salePrice, saleDiscountPercent: p.saleDiscountPercent, markupPercent: p.markupPercent, pricedAt: new Date().toISOString() });
          out.changed.push({ id, from: auto.baseCost, to: p.baseCost });
        }
      } catch (e) {
        out.failed.push({ id, reason: e.message });
      }
    }
  }));
  return out;
}
