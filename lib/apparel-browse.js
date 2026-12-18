// Server only (read-only): the apparel shop's product list for the apparel category pages
// (/apparel/<category>), so the shop grid is in the page's HTML on arrival instead of being
// downloaded in the browser afterwards (that download was several hundred KB and swapped the whole grid).
//
// loadApparelSources: every visible apparel product, read once per request and shared with
//   lib/landing-pages.js (S&S products in their customer-safe form + the Apparel Catalog).
// loadApparelCardList: every product as a shop card (cardFields), in the shop's order; also used by
//   the main apparel pages (components/MainCategoryPage.js) so every apparel grid shows the same card.
// loadApparelBrowse: what components/ApparelBrowser.js needs to draw one category page: the
//   category's products cut down to the fields a product card shows, plus the category tree counts.
import { cache } from "react";
import { createHash } from "node:crypto";
import { LIST_MS, listCollection, listReadAt } from "@/lib/live-lists";
import { remember } from "@/lib/memory-cache";
import { getSsSettings, listShopSsProducts } from "@/lib/ss-store";
import { toPublicSsProduct } from "@/lib/ss-catalog";
import { apparelFacets, matchesApparelFilters, packFacets, parseTaxonomyKey } from "@/lib/apparel-taxonomy";
import { getApparelCardPricing } from "@/lib/apparel-pricing";
import { getProductImage } from "@/lib/product-image";
import { searchProducts } from "@/lib/catalog-search";

const seconds = (v) => {
  if (!v || typeof v !== "object") return null;
  if (Number.isFinite(v.seconds)) return v.seconds;
  if (Number.isFinite(v._seconds)) return v._seconds;
  return null;
};

/**
 * Every visible apparel product.
 *   ss:      [{ stored, pub }]  S&S products as stored, and their customer-safe form
 *   inHouse: [raw]              Apparel Catalog products (apparel_products), as stored
 *   key:     names this exact data (the lists' read times + the S&S price settings), or null;
 *            work built from it can be remembered under it (remembered)
 * Turning 470 S&S records into their customer form takes a few hundred ms, so it is remembered
 * together with the lists it came from (lib/live-lists.js, at most LIST_MS) and redone at once when
 * the price settings change (they are read live on every request). Read-only; never change them.
 */
export const loadApparelSources = cache(async () => {
  let stored = [];
  let settings = null;
  let own = [];
  await Promise.all([
    Promise.all([listShopSsProducts(), getSsSettings()])
      .then(([list, set]) => { stored = list; settings = set; })
      .catch((e) => console.warn("[apparel] S&S products failed:", e.message)),
    listCollection("apparel_products")
      .then((list) => { own = list; })
      .catch((e) => console.warn("[apparel] apparel catalog failed:", e.message)),
  ]);
  const build = () => ({
    ss: settings ? stored.filter((p) => p.isVisible !== false).map((p) => ({ stored: p, pub: toPublicSsProduct(p, settings) })) : [],
    inHouse: own.filter((p) => p.isVisible !== false),
  });
  const ssAt = listReadAt("ss_products");
  const ownAt = listReadAt("apparel_products");
  if (!settings || !ssAt || !ownAt) return { ...build(), key: null };
  const key = `${ssAt}|${ownAt}|${createHash("sha1").update(JSON.stringify(settings)).digest("hex")}`;
  return { ...(await remember(`apparel:sources:${key}`, LIST_MS, async () => build())), key };
});

/** fn()'s result for this apparel data, remembered with it (see loadApparelSources). */
export async function remembered(name, sources, fn) {
  return sources.key ? remember(`apparel:${name}:${sources.key}`, LIST_MS, fn) : fn();
}

const SS_IMAGE = "https://cdn.ssactivewear.com/Images/Color/";

/** Every distinct word of a text, once (search only needs the words, not the sentences). */
const uniqueWords = (text) => [...new Set(String(text || "").toLowerCase().split(/[^a-z0-9#+.'-]+/).filter(Boolean))].join(" ");

/**
 * A product cut down to what a shop card shows and what the shop's search, sort and filters read
 * (the full record stays on the server). Colours keep their name, swatch and photo (S&S photos
 * without their common address, lib/catalog-search.js adds it back), so a colour search still
 * leads with that colour's photo.
 */
export function cardFields(item, now = Date.now()) {
  const views = item.garmentViews || item.apparelViews || {};
  const colors = (Array.isArray(item.colors) ? item.colors : []).filter((c) => c && (c.name || c.hex));
  const description = item.description ? String(item.description).slice(0, 300) : "";
  const createdAt = seconds(item.createdAt);
  const text = (v) => (typeof v === "string" ? v : "");
  return {
    id: item.id,
    name: item.name || "",
    cardTitle: item.cardTitle || "",
    brandName: item.brandName || "",
    brand: item.brand || "",
    sku: item.sku || "",
    category: text(item.category),
    categoryId: text(item.categoryId),
    categoryOverride: text(item.categoryOverride),
    subCategory: text(item.subCategory),
    description,
    // Words of the longer texts, for search only.
    longDescription: uniqueWords(`${text(item.shortDescription)} ${text(item.longDescription)}`),
    // What else the search reads (lib/catalog-search.js): the admin's tags and keywords (as words),
    // the category name, and isApparel (adds "apparel / clothing / garments" to the category words).
    tags: uniqueWords([item.tags, item.keywords, item.searchKeywords].flat().filter((v) => typeof v === "string").join(" ")),
    categoryName: text(item.categoryName),
    isApparel: !!item.isApparel,
    // The card photo the browser would pick (product.cardImage is used first by the card).
    cardImage: item.cardImage || item.heroImage || views.front?.image || getProductImage(item, "/images/apparel-placeholder.png"),
    colors: colors.map((c) => {
      const photo = String(c.image || c.views?.front?.image || "");
      const out = { name: c.name || "" };
      if (c.hex) out.hex = c.hex;
      if (photo) out.image = photo.startsWith(SS_IMAGE) ? photo.slice(SS_IMAGE.length) : photo;
      return out;
    }),
    _colorCount: colors.length,
    printIncluded: !!item.printIncluded,
    source: item.source || "",
    decorationMethods: Array.isArray(item.decorationMethods) ? item.decorationMethods : [],
    minimumOrderQuantity: item.minimumOrderQuantity ?? null,
    moq: item.moq ?? null,
    basePrice: item.basePrice ?? null,
    price: item.price ?? null,
    createdAt: createdAt === null ? null : { seconds: createdAt },
    _price: getApparelCardPricing(item),
    _f: apparelFacets(item, now),
  };
}

/** Every visible apparel product as shop cards, in the shop's order: Apparel Catalog newest first, then S&S by name. */
export const loadApparelCardList = cache(async () => {
  const sources = await loadApparelSources();
  return remembered("cards", sources, async () => buildCardList(sources));
});

function buildCardList({ ss, inHouse }) {
  const now = Date.now();
  const own = inHouse
    .filter((p) => seconds(p.createdAt) !== null)
    .sort((a, b) => seconds(b.createdAt) - seconds(a.createdAt));
  const ssPub = ss.map((s) => s.pub).sort((a, b) => String(a.name).localeCompare(String(b.name)));
  return [...own, ...ssPub].map((item) => cardFields(item, now));
}

/**
 * The shop list for one apparel category page, in the same order the shop always used (Apparel
 * Catalog products newest first, only those with a created date, then S&S products by name).
 * Only what the browser needs to filter, count, sort and page the grid is sent for every product;
 * the full cards (photo, prices, colours) only for the first page, the rest on demand
 * (app/api/apparel/browse, apparelBrowseCards). Search runs here too (apparelBrowseSearch), so the
 * long texts it reads never go to the browser.
 *   index:  { ids, at, pr, nr, cr } one entry per product of this category, in shop order:
 *           at = its row in facets.rows (category, gender, colour, weight, new); pr / nr / cr = its
 *           place by price, by name and by created date (equal values share a place), so the
 *           browser sorts exactly as before without the values themselves
 *   cards:  the first page's cards in the default order (shopCard)
 *   facets: every shop product's facets, packed (packFacets), for the category tree counts
 * Null when nothing could be read (the browser then loads the list itself).
 */
export const loadApparelBrowse = cache(async (lockedCategory) => {
  const all = await loadApparelCardList();
  if (!all.length) return null;
  const sources = await loadApparelSources();
  return remembered(`browse:${lockedCategory}`, sources, async () => {
    const node = parseTaxonomyKey(lockedCategory);
    const at = [];
    const products = [];
    all.forEach((it, i) => { if (matchesApparelFilters(it._f, { path: node })) { at.push(i); products.push(it); } });
    const pr = places(products, (p) => parseFloat(p.basePrice || p.price || 0) || 0, (x, y) => x - y);
    const nr = places(products, (p) => p.name || "", (x, y) => x.localeCompare(y));
    const cr = places(products, (p) => p.createdAt?.seconds || 0, (x, y) => x - y);
    // The first page as the grid opens: newest first (the shop's default order), 16 cards.
    const first = products.map((p, i) => [p, cr[i]]).sort((x, y) => y[1] - x[1]).slice(0, BROWSE_PAGE).map(([p]) => shopCard(p));
    return {
      index: { ids: products.map((p) => p.id), at, pr, nr, cr },
      cards: first,
      facets: await remembered("facets", sources, async () => packFacets(all)),
    };
  });
});

/** Cards per page in the apparel shop grid (components/ApparelBrowser.js). */
export const BROWSE_PAGE = 16;

/** Each item's place in order of value(item) (compare), equal values sharing a place. */
function places(items, value, compare) {
  const vals = items.map(value);
  const sorted = [...new Set(vals)].sort(compare);
  const place = new Map();
  let n = -1;
  sorted.forEach((v, i) => { if (i === 0 || compare(sorted[i - 1], v) !== 0) n += 1; place.set(v, n); });
  return vals.map((v) => place.get(v));
}

/** A shop card as the grid draws it: cardFields without what only the search and filters read. */
const NOT_ON_CARD = new Set(["longDescription", "tags", "categoryName", "isApparel", "categoryId", "categoryOverride", "subCategory", "createdAt", "basePrice", "price", "_f"]);
export function shopCard(item) {
  return Object.fromEntries(Object.entries(item).filter(([k]) => !NOT_ON_CARD.has(k)));
}

/** This category's products with every card field (the server-side search and card lookups). */
async function categoryProducts(lockedCategory) {
  const node = parseTaxonomyKey(lockedCategory);
  if (!node) return null;
  const all = await loadApparelCardList();
  return all.filter((it) => matchesApparelFilters(it._f, { path: node }));
}

/**
 * The shop search on an apparel category page: this category's products within the gender /
 * colour / weight / new filters, searched exactly as the grid always did (lib/catalog-search.js,
 * the same list in the same order). Returns { ids (ranked), cards (the first page's) } or null for
 * an unknown category.
 */
export async function apparelBrowseSearch(lockedCategory, { q = "", audience = null, color = null, weight = null, isNew = false } = {}) {
  const list = await categoryProducts(lockedCategory);
  if (!list) return null;
  const node = parseTaxonomyKey(lockedCategory);
  const inFilters = list.filter((it) => matchesApparelFilters(it._f, { audience, color, weight, isNew, path: node }));
  const found = String(q).trim() ? searchProducts(inFilters, q) : inFilters;
  return { ids: found.map((p) => p.id), cards: found.slice(0, BROWSE_PAGE).map(shopCard) };
}

/** Cards for some of this category's products (ids), for the grid's other pages. */
export async function apparelBrowseCards(lockedCategory, ids) {
  const list = await categoryProducts(lockedCategory);
  if (!list) return null;
  const wanted = new Set(ids.map(String));
  return list.filter((it) => wanted.has(String(it.id))).map(shopCard);
}

/**
 * Every visible apparel product's shop card by id (the main apparel pages, components/MainCategoryPage.js).
 * Covers every product those pages can list (lib/landing-pages.js reads the same sources), including
 * Apparel Catalog products without a created date that the shop list leaves out, so every apparel
 * grid shows this one card.
 */
export const apparelCardsById = cache(async () => {
  const [list, sources] = await Promise.all([loadApparelCardList(), loadApparelSources()]);
  return remembered("cards-by-id", sources, async () => {
    const byId = new Map(list.map((c) => [String(c.id), c]));
    const now = Date.now();
    for (const p of sources.inHouse) if (!byId.has(String(p.id))) byId.set(String(p.id), cardFields(p, now));
    for (const { pub } of sources.ss) if (!byId.has(String(pub.id))) byId.set(String(pub.id), cardFields(pub, now));
    return byId;
  });
});
