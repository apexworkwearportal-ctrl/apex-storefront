// Catalog search shared by the header search box and the /products page.
//
// Rules (built for accuracy rather than "anything that mentions a word"):
//  - The query is split into words; EVERY word must match the product.
//  - Words are matched against the product's name, SKU and tags/keywords first. Category
//    names are only used when no product name matches, and descriptions only after that.
//  - Words match whole words (plurals folded: "card" = "cards", "boxes" = "box"),
//    plus a few synonyms (tee = t-shirt, hat = cap ...). The last word may be a prefix,
//    so results appear while the customer is still typing ("busi" -> "business").
//  - Results are ranked: exact name/phrase matches first, then name matches, then
//    category/tag matches.

const STOPWORDS = new Set(["a", "an", "and", "the", "for", "of", "with", "in", "on", "to", "my", "your", "custom", "printed", "printing", "print"]);

// Alternative spellings / synonyms (after normalising and stemming).
const SYNONYMS = {
  tee: ["tshirt"],
  tshirt: ["tee"],
  shirt: ["tshirt"],
  hoody: ["hoodie", "hooded"],
  hoodie: ["hoody", "hooded"],
  hat: ["cap"],
  cap: ["hat"],
  flier: ["flyer"],
  flyer: ["flier"],
  colour: ["color"],
  color: ["colour"],
  grey: ["gray"],
  gray: ["grey"],
  bizcard: ["business"],
  sweater: ["sweatshirt"],
  pullover: ["hoodie"],
  embroidered: ["embroidery"],
  embroidery: ["embroidered"],
  crew: ["crewneck"],
  jumper: ["sweatshirt"],
  tank: ["tanktop"],
  vis: ["visibility"],
  hivis: ["visibility"],
};

/** Folder most S&S colour photos are in; the search list leaves it off each photo to stay small. */
export const SS_COLOR_IMAGE_BASE = "https://cdn.ssactivewear.com/Images/Color/";

/** [{ name, image }] from a search-list entry's compact colours ([[name, photo], ...]). */
export function productColors(product) {
  return (Array.isArray(product?.colors) ? product.colors : []).map((c) => {
    const [name, img] = Array.isArray(c) ? c : [c?.name, c?.image || c?.views?.front?.image || ""];
    const image = !img ? "" : /^https?:\/\//.test(img) ? img : SS_COLOR_IMAGE_BASE + img;
    return { name: String(name || ""), image };
  }).filter((c) => c.name);
}

export function normalizeSearchText(text) {
  return String(text ?? "")
    .toLowerCase()
    .normalize("NFKD").replace(/[̀-ͯ]/g, "")
    .replace(/\bt[\s-]?shirts?\b/g, "tshirt")
    .replace(/\btees?\b/g, "tee")
    .replace(/\bhi[\s-]?vis(ibility)?\b/g, "visibility")
    .replace(/\bcrew[\s-]neck\b/g, "crewneck")
    .replace(/\bquarter[\s-]zip\b/g, "quarterzip")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function stemWord(word) {
  const w = String(word || "");
  if (w.length > 4 && w.endsWith("ies")) return `${w.slice(0, -3)}y`;
  if (w.length > 4 && /(s|x|z|ch|sh)es$/.test(w)) return w.slice(0, -2);
  if (w.length > 3 && w.endsWith("s") && !w.endsWith("ss")) return w.slice(0, -1);
  return w;
}

const tokenize = (text) => normalizeSearchText(text).split(" ").filter(Boolean).map(stemWord);

/** Query words, with filler words dropped when real words remain. */
export function parseSearchQuery(query) {
  const words = tokenize(query);
  const meaningful = words.filter((w) => !STOPWORDS.has(w));
  return meaningful.length ? meaningful : words;
}

function categoryNamesFor(product, categoriesById) {
  const names = [];
  const add = (v) => { if (v) names.push(String(v)); };
  for (const key of [product.categoryId, product.categoryOverride, product.category, product.subCategory, product.sinalite?.category, product.printCategory]) {
    if (!key) continue;
    const cat = categoriesById.get(String(key));
    if (cat) {
      // The category and its parents (category matches are only a fallback, see searchProducts).
      let node = cat;
      for (let depth = 0; node && depth < 4; depth++) {
        add(node.name);
        node = node.parentId ? categoriesById.get(String(node.parentId)) : null;
      }
    } else {
      add(String(key).replace(/[-_]+/g, " "));
    }
  }
  add(product.categoryName);
  if (product.isApparel) add("Apparel Custom Apparel Clothing Garments");
  return names;
}

function buildEntry(product, categoriesById) {
  const name = product.name || product.title || product.sinalite?.name || "";
  const tags = []
    .concat(Array.isArray(product.tags) ? product.tags : product.tags ? [product.tags] : [])
    .concat(Array.isArray(product.keywords) ? product.keywords : product.keywords ? [product.keywords] : [])
    .concat(Array.isArray(product.searchKeywords) ? product.searchKeywords : []);
  const sku = normalizeSearchText(product.sku || product.sinalite?.sku || "").replace(/ /g, "");
  return {
    product,
    nameNorm: normalizeSearchText(name),
    // Brand and style number read as part of the name ("gildan 5000", "bella canvas tee").
    name: new Set(tokenize(`${product.brand || product.brandName || ""} ${name}`)),
    colors: new Set(productColors(product).flatMap((c) => tokenize(c.name))),
    category: new Set(categoryNamesFor(product, categoriesById).flatMap(tokenize)),
    tags: new Set(tags.flatMap(tokenize)),
    sku,
    desc: new Set(tokenize(`${product.shortDescription || ""} ${product.description || ""} ${product.longDescription || ""}`)),
  };
}

function wordMatches(set, word, allowPrefix) {
  if (set.has(word)) return 2;
  for (const alt of SYNONYMS[word] || []) if (set.has(alt)) return 2;
  if (allowPrefix && word.length >= 2) {
    for (const t of set) if (t.startsWith(word)) return 1;
  }
  return 0;
}

// level 0: name / tags / SKU only; level 1: + category names; level 2: + descriptions.
function scoreEntry(entry, words, qNorm, qCompact, level) {
  let score = 0;
  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    const prefix = i === words.length - 1; // only the word being typed may be partial
    const inName = wordMatches(entry.name, word, prefix);
    const inTags = wordMatches(entry.tags, word, prefix);
    const inCat = level >= 1 ? wordMatches(entry.category, word, prefix) : 0;
    // A whole style number ("5000") beats one that only contains it ("75000").
    const inSku = !entry.sku || word.length < 2 ? 0 : entry.sku === word ? 3 : entry.sku.includes(word) ? 1 : 0;
    const inColor = word.length >= 3 ? wordMatches(entry.colors, word, prefix) : 0;
    const inDesc = level >= 2 ? wordMatches(entry.desc, word, false) : 0;
    const best = inName * 10 + inTags * 6 + inCat * 5 + inSku * 6 + inColor * 4 + inDesc * 1;
    if (!best) return 0; // every word must match somewhere
    score += best;
  }
  if (qCompact && entry.sku && entry.sku === qCompact) score += 100;
  if (qNorm && entry.nameNorm === qNorm) score += 60;
  else if (qNorm && (` ${entry.nameNorm} `).includes(` ${qNorm} `)) score += 30;
  else if (qNorm && entry.nameNorm.startsWith(qNorm)) score += 20;
  return score;
}

/**
 * @param products   array of product objects (print + apparel)
 * @param query      what the customer typed
 * @param options    { categories?: [{id, name, parentId}], limit?: number }
 * @returns products ranked by relevance (empty array for an empty query)
 */
export function searchProducts(products, query, { categories = [], limit } = {}) {
  const words = parseSearchQuery(query);
  if (!words.length || !Array.isArray(products)) return [];
  const categoriesById = new Map((categories || []).map((c) => [String(c.id), c]));
  const qNorm = words.join(" ");
  const qCompact = normalizeSearchText(query).replace(/ /g, "");
  const entries = products.map((p) => buildEntry(p, categoriesById));

  // Most specific first: products whose NAME (or brand, tags, SKU, colours) has every word. Then
  // products that only match through their category ("stickers" also finds roll labels in the
  // Stickers category), and descriptions only when that still finds few. Every word must match.
  const tiers = [];
  const seen = new Set();
  for (let level = 0; level <= 2; level++) {
    if (level === 2 && seen.size >= 12) break;
    const rows = entries
      .filter((e) => !seen.has(e))
      .map((e) => ({ e, s: scoreEntry(e, words, qNorm, qCompact, level) }))
      .filter((r) => r.s > 0);
    // Ties: the closest (shortest) name first, e.g. "Standard Business Cards" before "13pt Enviro Folded Business Cards".
    rows.sort((a, b) => b.s - a.s || a.e.name.size - b.e.name.size || a.e.nameNorm.localeCompare(b.e.nameNorm));
    rows.forEach((r) => seen.add(r.e));
    tiers.push(...rows);
  }
  const out = tiers.map((r) => r.e.product);
  return typeof limit === "number" ? out.slice(0, limit) : out;
}

/**
 * The colour a search asks for, e.g. "white hoodie" -> the product's "White" (or "Arctic White")
 * colour, so its photo can lead the result and the link can open the product in it. Null when the
 * search names none of the product's colours. Exact names win, then the shortest name.
 */
export function searchedColor(product, query) {
  const words = parseSearchQuery(query);
  if (!words.length) return null;
  // Words already explained by the name, brand or style ("canvas" in BELLA + CANVAS) aren't colours.
  const own = new Set(tokenize(`${product.brand || product.brandName || ""} ${product.sku || ""} ${product.name || ""}`));
  const colorWords = words.filter((w) => !own.has(w));
  if (!colorWords.length) return null;
  let best = null;
  for (const c of productColors(product)) {
    const toks = tokenize(c.name);
    const set = new Set(toks);
    const hits = colorWords.filter((w) => w.length >= 3 && wordMatches(set, w, false)).length;
    if (!hits) continue;
    const exact = toks.length === hits && toks.every((t) => colorWords.includes(t) || (SYNONYMS[t] || []).some((a) => colorWords.includes(a)));
    const score = hits * 10 + (exact ? 5 : 0) - toks.length;
    if (!best || score > best.score) best = { ...c, score };
  }
  return best ? { name: best.name, image: best.image } : null;
}
