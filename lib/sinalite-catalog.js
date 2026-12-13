// Server-only helpers around the SinaLite client: cached option models, a price lookup
// that understands SinaLite's "N/A" responses, and availability resolution.
// Read-only towards SinaLite (GET details, POST price). Never places orders.
import { getProductDetails, getPrice } from "@/lib/sinalite";
import { adminDb } from "@/lib/firebase-admin";
import { getSitewisePricingSettings, calculateSellingPrice } from "@/lib/markup-engine";
import {
  buildOptionModel,
  findGroupKey,
  parseQuantity,
  parseTurnaroundDays,
  selectedQuantity,
} from "@/lib/product-options";
import { buildRollLabelModel, rollLabelIssues, rollLabelSupplierOptions } from "@/lib/roll-labels";
import { TAGS, sharedCache } from "@/lib/cache-tags";

const DAY_MS = 24 * 60 * 60 * 1000;
const CATALOG_TTL_MS = DAY_MS;
const PRICE_CONCURRENCY = 6;

// Writing the processed catalog to Firestore `sinaliteCatalog/{productId}` is opt-in.
// It stays off unless SINALITE_CATALOG_FIRESTORE_CACHE=true, so local development
// (which points at live Firestore) only ever uses the in-memory cache.
const FIRESTORE_CACHE_ENABLED = process.env.SINALITE_CATALOG_FIRESTORE_CACHE === "true";

// Option lists, supplier prices and pricing contexts live in the shared cache (lib/cache-tags.js), so
// every server and every page read the same values until they are deliberately cleared. Only
// requests already in flight are shared in memory (one SinaLite call for many waiting visitors).
const memory = globalThis.__apexSinaliteInflight || (globalThis.__apexSinaliteInflight = { inflight: new Map() });

function once(key, fn) {
  if (memory.inflight.has(key)) return memory.inflight.get(key);
  const p = fn().finally(() => memory.inflight.delete(key));
  memory.inflight.set(key, p);
  return p;
}

/** Group SinaLite details[0] into { [group]: [{id, name}] }, skipping hidden options. */
export function groupSinaliteOptions(details) {
  const rawGroups = {};
  for (const opt of (Array.isArray(details) ? details[0] : null) || []) {
    if (opt.hidden) continue;
    // Roll labels use a different format (see lib/roll-labels.js); they have no option groups.
    if (opt.option_id !== undefined && opt.html_type !== undefined) continue;
    const groupName = opt.group || "Options";
    (rawGroups[groupName] ||= []).push({ id: String(opt.id), name: opt.name });
  }
  return rawGroups;
}

async function readFirestoreCatalog(productId) {
  if (!FIRESTORE_CACHE_ENABLED || !adminDb) return null;
  try {
    const snap = await adminDb.collection("sinaliteCatalog").doc(String(productId)).get();
    if (!snap.exists) return null;
    const data = snap.data();
    if (!data?.rawGroups || Date.now() - (data.fetchedAt || 0) > CATALOG_TTL_MS) return null;
    if (!("rollLabel" in data)) return null; // written before roll-label support: refetch
    return { rawGroups: data.rawGroups, rollLabel: data.rollLabel || null, fetchedAt: data.fetchedAt };
  } catch (e) {
    console.warn("sinaliteCatalog read failed:", e.message);
    return null;
  }
}

async function writeFirestoreCatalog(productId, entry) {
  if (!FIRESTORE_CACHE_ENABLED || !adminDb) return;
  try {
    await adminDb.collection("sinaliteCatalog").doc(String(productId)).set(entry);
  } catch (e) {
    console.warn("sinaliteCatalog write failed:", e.message);
  }
}

async function loadCatalogEntry(id) {
  const fromStore = await readFirestoreCatalog(id);
  if (fromStore) return fromStore;
  const details = await getProductDetails(id);
  const entry = { rawGroups: groupSinaliteOptions(details), rollLabel: buildRollLabelModel(details), fetchedAt: Date.now() };
  await writeFirestoreCatalog(id, entry);
  return entry;
}

/** Processed supplier catalog entry (shared cache, cleared by the daily SinaLite check). */
async function getCatalogEntry(productId) {
  const id = String(productId);
  return once(`catalog:${id}`, () => sharedCache(loadCatalogEntry, ["sinalite-catalog", id], [TAGS.catalog, TAGS.catalogOf(id)], id));
}

/** Supplier option groups for a product (empty for roll labels). */
export async function getRawGroups(productId) {
  return (await getCatalogEntry(productId)).rawGroups;
}

/** Roll-label model (lib/roll-labels.js) when the product is a roll label, else null. */
export async function getRollLabelModel(productId) {
  return (await getCatalogEntry(productId)).rollLabel || null;
}

/**
 * Supplier price for a roll-label selection, validated first (SinaLite does not validate).
 * Returns { ok: false, issues } | { ok: true, available, baseCost, raw, supplierOptions }.
 */
export async function getRollLabelSupplierPrice(productId, model, selection) {
  const issues = rollLabelIssues(model, selection);
  if (Object.keys(issues).length) return { ok: false, issues };
  const supplierOptions = rollLabelSupplierOptions(model, selection);
  const optionsKey = JSON.stringify(Object.keys(supplierOptions).sort().map((k) => [k, supplierOptions[k]]));
  const id = String(productId);
  return once(`price:${id}|roll|${optionsKey}`, () => sharedCache(async (pid, opts) => {
    const raw = await getPrice(parseInt(pid, 10), opts);
    const baseCost = parseSinaliteBaseCost(raw);
    return { ok: true, supplierOptions: opts, available: baseCost !== null, baseCost, raw };
  }, ["sinalite-price-roll", id, optionsKey], [TAGS.prices, TAGS.priceOf(id)], id, supplierOptions));
}

async function loadPricingContext(id) {
  // A failed read throws instead of carrying on with default markup: a wrong price must never be
  // cached. The page or price request fails, and a cached page keeps its last good copy.
  const sitewiseSettings = await getSitewisePricingSettings();
  let product = null;
  let category = null;
  let parentCategory = null;
  if (adminDb) {
    const pSnap = await adminDb.collection("products").doc(id).get();
    if (pSnap.exists) product = pSnap.data();
    const categoryName = product?.categoryOverride || product?.sinalite?.category || null;
    const categoryId = product?.categoryId || (categoryName ? categoryName.toLowerCase().trim().replace(/s+/g, "-").replace(/[^w-]+/g, "") : null);
    if (categoryId) {
      const cSnap = await adminDb.collection("categories").doc(categoryId).get();
      if (cSnap.exists) category = cSnap.data();
    }
    if (!category && categoryName) {
      const q = await adminDb.collection("categories").where("name", "==", categoryName).limit(1).get();
      if (!q.empty) category = q.docs[0].data();
    }
    if (category?.parentId) {
      const parentSnap = await adminDb.collection("categories").doc(category.parentId).get();
      if (parentSnap.exists) parentCategory = parentSnap.data();
    }
  }
  // Plain JSON (the shared cache stores JSON; Firestore timestamps become ISO strings).
  return JSON.parse(JSON.stringify({ sitewiseSettings, product, category, parentCategory }, (k, v) => (v && typeof v === "object" && typeof v.toDate === "function" ? v.toDate().toISOString() : v)));
}

/** Product doc + category docs + sitewise settings used by the markup engine (shared cache, cleared on admin changes). */
export async function getPricingContext(productId) {
  const id = String(productId);
  return once(`context:${id}`, () => sharedCache(loadPricingContext, ["pricing-context", id], [TAGS.pricing, TAGS.pricingOf(id)], id));
}

/** Option model for a SinaLite product with its admin overrides applied. */
export async function getProductModel(productId) {
  const [rawGroups, ctx] = await Promise.all([getRawGroups(productId), getPricingContext(productId)]);
  return buildOptionModel(rawGroups, ctx.product?.optionOverrides || {});
}

/** Parse a SinaLite price response. Returns a number > 0, or null when unavailable. */
export function parseSinaliteBaseCost(raw) {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === "object" && raw.error) return null;
  let v = NaN;
  if (typeof raw === "number") v = raw;
  else if (typeof raw.price === "number" || typeof raw.price === "string") v = parseFloat(raw.price);
  else if (raw.price && typeof raw.price === "object") v = parseFloat(raw.price.price ?? raw.price.amount);
  else if (raw.amount !== undefined) v = parseFloat(raw.amount);
  else if (raw.storePrice !== undefined) v = parseFloat(raw.storePrice);
  return Number.isFinite(v) && v > 0 ? v : null;
}

/**
 * Supplier price for a full option-id list (shared cache, cleared by the daily SinaLite check).
 * Returns { available: true, baseCost, raw } or { available: false, raw }.
 */
export async function getSupplierPrice(productId, optionIds) {
  const ids = optionIds.map((x) => parseInt(x, 10)).sort((a, b) => a - b);
  const id = String(productId);
  return once(`price:${id}|${ids.join(",")}`, () => sharedCache(async (pid, list) => {
    const raw = await getPrice(parseInt(pid, 10), list);
    const baseCost = parseSinaliteBaseCost(raw);
    return baseCost === null ? { available: false, raw } : { available: true, baseCost, raw };
  }, ["sinalite-price", id, ids.join(",")], [TAGS.prices, TAGS.priceOf(id)], id, ids));
}

/** Customer price (markup + sale) for a base cost, same math as /api/price. */
export function customerPrice(ctx, baseCost, quantity) {
  const calculated = calculateSellingPrice({
    baseCost,
    quantity: quantity || 1,
    product: ctx.product,
    category: ctx.category,
    parentCategory: ctx.parentCategory,
    sitewiseSettings: ctx.sitewiseSettings,
  });
  return {
    price: calculated.finalPrice,
    salePrice: calculated.salePrice ?? null,
    saleDiscountPercent: calculated.saleDiscountPercent ?? null,
    markupPercent: calculated.markupPercent,
    markupAmount: calculated.markupAmount,
  };
}

async function mapLimit(items, limit, fn) {
  const results = new Array(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      try {
        results[i] = await fn(items[i], i);
      } catch (e) {
        results[i] = { error: e.message };
      }
    }
  });
  await Promise.all(workers);
  return results;
}

function idsFor(model, selection) {
  return model.groups.map((g) => selection[g.key]).filter((v) => v !== undefined);
}

function nearestFirst(options, currentId, valueOf) {
  const cur = options.find((o) => o.id === currentId);
  const base = cur ? valueOf(cur) : 0;
  return [...options].sort((a, b) => Math.abs(valueOf(a) - base) - Math.abs(valueOf(b) - base));
}

/**
 * Make a selection valid and describe what is available around it.
 * - Fills missing groups with defaults.
 * - If the combination can't be priced, tries other turnarounds, then the nearest
 *   quantities, then the default finishing options, and returns the first that prices.
 * - Prices every quantity at the chosen turnaround (for "250 — $0.19/unit" labels)
 *   and every turnaround at the chosen quantity (to grey out unavailable ones).
 */
export async function resolveAvailability(productId, requestedSelection = {}) {
  // Roll labels are priced one selection at a time through /api/price.
  if (await getRollLabelModel(productId)) {
    return { available: true, selection: requestedSelection, corrected: false, quantities: {}, turnarounds: {}, options: {} };
  }
  const model = await getProductModel(productId);
  const ctx = await getPricingContext(productId);
  const qtyKey = findGroupKey(model, "quantity");
  const turnKey = findGroupKey(model, "turnaround");

  const selection = { ...model.defaultSelections };
  for (const g of model.groups) {
    const want = requestedSelection?.[g.key];
    if (want !== undefined && g.options.some((o) => o.id === String(want))) selection[g.key] = String(want);
  }

  const tryPrice = async (sel) => (await getSupplierPrice(productId, idsFor(model, sel))).available;

  const qtyOptions = qtyKey ? model.optionGroups[qtyKey] : [];
  const turnOptions = turnKey ? model.optionGroups[turnKey] : [];
  let corrected = false;

  if (!(await tryPrice(selection))) {
    corrected = true;
    const candidates = [];
    const qtyOrder = qtyKey ? nearestFirst(qtyOptions, selection[qtyKey], (o) => parseQuantity(o.name)) : [null];
    // Slowest (cheapest) turnaround first, so a corrected selection lands on the lowest price.
    const turnOrder = turnKey ? [...turnOptions].sort((a, b) => parseTurnaroundDays(b.name) - parseTurnaroundDays(a.name)) : [null];
    const finishingResets = [selection];
    const defaultsForRest = { ...selection };
    for (const g of model.groups) {
      if (g.kind === "finishing" || g.kind === "paper") defaultsForRest[g.key] = model.defaultSelections[g.key];
    }
    finishingResets.push(defaultsForRest);

    for (const baseSel of finishingResets) {
      for (const q of qtyOrder) {
        for (const t of turnOrder) {
          const c = { ...baseSel };
          if (q) c[qtyKey] = q.id;
          if (t) c[turnKey] = t.id;
          candidates.push(c);
        }
      }
    }
    // Probe candidates in small batches, keeping order of preference.
    let found = null;
    for (let i = 0; i < candidates.length && !found; i += PRICE_CONCURRENCY) {
      const batch = candidates.slice(i, i + PRICE_CONCURRENCY);
      const ok = await mapLimit(batch, PRICE_CONCURRENCY, (c) => tryPrice(c));
      const idx = ok.findIndex((x) => x === true);
      if (idx !== -1) found = batch[idx];
      if (i > 120) break; // safety valve: never probe more than ~126 combinations
    }
    if (!found) {
      return { available: false, selection, corrected, quantities: {}, turnarounds: {} };
    }
    Object.assign(selection, found);
  }

  // Price every quantity at the chosen turnaround and every turnaround at the chosen quantity.
  const quantity = selectedQuantity(model, selection);
  const describe = (result, qty) => {
    if (!result?.available) return null;
    const p = customerPrice(ctx, result.baseCost, qty);
    const effective = p.salePrice ?? p.price;
    return { price: p.price, salePrice: p.salePrice, unitPrice: qty > 0 ? Math.round((effective / qty) * 10000) / 10000 : null };
  };

  const [qtyResults, turnResults] = await Promise.all([
    mapLimit(qtyOptions, PRICE_CONCURRENCY, (o) => getSupplierPrice(productId, idsFor(model, { ...selection, [qtyKey]: o.id }))),
    mapLimit(turnOptions, PRICE_CONCURRENCY, (o) => getSupplierPrice(productId, idsFor(model, { ...selection, [turnKey]: o.id }))),
  ]);

  const quantities = {};
  qtyOptions.forEach((o, i) => { quantities[o.id] = describe(qtyResults[i], parseQuantity(o.name)); });
  const turnarounds = {};
  turnOptions.forEach((o, i) => { turnarounds[o.id] = describe(turnResults[i], quantity); });

  // Price every option of the other card groups (Printing, Corners, …) at the current
  // selection, so the page can show "+$4.20" differences and grey out unavailable ones.
  const cardGroups = model.groups.filter((g) => g.visible && g.display === "cards" && g.kind !== "quantity" && g.kind !== "turnaround");
  const cardJobs = cardGroups.flatMap((g) => g.options.map((o) => ({ g, o })));
  const cardResults = await mapLimit(cardJobs, PRICE_CONCURRENCY, ({ g, o }) =>
    getSupplierPrice(productId, idsFor(model, { ...selection, [g.key]: o.id })));
  const options = {};
  cardJobs.forEach(({ g, o }, i) => { (options[g.key] ||= {})[o.id] = describe(cardResults[i], quantity); });
  if (turnKey) options[turnKey] = turnarounds;
  if (qtyKey) options[qtyKey] = quantities;

  return { available: true, selection, corrected, quantities, turnarounds, options };
}
