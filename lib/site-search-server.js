// Server only (read-only): the site search index (lib/site-search.js) built from the same short
// memory lists the shop pages use (lib/live-lists.js, lib/apparel-browse.js), and the search answer
// for POST /api/search.
//
// The index is remembered together with the lists it came from: when a list is read again (at most
// LIST_MS later, or at once after an admin change on this server) the index is rebuilt from it.
// Only visible products are indexed: print products the shop shows (lib/print-visibility.js) and
// visible apparel (S&S in its customer-safe form + the Apparel Catalog). Results carry customer
// prices and photos only: no costs, no supplier names.
import { after } from "next/server";
import { adminDb } from "@/lib/firebase-admin";
import { LIST_MS, inOrderBy, listCollection, listReadAt } from "@/lib/live-lists";
import { remember, rememberedNow } from "@/lib/memory-cache";
import { apparelCardsById, loadApparelSources, shopCard } from "@/lib/apparel-browse";
import { COLOR_FAMILIES, taxonomyLabel } from "@/lib/apparel-taxonomy";
import { buildCategoryIndex, productCategoryIds } from "@/lib/category-match";
import { applyPrintOverlay } from "@/lib/print-taxonomy-overlay";
import { cleanCustomerText, displayCategoryName, isShownPrintProduct } from "@/lib/print-visibility";
import { getProductImage } from "@/lib/product-image";
import { cardStartingPrice, withLocalStartingPrices } from "@/lib/starting-price-display";
import { listStartingPrices, startingPriceStoreMode } from "@/lib/starting-prices";
import { isLocalMachine } from "@/lib/local-preview";
import { buildSearchIndex, searchDetailed, searchDoc } from "@/lib/site-search";

const SS_IMAGE = "https://cdn.ssactivewear.com/Images/Color/";
const PRINT_FALLBACK_IMAGE = "https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?q=80&w=600&auto=format&fit=crop";
const METHOD_WORDS = { dtf: "DTF print full colour transfer", screen: "screen printing screen printed", embroidery: "embroidery embroidered" };
// Supplier wording never shown or searched (S&S tags such as "S&S Exclusive Brands").
const SUPPLIER_TEXT = /s\s*&\s*s|sinalite|ss activewear|exclusive brands?/i;

const str = (v) => (typeof v === "string" ? v : typeof v === "number" ? String(v) : "");
const arr = (v) => (Array.isArray(v) ? v : v ? [v] : []);
const names = (v) => arr(v).map((x) => (typeof x === "string" ? x : x?.name || x?.label || "")).filter(Boolean);
const idWords = (v) => str(v).replace(/^sub-/, "").replace(/[-_]+/g, " ");
const familyOf = (name) => COLOR_FAMILIES.find((f) => f.re.test(String(name || "").toLowerCase()))?.name || "";
const colorPhoto = (c) => {
  const url = str(c?.views?.front?.image) || str(c?.image) || str(c?.modelImage);
  return url && !/^https?:\/\//.test(url) ? SS_IMAGE + url : url;
};

/** An apparel product's card for the results grid (components/ApparelCard.js), kept small. */
function apparelResultCard(card) {
  const c = shopCard(card);
  const colors = Array.isArray(c.colors) ? c.colors : [];
  return { ...c, colors: colors.filter((x) => x && x.hex).slice(0, 6), _colorCount: c._colorCount ?? colors.length };
}

function apparelDoc(product, stored, card, order) {
  const paths = Array.isArray(product.categoryPaths) ? product.categoryPaths : [];
  const sizeSkus = new Map(); // colour name -> its size SKUs (S&S, as stored)
  for (const c of arr(stored?.colors)) {
    const skus = Object.values(c?.sizes || {}).flatMap((s) => [s?.sku, s?.gtin]).filter(Boolean).map(String);
    if (skus.length) sizeSkus.set(c.name, skus);
  }
  const methods = arr(product.decorationMethods).map((m) => METHOD_WORDS[m]).filter(Boolean);
  if (product.isEmbroidery) methods.push(METHOD_WORDS.embroidery);
  const brand = str(product.brandName || product.brand);
  const title = [brand, product.sku, product.cardTitle || product.name].filter(Boolean).join(" ");
  return searchDoc({
    id: product.id,
    kind: "apparel",
    order,
    name: [product.name, product.cardTitle, stored?.title, stored?.nameOverride].filter(Boolean).join(" "),
    brand,
    models: [product.sku, product.styleName, stored?.styleName].filter(Boolean),
    skus: [stored?.sku].filter(Boolean),
    categories: [
      product.category, product.categoryLabel, product.categoryName, product.subCategory,
      idWords(product.categoryId), idWords(product.categoryOverride), stored?.ssBaseCategory,
      ...paths.map((p) => taxonomyLabel(p)), ...paths.flatMap((p) => [p.top, p.sub, p.leaf].map(idWords)),
      "apparel clothing garment",
    ].filter((x) => typeof x === "string" && x && !SUPPLIER_TEXT.test(x)),
    colors: arr(product.colors).filter((c) => c?.name).map((c) => ({
      name: c.name,
      family: c.family || familyOf(c.name),
      image: colorPhoto(c),
      skus: sizeSkus.get(c.name) || [],
    })),
    sizes: names(product.sizes),
    specs: [product.fit, product.fabricContent, stored?.fabricContent, stored?.ssFeatures, product.shortDescription].filter(Boolean),
    tags: [
      ...arr(stored?.ssTags).filter((t) => typeof t === "string" && !SUPPLIER_TEXT.test(t)),
      ...arr(product.audience), ...arr(product.tags), ...arr(product.keywords), ...arr(product.searchKeywords),
      ...names(product.printLocations), ...methods,
    ].filter((t) => typeof t === "string"),
    description: [product.description, product.longDescription].filter(Boolean),
    result: {
      title,
      category: str(product.categoryLabel).split(/[›>]/).map((x) => x.trim()).filter(Boolean).pop() || str(product.category) || "Custom Apparel",
      image: card?.cardImage || getProductImage(product, "/images/apparel-placeholder.png"),
      href: `/apparel/${product.id}`,
      card: card ? apparelResultCard(card) : null,
    },
  });
}

/** The print card's price and sale, worked out as the print shop's card does (components/ProductsCatalog.js). */
function printPrices(product, cat, parentCat, globalSale) {
  const price = cardStartingPrice(product);
  const pct = (v) => { const n = parseFloat(v); return !isNaN(n) && n > 0 && n < 100 ? n : null; };
  const discount = pct(product.saleDiscountPercent ?? product.pricing?.saleDiscountPercent) ?? pct(cat?.saleDiscountPercent) ?? pct(parentCat?.saleDiscountPercent) ?? pct(globalSale);
  const salePrice = price > 0 && discount !== null
    ? Math.round(price * (1 - discount / 100) * 100) / 100
    : price > 0 && !product.pricing?.auto && product.pricing?.salePrice !== undefined && product.pricing?.salePrice !== null && parseFloat(product.pricing.salePrice) < price
      ? parseFloat(product.pricing.salePrice)
      : null;
  return { price, salePrice, discount };
}

function printDoc(product, ctx, order) {
  const ids = [...productCategoryIds(product, ctx.index)];
  const catNames = [];
  const scopes = new Set();
  for (const id of ids) {
    let node = ctx.byId.get(id);
    for (let depth = 0; node && depth < 5; depth++) {
      catNames.push(displayCategoryName(node.name));
      scopes.add(String(node.id));
      node = node.parentId ? ctx.byId.get(String(node.parentId)) : null;
    }
  }
  const own = ctx.byId.get(ids[0]);
  // The sale is looked up exactly as the print shop's card does it (its category by id or name).
  const saleCat = ctx.categories.find((c) => c.id === product.categoryId || c.name === product.categoryName);
  const saleParent = saleCat?.parentId ? ctx.categories.find((c) => c.id === saleCat.parentId) : null;
  const name = product.name || product.title || product.sinalite?.name || "";
  // Print options saved on the product (in-house products), and SinaLite's option names when this
  // server already has them in memory from a product page (never fetched just for search).
  const optionNames = [
    ...names(product.customPrintSizes), ...names(product.coverPaperOptions), ...names(product.printModeOptions),
    ...names(product.sidesPagesOptions), ...names(product.options), ...names(product.paperOptions),
  ];
  const remembered = rememberedNow(`sinalite:catalog:${product.id}`)?.value?.rawGroups;
  if (remembered) for (const [group, opts] of Object.entries(remembered)) optionNames.push(group, ...names(opts));
  const shortDescription = cleanCustomerText(product.shortDescription || product.description || "");
  const prices = printPrices(product, saleCat, saleParent, ctx.globalSale);
  return searchDoc({
    id: product.id,
    kind: "print",
    order,
    name,
    models: [],
    skus: [product.sku, product.sinalite?.sku].filter(Boolean),
    categories: [...catNames, product.categoryName, product.sinalite?.category].filter((x) => typeof x === "string" && x),
    scopes: [...scopes],
    specs: [product.sinalite?.name, str(product.sku).replace(/_/g, " "), ...optionNames].filter(Boolean),
    tags: [...arr(product.tags), ...arr(product.keywords), ...arr(product.searchKeywords)].filter((t) => typeof t === "string"),
    description: [cleanCustomerText(product.shortDescription || ""), cleanCustomerText(product.description || ""), cleanCustomerText(product.longDescription || "")],
    result: {
      title: name,
      category: own ? displayCategoryName(own.name) : product.categoryName || "Print",
      image: getProductImage(product, PRINT_FALLBACK_IMAGE),
      href: `/products/${product.id}`,
      card: {
        id: product.id,
        name,
        image: getProductImage(product, PRINT_FALLBACK_IMAGE),
        shortDescription,
        price: prices.price,
        salePrice: prices.salePrice,
        discount: prices.discount,
      },
    },
  });
}

async function buildIndex(categoryRows, productRows, sources) {
  const started = Date.now();
  const cards = await apparelCardsById().catch(() => new Map());
  const pricingSnap = adminDb ? await adminDb.collection("settings").doc("pricing").get().catch(() => null) : null;
  const globalSale = pricingSnap?.exists ? pricingSnap.data()?.saleDiscountPercent : undefined;

  const overlay = applyPrintOverlay(inOrderBy(categoryRows, "displayOrder"), productRows.filter((p) => isShownPrintProduct(p)));
  const categories = overlay.categories;
  let prints = overlay.products;
  if (isLocalMachine() && startingPriceStoreMode() === "local") {
    const local = await listStartingPrices().catch(() => new Map());
    const prices = {};
    for (const [id, a] of local) prices[id] = { price: a.price, salePrice: a.salePrice ?? null };
    prints = withLocalStartingPrices(prints, prices);
  }
  const ctx = { categories, index: buildCategoryIndex(categories), byId: new Map(categories.map((c) => [String(c.id), c])), globalSale };

  const docs = [];
  // Apparel in the shop's order (Apparel Catalog newest first, then S&S by name), then print by display order.
  const shopOrder = new Map([...cards.keys()].map((id, i) => [id, i]));
  for (const p of sources.inHouse) docs.push(apparelDoc(p, null, cards.get(String(p.id)), shopOrder.get(String(p.id)) ?? 5000));
  for (const { stored, pub } of sources.ss) docs.push(apparelDoc(pub, stored, cards.get(String(pub.id)), shopOrder.get(String(pub.id)) ?? 5000));
  prints
    // Featured products (e.g. Standard Business Cards) lead their ties.
    .map((p) => ({ p, o: (Number.isFinite(p.displayOrder) ? p.displayOrder : 9999) - (p.featured ? 100000 : 0) }))
    .forEach(({ p, o }) => docs.push(printDoc(p, ctx, o)));
  const index = buildSearchIndex(docs);
  index.builtMs = Date.now() - started;
  return index;
}

// The index last built, and the read times of the lists it came from. While those lists are still
// the ones remembered (nothing was read again or changed), a search uses it straight away without
// asking for the lists (the S&S price settings alone are a live Firestore read on every call).
// When the lists have moved on, the last index still answers at once and a new one is built in the
// background (a rebuild re-reads the lists, about a second), unless the last one is too old.
const latest = globalThis.__apexSearchIndex || (globalThis.__apexSearchIndex = { index: null, stamp: "", until: 0, builtAt: 0, pending: null });
const LISTS = ["categories", "products", "ss_products", "apparel_products"];
const STALE_MAX_MS = 5 * 60 * 1000; // an index older than this is never served while rebuilding
const listStamp = () => {
  const at = LISTS.map((n) => listReadAt(n));
  return at.some((x) => !x) ? "" : at.join("|");
};

async function rebuildIndex() {
  const [categoryRows, productRows, sources] = await Promise.all([
    listCollection("categories").catch(() => []),
    listCollection("products").catch(() => []),
    loadApparelSources(),
  ]);
  const at = [listReadAt("categories"), listReadAt("products"), sources.key];
  if (at.some((x) => !x)) return buildIndex(categoryRows, productRows, sources);
  const index = await remember(`search:index:${at.join("|")}`, LIST_MS, () => buildIndex(categoryRows, productRows, sources));
  const now = listStamp();
  if (now) Object.assign(latest, { index, stamp: now, until: Date.now() + LIST_MS, builtAt: latest.index === index ? latest.builtAt : Date.now() });
  return index;
}

/** The search index for the current lists (remembered with them, rebuilt when a list is read again). */
export async function loadSiteSearchIndex() {
  const stamp = listStamp();
  if (latest.index && stamp && latest.stamp === stamp && Date.now() < latest.until) return latest.index;
  // One rebuild at a time.
  if (!latest.pending) {
    latest.pending = rebuildIndex().finally(() => { latest.pending = null; });
  }
  if (latest.index && Date.now() - latest.builtAt < STALE_MAX_MS) {
    // Answer with the last index now; keep the server running until the new one is built.
    const pending = latest.pending.catch(() => null);
    try { after(() => pending); } catch { /* outside a request (tests, scripts): it just runs */ }
    return latest.index;
  }
  return latest.pending;
}

const MAX_LIMIT = 200; // per group (the results page shows 48, then "Show all" up to this)

/** One result as the browser gets it. full: with the card for the results page. */
function resultView(r, full) {
  const { doc, color } = r;
  const res = doc.result || {};
  const out = {
    id: doc.id,
    kind: doc.kind,
    title: res.title || "",
    category: res.category || "",
    image: (color && color.image) || res.image || "",
    href: res.href,
    colorName: color ? color.name : "",
  };
  if (full && res.card) out.card = res.card;
  return out;
}

/**
 * Search the shop. { q, limit (per group), scope, live, full } ->
 * { q, total, counts: { apparel, print }, lead: "apparel" | "print" (the group with the best match,
 *   shown first), ignored: [words the shop has nowhere], partial: no product has every word,
 *   top: [mixed, best first], apparel: [...], print: [...] }
 * When the best match is strong (a style number, the name, or a colour + type), products of the
 * other kind that only matched on loose text (descriptions, tags, close words) are left out:
 * "stickers" shows the sticker products, not every garment whose description mentions a label.
 */
export async function siteSearch({ q = "", limit = 24, scope = "all", live = false, full = false } = {}) {
  const query = String(q || "").slice(0, 120);
  const n = Math.max(1, Math.min(MAX_LIMIT, parseInt(limit, 10) || 24));
  const empty = { q: query, total: 0, counts: { apparel: 0, print: 0 }, lead: "apparel", ignored: [], partial: false, top: [], apparel: [], print: [] };
  if (!query.trim()) return empty;
  const index = await loadSiteSearchIndex();
  const { results, ignored, partial } = searchDetailed(index, query, { scope, live });
  let found = results;
  const best = found[0];
  if (best && best.tier >= 3) found = found.filter((r) => r.doc.kind === best.doc.kind || r.tier >= 2);
  const apparel = found.filter((r) => r.doc.kind === "apparel");
  const print = found.filter((r) => r.doc.kind === "print");
  return {
    ...empty,
    total: found.length,
    counts: { apparel: apparel.length, print: print.length },
    lead: best ? best.doc.kind : "apparel",
    ignored,
    partial,
    top: full ? [] : found.slice(0, n).map((r) => resultView(r, false)),
    apparel: full ? apparel.slice(0, n).map((r) => resultView(r, true)) : [],
    print: full ? print.slice(0, n).map((r) => resultView(r, true)) : [],
  };
}
