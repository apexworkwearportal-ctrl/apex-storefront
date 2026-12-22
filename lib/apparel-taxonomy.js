// Apparel category tree, laid out like the S&S Activewear menu:
//   Department (Tops) › Category (T-Shirts) › Subcategory (Short Sleeves)
// plus the "Shop by" groups (Personal Protection, Responsible Products) and the Gender & Age,
// Colour and What's New filters.
//
// Placement is automatic and done at read time, so nothing is stored or re-saved:
//   • S&S styles are placed from their S&S base category and S&S category tags (the same tags
//     that build S&S's own menu, e.g. "Structured Hats", "Responsible Products").
//   • Apparel Catalog products are placed by their category name, or failing that their name.
// A product can sit in several places at once (a performance polo is in Polos & Knits ›
// Polos, Activewear Tops and Personal Protection › UV Protection).
// Paths are { top, sub, leaf }: department id, category id, subcategory id (sub/leaf optional).
// Old ids from the earlier two-level tree are kept as aliases, so old links and saved admin
// choices still resolve.

const APPAREL = "Apparel & Accessories > Clothing";

// Bump when category ids change: the menu asks for /api/apparel/menu?v=<this>, so browsers and
// the CDN never reuse counts made for an older tree (which would grey out real categories).
export const TAXONOMY_VERSION = 2;

export const APPAREL_TAXONOMY = [
  {
    id: "tops", name: "Tops", nameFr: "Hauts", aliases: ["shirts & tops", "shirts and tops"],
    google: `${APPAREL} > Shirts & Tops`,
    children: [
      {
        id: "t-shirts", name: "T-Shirts", nameFr: "T-shirts", aliases: ["tees", "t shirts", "tshirts", "t-shirt", "t-shirts (dtf & screen print)"],
        tags: ["T-Shirts"], base: /^T-Shirts/i, isDefault: true,
        children: [
          { id: "short-sleeves", name: "Short Sleeves", nameFr: "Manches courtes", aliases: ["short-sleeve-tees", "short sleeve", "short sleeve t-shirts", "short sleeve tees"], tags: ["Short Sleeves"], isDefault: true },
          { id: "long-sleeves", name: "Long Sleeves", nameFr: "Manches longues", aliases: ["long-sleeve-tees", "long sleeve", "long sleeve t-shirts", "long sleeve tees", "raglans", "3/4 sleeve", "3/4 sleeves"], tags: ["Long Sleeves", "3/4 Sleeves", "Raglans"] },
          { id: "tank-tops", name: "Tank Tops", nameFr: "Camisoles", aliases: ["tanks", "sleeveless"], tags: ["Tank Tops", "Sleeveless"] },
        ],
      },
      {
        id: "sweatshirts-fleece", name: "Sweatshirts & Fleece", nameFr: "Cotons ouatés et molleton",
        aliases: ["hoodies & sweatshirts", "hoodies-sweatshirts", "hoodies and sweatshirts", "sweatshirts", "fleece", "hoodie"],
        tags: ["Sweatshirts & Fleece", "Sweatshirts", "Hoodies"], base: /^Fleece/i,
        google: `${APPAREL} > Activewear > Sweatshirts`,
        children: [
          { id: "crewneck", name: "Crewneck", nameFr: "Col rond", aliases: ["crewnecks", "crewneck sweatshirts", "crew sweatshirts"], match: (c) => c.has("Crewneck", "Crewnecks") && !c.has("With Hood", "Hoodies"), isDefault: true },
          { id: "hooded", name: "Hooded", nameFr: "À capuchon", aliases: ["hoodies", "pullover hoodies", "hooded sweatshirts"], tags: ["With Hood", "Hoodies"] },
          { id: "fleece-zips", name: "Quarter & Full-Zips", nameFr: "Quart de zip et zip intégral", aliases: ["fleece-quarter-zips", "zip-hoodies", "zip hoodies", "full-zip hoodies", "quarter and full zips"], tags: ["Quarter-Zips", "Full-Zips"] },
        ],
      },
      {
        id: "polos-knits", name: "Polos & Knits", nameFr: "Polos et tricots", aliases: ["polo shirts", "polo-shirts", "knits", "polos and knits"],
        tags: ["Polos & Knits", "Polos", "Knits"], base: /^(Polos|Knits)/i,
        children: [
          { id: "polos", name: "Polos", nameFr: "Polos", aliases: ["polo"], tags: ["Polos"], isDefault: true },
          { id: "knit-quarter-zips", name: "Quarter-Zips", nameFr: "Quart de zip", aliases: ["quarter-zips", "quarter zips", "quarter-zips & pullovers", "layering"], tags: ["Quarter-Zips"] },
          { id: "sweaters", name: "Sweaters", nameFr: "Chandails", aliases: [], tags: ["Sweaters"] },
        ],
      },
      {
        id: "activewear-tops", name: "Activewear Tops", nameFr: "Hauts de sport", aliases: ["activewear", "performance tops", "athletic tops"],
        tags: ["Activewear"], google: `${APPAREL} > Activewear`,
        children: [],
      },
      {
        id: "woven-shirts", name: "Woven Shirts", nameFr: "Chemises tissées", aliases: ["wovens", "woven & dress shirts", "button downs", "button-down shirts"],
        tags: ["Woven Shirts", "Dress Shirts", "Fishing Shirts"], base: /^Wovens/i,
        children: [
          { id: "dress-shirts", name: "Dress Shirts", nameFr: "Chemises habillées", aliases: ["dress shirt", "woven-long-sleeve", "woven-short-sleeve"], tags: ["Dress Shirts"], isDefault: true },
          { id: "fishing-shirts", name: "Fishing Shirts", nameFr: "Chemises de pêche", aliases: ["fishing shirt"], tags: ["Fishing Shirts", "Fishing"] },
        ],
      },
    ],
  },
  {
    id: "outerwear", name: "Outerwear", nameFr: "Vêtements d’extérieur", aliases: ["jackets & outerwear", "jackets-outerwear", "jackets and outerwear", "coats"],
    google: `${APPAREL} > Outerwear > Coats & Jackets`,
    children: [
      { id: "jackets", name: "Jackets", nameFr: "Manteaux", aliases: ["jacket", "soft-shells", "soft shells", "softshell", "soft shell"], tags: ["Jackets", "Soft Shells", "Insulated", "Puffers"], text: /\b(jackets?|coats?|parkas?|anoraks?|soft ?shells?)\b/, isDefault: true, children: [] },
      { id: "outerwear-fleece", name: "Fleece", nameFr: "Molleton", aliases: ["fleece-jackets", "fleece jackets"], tags: ["Fleece"], children: [] },
      { id: "rain-coats", name: "Rain Coats", nameFr: "Imperméables", aliases: ["rainwear", "rain jackets", "rain coat"], tags: ["Rainwear", "Rain Jackets"], text: /\brain\b/, children: [] },
      { id: "shirt-jackets", name: "Shirt Jackets", nameFr: "Surchemises", aliases: ["shackets", "shacket"], tags: ["Shirt Jackets", "Shackets"], text: /\b(shirt jacket|shacket)\b/, children: [] },
      { id: "windbreakers", name: "Windbreakers", nameFr: "Coupe-vent", aliases: ["windbreaker", "wind jackets"], tags: ["Windbreakers", "Windshirts", "Wind Jackets"], text: /\b(windbreakers?|wind ?shirts?)\b/, children: [] },
      { id: "outerwear-workwear", name: "Workwear", nameFr: "Vêtements de travail", aliases: ["workwear", "work-apparel", "work apparel", "embroidered workwear", "industrial", "uniforms"], tags: ["Workwear", "Industrial & Workwear - In the Field"], children: [] },
      { id: "vests", name: "Vests", nameFr: "Vestes", aliases: ["vest"], tags: ["Vests"], text: /\bvests?\b/, google: `${APPAREL} > Outerwear > Vests`, children: [] },
    ],
  },
  {
    id: "bottoms", name: "Bottoms", nameFr: "Bas", aliases: ["pants & shorts", "pants and shorts"],
    google: `${APPAREL} > Pants`,
    children: [
      { id: "activewear-bottoms", name: "Activewear Bottoms", nameFr: "Bas de sport", aliases: ["athletic bottoms"], tags: ["Activewear"], google: `${APPAREL} > Activewear`, children: [] },
      { id: "sweatpants-joggers", name: "Sweatpants & Joggers", nameFr: "Pantalons molletonnés et joggers", aliases: ["sweatpants", "joggers"], tags: ["Sweatpants", "Joggers", "Classic & Joggers"], text: /\b(sweatpants|joggers?)\b/, children: [] },
      { id: "loungewear", name: "Loungewear", nameFr: "Vêtements de détente", aliases: ["lounge"], tags: ["Loungewear", "Lounge"], text: /\blounge/, google: `${APPAREL} > Sleepwear & Loungewear`, children: [] },
      { id: "pants", name: "Pants", nameFr: "Pantalons", aliases: [], tags: ["Pants"], text: /\bpants\b/, isDefault: true, children: [] },
      { id: "shorts", name: "Shorts", nameFr: "Shorts", aliases: [], tags: ["Shorts"], text: /\bshorts\b/, google: `${APPAREL} > Shorts`, children: [] },
      { id: "coveralls", name: "Coveralls", nameFr: "Combinaisons", aliases: ["overalls", "coverall"], tags: ["Coveralls", "Overalls"], text: /\b(coveralls?|overalls?)\b/, google: `${APPAREL} > Uniforms`, children: [] },
    ],
  },
  {
    id: "headwear", name: "Headwear", nameFr: "Couvre-chefs", aliases: ["headwear & caps", "headwear-caps", "hats & headwear", "hats and headwear"],
    google: "Apparel & Accessories > Clothing Accessories > Hats",
    children: [
      {
        id: "hats", name: "Hats", nameFr: "Casquettes", aliases: ["caps", "cap", "hat", "baseball caps", "snapbacks", "trucker-caps", "trucker caps", "truckers"],
        match: (c) => c.has("Hats", "Caps", "Trucker Caps", "Snapback", "Dad Hats", "Structured Hats", "Unstructured Hats") && !/\b(beanie|toque|bucket|visor)/.test(c.text),
        isDefault: true,
        children: [
          { id: "structured-hats", name: "Structured", nameFr: "Structurées", aliases: ["structured"], tags: ["Structured Hats"] },
          { id: "unstructured-hats", name: "Unstructured", nameFr: "Non structurées", aliases: ["unstructured", "dad hats"], tags: ["Unstructured Hats", "Dad Hats"] },
          { id: "fitted-hats", name: "Fitted", nameFr: "Ajustées", aliases: ["fitted"], tags: ["Fitted Hats", "Flexfit"] },
          { id: "adjustable-hats", name: "Adjustable", nameFr: "Réglables", aliases: ["adjustable"], tags: ["Adjustable Hats", "Snapback"] },
          { id: "five-panel-hats", name: "Five-Panel", nameFr: "Cinq panneaux", aliases: ["five panel"], tags: ["Five-Panel Hats"] },
          { id: "six-panel-hats", name: "Six-Panel", nameFr: "Six panneaux", aliases: ["six panel"], tags: ["Six-Panel Hats"] },
        ],
      },
      { id: "beanies", name: "Beanies", nameFr: "Tuques", aliases: ["toques", "knit caps", "beanie"], tags: ["Beanies", "Uncuffed Beanies", "Cuffed Beanies"], text: /\b(beanies?|toques?)\b/, children: [] },
      { id: "bucket-hats", name: "Bucket Hats", nameFr: "Bobs", aliases: ["bucket hat"], tags: ["Bucket Hats"], text: /\bbucket\b/, children: [] },
      { id: "visors", name: "Visors", nameFr: "Visières", aliases: ["visor"], tags: ["Visors"], text: /\bvisors?\b/, children: [] },
    ],
  },
  {
    id: "accessories", name: "Accessories", nameFr: "Accessoires", aliases: ["bags & accessories", "bags-accessories", "bags and accessories", "other-accessories", "other accessories"],
    google: "Apparel & Accessories > Clothing Accessories",
    children: [
      {
        id: "bags", name: "Bags", nameFr: "Sacs", aliases: ["bag", "other-bags", "other bags", "laptop sleeves"],
        tags: ["Bags", "Tote Bags", "Backpacks", "Duffel Bags", "Drawstring Bags"], base: /^Bags/i, text: /\b(bags?|backpacks?|totes?|duffels?)\b/,
        google: "Luggage & Bags",
        children: [
          { id: "backpacks", name: "Backpacks", nameFr: "Sacs à dos", aliases: ["backpack"], tags: ["Backpacks"], text: /\bbackpacks?\b/, google: "Luggage & Bags > Backpacks" },
          { id: "duffels", name: "Duffels", nameFr: "Sacs de sport", aliases: ["duffel-bags", "duffel bags", "duffel"], tags: ["Duffel Bags", "Duffels"], text: /\bduffels?\b/, google: "Luggage & Bags > Duffel Bags" },
          { id: "drawstring", name: "Drawstring", nameFr: "Sacs à cordon", aliases: ["drawstring bags", "drawstring-bags", "cinch packs"], tags: ["Drawstring Bags", "Cinch Packs", "Drawstring Backpacks"], text: /\b(drawstring|cinch)\b/ },
          { id: "totes", name: "Totes", nameFr: "Sacs fourre-tout", aliases: ["tote-bags", "tote bags", "tote"], tags: ["Tote Bags", "Totes"], text: /\btotes?\b/ },
        ],
      },
      { id: "aprons", name: "Aprons", nameFr: "Tabliers", aliases: ["apron"], tags: ["Aprons"], text: /\baprons?\b/, google: `${APPAREL} > Uniforms`, children: [] },
      { id: "blankets", name: "Blankets", nameFr: "Couvertures", aliases: ["blanket", "blankets-towels", "blankets & towels"], tags: ["Blankets"], text: /\bblankets?\b/, google: "Home & Garden > Linens & Bedding > Bedding > Blankets", children: [] },
      { id: "towels", name: "Towels", nameFr: "Serviettes", aliases: ["towel"], tags: ["Towels"], text: /\btowels?\b/, google: "Home & Garden > Linens & Bedding > Towels", children: [] },
    ],
  },
  // "Shop by" groups: extra places a product shows up, never its main category.
  {
    id: "personal-protection", name: "Personal Protection", nameFr: "Protection personnelle", shopBy: true, aliases: ["ppe"],
    google: `${APPAREL} > Uniforms`,
    children: [
      { id: "chefwear", name: "Chefwear", nameFr: "Vêtements de chef", aliases: ["chef coats", "chef wear"], tags: ["Chefwear", "Chef Coats", "Chef Wear"], text: /\bchef/, children: [] },
      { id: "scrubs", name: "Scrubs", nameFr: "Uniformes médicaux", aliases: ["scrub"], tags: ["Scrubs", "Medical Scrubs"], text: /\bscrubs?\b/, children: [] },
      { id: "uv-protection", name: "UV Protection", nameFr: "Protection UV", aliases: ["uv protection", "sun protection", "upf"], tags: ["Sun/UV Protection", "UV Protection", "UPF"], text: /\b(upf|uv protection|sun protection)\b/, children: [] },
      // Not an S&S heading: hi-vis and safety wear, a core line for this shop.
      {
        id: "hi-vis", name: "Hi-Vis & Safety", nameFr: "Haute visibilité et sécurité", aliases: ["high-vis", "high vis", "high visibility", "hi vis", "safety", "safety vests", "safety-vests", "safety vests & high-vis"],
        // S&S tags any style sold in a safety colour as "High Visibility"; the product's own name
        // must say it's hi-vis / safety / ANSI / reflective.
        text: /\b(hi[- ]?vis|high[- ]visib\w*|safety|ansi|csa|reflective)\b/,
        children: [],
      },
    ],
  },
  {
    id: "responsible", name: "Responsible Products", nameFr: "Produits responsables", shopBy: true, aliases: ["responsible products", "sustainable", "eco-friendly", "eco friendly"],
    tags: ["Responsible Products"], text: /\b(organic|recycled|sustainab\w*|eco[- ]friendly)\b/,
    children: [],
  },
];

/** Main departments (Tops … Accessories) and the "Shop by" groups. */
export const APPAREL_DEPARTMENTS = APPAREL_TAXONOMY.filter((d) => !d.shopBy);
export const APPAREL_SHOP_BY = APPAREL_TAXONOMY.filter((d) => d.shopBy);

export const normTaxonomyKey = (v) =>
  String(v || "").toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ").trim();

const TOP_BY_ID = new Map(APPAREL_TAXONOMY.map((t) => [t.id, t]));

// key (id, name, alias, "parent child") -> path. Departments win over categories, which win
// over subcategories, so "fleece" is Sweatshirts & Fleece and "caps" is Hats.
const NODE_INDEX = (() => {
  const index = new Map();
  const add = (key, entry) => {
    const k = normTaxonomyKey(key);
    if (k && !index.has(k)) index.set(k, entry);
  };
  const keysOf = (n) => [n.id, n.name, ...(n.aliases || [])];
  for (const top of APPAREL_TAXONOMY) keysOf(top).forEach((k) => add(k, { top: top.id, sub: null, leaf: null }));
  for (const top of APPAREL_TAXONOMY) {
    for (const sub of top.children) keysOf(sub).forEach((k) => add(k, { top: top.id, sub: sub.id, leaf: null }));
  }
  for (const top of APPAREL_TAXONOMY) {
    for (const sub of top.children) {
      for (const leaf of sub.children || []) {
        keysOf(leaf).forEach((k) => add(k, { top: top.id, sub: sub.id, leaf: leaf.id }));
        add(`${sub.name} ${leaf.name}`, { top: top.id, sub: sub.id, leaf: leaf.id });
      }
    }
  }
  return index;
})();

export function getTaxonomyTop(id) {
  return TOP_BY_ID.get(id) || null;
}

export function getTaxonomySub(topId, subId) {
  return getTaxonomyTop(topId)?.children.find((c) => c.id === subId) || null;
}

export function getTaxonomyLeaf(topId, subId, leafId) {
  return getTaxonomySub(topId, subId)?.children?.find((c) => c.id === leafId) || null;
}

/** Is this a path of the current tree? */
export function isTaxonomyPath(p) {
  if (!p || !getTaxonomyTop(p.top)) return false;
  if (p.sub && !getTaxonomySub(p.top, p.sub)) return false;
  if (p.leaf && (!p.sub || !getTaxonomyLeaf(p.top, p.sub, p.leaf))) return false;
  return true;
}

/** Resolve a category id, name or alias (e.g. an old ?category= link or category name). */
export function findTaxonomyNode(key) {
  const hit = NODE_INDEX.get(normTaxonomyKey(key));
  return hit ? { ...hit } : null;
}

/** A saved or linked path from any version of the tree → a path of the current tree (or null). */
export function normalizeTaxonomyPath(p) {
  if (!p) return null;
  if (isTaxonomyPath(p)) return { top: p.top, sub: p.sub || null, leaf: p.leaf || null };
  for (const key of [p.leaf, p.sub, p.top]) {
    if (!key) continue;
    const hit = findTaxonomyNode(key);
    if (hit) return hit;
  }
  return null;
}

/** "tops/t-shirts/short-sleeves" */
export const taxonomyKey = (p) => (p ? [p.top, p.sub, p.leaf].filter(Boolean).join("/") : "all");

/** A ?category= value ("tops/t-shirts", an old id or a name) → path or null. */
export function parseTaxonomyKey(value, subValue = null) {
  if (!value || value === "all") return null;
  const [top, sub, leaf] = String(value).split("/");
  const exact = { top, sub: sub || subValue || null, leaf: leaf || null };
  if (isTaxonomyPath(exact)) return exact;
  return normalizeTaxonomyPath(exact);
}

/** Does product path p sit inside selected path sel? */
export function pathWithin(p, sel) {
  return p.top === sel.top && (!sel.sub || p.sub === sel.sub) && (!sel.leaf || p.leaf === sel.leaf);
}

/** Deepest node of a path. */
export function taxonomyNode(path) {
  if (!path) return null;
  return getTaxonomyLeaf(path.top, path.sub, path.leaf) || getTaxonomySub(path.top, path.sub) || getTaxonomyTop(path.top);
}

/**
 * Display name of a taxonomy node, audience, colour family or fabric weight in the visitor's
 * language: nameFr for "fr-CA" (when set), else the English name. Ids, slugs, saved values and
 * the English names used for matching never change; only what is shown.
 */
export function localName(node, lang) {
  if (!node) return "";
  return (lang === "fr-CA" && node.nameFr) || node.name || "";
}

/** Display name for a "tops/t-shirts/short-sleeves" key (or a lone id), in the visitor's language. */
export function taxonomyNameFor(key, lang) {
  const [top, sub, leaf] = String(key || "").split("/");
  const node = leaf ? getTaxonomyLeaf(top, sub, leaf) : sub ? getTaxonomySub(top, sub) : getTaxonomyTop(top);
  return node ? localName(node, lang) : "";
}

/** "Tops › T-Shirts › Short Sleeves" (English unless lang = "fr-CA"; saved data always uses English). */
export function taxonomyLabel(path, lang) {
  const top = getTaxonomyTop(path?.top);
  if (!top) return "";
  const sub = getTaxonomySub(path.top, path.sub);
  const leaf = getTaxonomyLeaf(path.top, path.sub, path.leaf);
  return [top, sub, leaf].filter(Boolean).map((n) => localName(n, lang)).join(" › ");
}

/** Name to show for a product's category: its category ("T-Shirts"), else its department. */
export function taxonomyCategoryName(path, lang) {
  const node = getTaxonomySub(path?.top, path?.sub) || getTaxonomyTop(path?.top);
  return node ? localName(node, lang) : "";
}

/** Google product category of the deepest node that has one. */
export function googleCategoryFor(path) {
  return getTaxonomyLeaf(path?.top, path?.sub, path?.leaf)?.google
    || getTaxonomySub(path?.top, path?.sub)?.google
    || getTaxonomyTop(path?.top)?.google
    || APPAREL_TAXONOMY[0].google;
}

// ── Automatic placement ─────────────────────────────────────────────────────────────────────

function nodeMatches(node, c) {
  if (node.match) return node.match(c);
  if (node.tags?.some((t) => c.tags.has(t))) return true;
  if (node.base && node.base.test(c.base)) return true;
  if (node.text && node.text.test(c.text)) return true;
  return false;
}

/** Paths inside one department: every matching category and subcategory (or the defaults). */
function placeIn(top, c, { useDefaults = true } = {}) {
  let subs = top.children.filter((s) => nodeMatches(s, c));
  if (!subs.length && useDefaults) subs = top.children.filter((s) => s.isDefault);
  if (!subs.length) return [{ top: top.id, sub: null, leaf: null }];
  const paths = [];
  for (const sub of subs) {
    const kids = sub.children || [];
    let leaves = kids.filter((l) => nodeMatches(l, c));
    if (!leaves.length && useDefaults) leaves = kids.filter((l) => l.isDefault);
    if (!leaves.length) paths.push({ top: top.id, sub: sub.id, leaf: null });
    else leaves.forEach((l) => paths.push({ top: top.id, sub: sub.id, leaf: l.id }));
  }
  return paths;
}

function ssContext(style, tagNames) {
  const tags = new Set((tagNames || []).map((n) => String(n).trim()));
  return {
    tags,
    has: (...names) => names.some((n) => tags.has(n)),
    base: String(style?.baseCategory || ""),
    // The style's own words only (S&S tags can be loose, e.g. "Safety" on any safety-colour tee).
    text: `${style?.title || ""} ${style?.styleName || ""}`.toLowerCase(),
  };
}

/** Extra "Shop by" places (Personal Protection, Responsible Products) for any product. */
function shopByPaths(c, { ss }) {
  const out = [];
  const pp = getTaxonomyTop("personal-protection");
  const ppKids = pp.children.filter((s) => (ss ? s.id === "hi-vis"
    ? c.has("High Visibility", "Safety", "Industrial & Workwear - Safety", "Personal Protection") && s.text.test(c.text)
    : s.tags.some((t) => c.tags.has(t)) : s.text.test(c.text)));
  if (ppKids.length) ppKids.forEach((s) => out.push({ top: pp.id, sub: s.id, leaf: null }));
  else if (ss && c.has("Personal Protection")) out.push({ top: pp.id, sub: null, leaf: null });
  const resp = getTaxonomyTop("responsible");
  if (ss ? c.has(...resp.tags) : resp.text.test(c.text)) out.push({ top: resp.id, sub: null, leaf: null });
  return out;
}

/**
 * Place an S&S style using its base category and S&S category tags (names).
 * Returns { paths, audience }. The first path is the main one (a department, never "Shop by").
 */
export function classifySsStyle(style, tagNames = []) {
  const c = ssContext(style, tagNames);
  const dept = (id) => getTaxonomyTop(id);

  const isOuterwear = c.has("Outerwear") || /^Outerwear/i.test(c.base)
    || (/^Wovens/i.test(c.base) && /\b(coat|jacket|parka|shacket)\b/.test(c.text));
  const topsBase = /^(T-Shirts|Fleece|Polos|Knits|Wovens|Activewear)/i.test(c.base);
  const isTops = (c.has("Tops") || topsBase) && !(isOuterwear && !c.has("Tops"));
  const isBottoms = c.has("Bottoms") || /^Bottoms/i.test(c.base);
  const isHeadwear = c.has("Headwear") || /^Headwear/i.test(c.base);
  const isAccessories = c.has("Bags", "Accessories", "Aprons", "Blankets", "Towels", "Tote Bags", "Backpacks", "Duffel Bags") || /^(Bags|Accessories)/i.test(c.base);

  const paths = [];
  if (isTops) {
    // Activewear Tops is an extra place, not a reason to skip the garment's own category.
    const main = placeIn({ ...dept("tops"), children: dept("tops").children.filter((s) => s.id !== "activewear-tops") }, c);
    paths.push(...main);
    if (c.has("Activewear")) paths.push({ top: "tops", sub: "activewear-tops", leaf: null });
  }
  if (isOuterwear) paths.push(...placeIn(dept("outerwear"), c));
  if (isBottoms) paths.push(...placeIn(dept("bottoms"), c));
  if (isHeadwear) paths.push(...placeIn(dept("headwear"), c));
  if (isAccessories) paths.push(...placeIn(dept("accessories"), c));
  if (!paths.length) paths.push(...(classifyByText(c.text) || [{ top: "accessories", sub: null, leaf: null }]));
  paths.push(...shopByPaths(c, { ss: true }));

  const audience = ["Mens & Unisex", "Womens", "Youth", "Toddlers", "Infants"].filter((a) => c.has(a));
  return { paths: dedupePaths(paths), audience };
}

function dedupePaths(paths) {
  const seen = new Set();
  return paths.filter((p) => {
    const k = taxonomyKey(p);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

// Keyword placement for products whose category name doesn't match the tree. First match wins.
const TEXT_RULES = [
  [/\b(beanies?|toques?)\b/, "headwear/beanies"],
  [/\bbucket hats?\b/, "headwear/bucket-hats"],
  [/\bvisors?\b/, "headwear/visors"],
  [/\b(snapback|trucker)\b/, "headwear/hats/adjustable-hats"],
  [/\b(caps?|hats?)\b/, "headwear/hats"],
  [/\baprons?\b/, "accessories/aprons"],
  [/\bblankets?\b/, "accessories/blankets"],
  [/\btowels?\b/, "accessories/towels"],
  [/\b(drawstring|cinch) (bags?|packs?|backpacks?)\b/, "accessories/bags/drawstring"],
  [/\bbackpacks?\b/, "accessories/bags/backpacks"],
  [/\bduffels?\b/, "accessories/bags/duffels"],
  [/\btotes?\b/, "accessories/bags/totes"],
  [/\bbags?\b/, "accessories/bags"],
  [/\b(coveralls?|overalls?)\b/, "bottoms/coveralls"],
  [/\b(joggers?|sweatpants)\b/, "bottoms/sweatpants-joggers"],
  [/\bshorts\b/, "bottoms/shorts"],
  [/\bpants\b/, "bottoms/pants"],
  [/\brain (jackets?|coats?)\b|\braincoats?\b/, "outerwear/rain-coats"],
  [/\b(windbreakers?|wind ?shirts?)\b/, "outerwear/windbreakers"],
  [/\b(shirt jackets?|shackets?)\b/, "outerwear/shirt-jackets"],
  [/\bsoft ?shells?\b|\bparkas?\b/, "outerwear/jackets"],
  [/\b(full[- ]zip|zip[- ]up|quarter[- ]zip|1\/4[- ]zip)\b.*\b(hood|sweat|fleece)/, "tops/sweatshirts-fleece/fleece-zips"],
  [/\bhood(ie|ed)?s?\b/, "tops/sweatshirts-fleece/hooded"],
  [/\bcrew(neck)?\b.*\bsweat|\bsweatshirts?\b/, "tops/sweatshirts-fleece/crewneck"],
  [/\bvests?\b/, "outerwear/vests"],
  [/\bfleece (jackets?|pullovers?)\b/, "outerwear/outerwear-fleece"],
  [/\b(jackets?|coats?)\b/, "outerwear/jackets"],
  [/\bquarter[- ]zip|1\/4[- ]zip/, "tops/polos-knits/knit-quarter-zips"],
  [/\bsweaters?\b/, "tops/polos-knits/sweaters"],
  [/\bpolos?\b/, "tops/polos-knits/polos"],
  [/\btanks?\b|\bsleeveless\b/, "tops/t-shirts/tank-tops"],
  [/\blong[- ]sleeve\b.*\b(tees?|t-shirts?)|\b(tees?|t-shirts?)\b.*\blong[- ]sleeve/, "tops/t-shirts/long-sleeves"],
  [/\b(tees?|t-shirts?|tshirts?)\b/, "tops/t-shirts/short-sleeves"],
  [/\bfishing shirts?\b/, "tops/woven-shirts/fishing-shirts"],
  [/\b(dress|woven|button[- ]down|oxford)\b.*\bshirts?\b/, "tops/woven-shirts/dress-shirts"],
];

/** Main place for a product from its words: [path] or null. */
export function classifyByText(text) {
  const t = String(text || "").toLowerCase();
  for (const [re, key] of TEXT_RULES) {
    if (re.test(t)) {
      const [top, sub, leaf] = key.split("/");
      return [{ top, sub: sub || null, leaf: leaf || null }];
    }
  }
  return null;
}

/**
 * Every place an apparel product (S&S or Apparel Catalog) sits: [{ top, sub, leaf }, ...].
 * The first path is the main one.
 */
export function apparelCategoryPaths(product) {
  // S&S styles: placed fresh from their saved S&S tags, unless the admin picked a category.
  if (product?.source === "ss" && Array.isArray(product.ssTags)) {
    const override = normalizeTaxonomyPath(product.categoryOverride);
    if (override) return [override];
    return classifySsStyle({ baseCategory: product.ssBaseCategory, title: product.title || product.name, styleName: product.styleName }, product.ssTags).paths;
  }
  // Already placed (e.g. the public S&S copy): keep, mapping any old ids.
  if (Array.isArray(product?.categoryPaths) && product.categoryPaths.length) {
    const paths = dedupePaths(product.categoryPaths.map(normalizeTaxonomyPath).filter(Boolean));
    if (paths.length) return paths;
  }
  // Apparel Catalog: its category (id or name), refined by the product's own name.
  const words = `${product?.name || ""} ${product?.category || ""}`.toLowerCase();
  const byCategory = parseTaxonomyKey(product?.categoryId) || findTaxonomyNode(product?.category);
  let main;
  if (byCategory) {
    const guess = classifyByText(words)?.[0];
    const fits = guess && guess.top === byCategory.top && (!byCategory.sub || guess.sub === byCategory.sub);
    main = [fits && (!byCategory.leaf || guess.leaf === byCategory.leaf) ? guess : byCategory];
  } else {
    main = classifyByText(`${product?.category || ""} ${product?.name || ""}`) || [];
  }
  const tags = new Set();
  const c = { tags, has: () => false, base: "", text: words };
  return dedupePaths([...main, ...shopByPaths(c, { ss: false })]);
}

// ── Gender & age ────────────────────────────────────────────────────────────────────────────

// `value` is the S&S tag saved on imported styles (product.audience).
export const APPAREL_AUDIENCES = [
  { id: "mens", name: "Mens & Unisex", nameFr: "Hommes et unisexe", value: "Mens & Unisex", depts: ["tops", "bottoms"] },
  { id: "womens", name: "Womens", nameFr: "Femmes", value: "Womens", depts: ["tops", "bottoms"] },
  { id: "youth", name: "Youth", nameFr: "Jeunes", value: "Youth", depts: ["tops", "bottoms"] },
  { id: "toddlers", name: "Toddlers", nameFr: "Tout-petits", value: "Toddlers", depts: [] },
  { id: "infants", name: "Infants", nameFr: "Bébés", value: "Infants", depts: [] },
];

export function getApparelAudience(id) {
  return APPAREL_AUDIENCES.find((a) => a.id === id || a.value === id) || null;
}

/**
 * Audience ids for any apparel product. S&S styles carry their S&S tags; other products are read
 * from their name and category ("Ladies Polo" → womens). Anything not marked for women, kids or
 * babies counts as Mens & Unisex, the way S&S files it.
 */
export function apparelAudiences(product) {
  const saved = Array.isArray(product?.audience) ? product.audience.map((v) => getApparelAudience(v)?.id).filter(Boolean) : [];
  if (saved.length) return [...new Set(saved)];
  const text = `${product?.name || ""} ${product?.cardTitle || ""} ${product?.category || ""}`.toLowerCase();
  const out = [];
  if (/\b(women'?s?|womens|ladies'?|lady|female)\b/.test(text)) out.push("womens");
  if (/\b(youth|kids?|boys'?|girls'?|juniors?)\b/.test(text)) out.push("youth");
  if (/\btoddlers?\b/.test(text)) out.push("toddlers");
  if (/\b(infants?|baby|babies|onesies?)\b/.test(text)) out.push("infants");
  if (!out.length || /\b(unisex|men'?s?|mens)\b/.test(text.replace(/\bwomen/g, ""))) out.unshift("mens");
  return out;
}

// ── Colour ──────────────────────────────────────────────────────────────────────────────────

// S&S colour families (S&S sends one per colour); other products are matched by colour name.
export const COLOR_FAMILIES = [
  { id: "blacks", name: "Black", nameFr: "Noir", hex: "#111827", re: /\b(black|jet|onyx|ebony)\b/ },
  { id: "whites", name: "White", nameFr: "Blanc", hex: "#FFFFFF", re: /\b(white|snow)\b/ },
  { id: "greys", name: "Grey", nameFr: "Gris", hex: "#9CA3AF", re: /\b(gr[ae]y|heather|charcoal|silver|ash|graphite|slate|smoke)\b/ },
  { id: "blues", name: "Blue", nameFr: "Bleu", hex: "#2563EB", re: /\b(blue|navy|royal|sapphire|cobalt|denim|indigo|carolina|columbia|turquoise|teal|aqua)\b/ },
  { id: "reds", name: "Red", nameFr: "Rouge", hex: "#DC2626", re: /\b(red|maroon|cardinal|burgundy|cherry|crimson|scarlet|wine)\b/ },
  { id: "greens", name: "Green", nameFr: "Vert", hex: "#16A34A", re: /\b(green|forest|olive|kelly|lime|mint|sage|army|military)\b/ },
  { id: "yellows", name: "Yellow", nameFr: "Jaune", hex: "#FACC15", re: /\b(yellow|gold|daisy|lemon|mustard|maize)\b/ },
  { id: "oranges", name: "Orange", nameFr: "Orange", hex: "#F97316", re: /\b(orange|coral|rust|tangerine)\b/ },
  { id: "pinks", name: "Pink", nameFr: "Rose", hex: "#EC4899", re: /\b(pink|fuchsia|magenta|heliconia|azalea|berry|rose)\b/ },
  { id: "purples", name: "Purple", nameFr: "Mauve", hex: "#7C3AED", re: /\b(purple|violet|lavender|plum|lilac|orchid)\b/ },
  { id: "browns", name: "Brown", nameFr: "Brun", hex: "#92400E", re: /\b(brown|chocolate|coffee|mocha|coyote|espresso|camel)\b/ },
  { id: "neutrals", name: "Neutral", nameFr: "Neutre", hex: "#E7DCC8", re: /\b(natural|sand|cream|khaki|beige|oatmeal|stone|tan|ivory|bone)\b/ },
];

export function getColorFamily(id) {
  return COLOR_FAMILIES.find((f) => f.id === id) || null;
}

/** Colour family ids a product comes in. */
export function apparelColorFamilies(product) {
  const out = new Set();
  for (const col of product?.colors || []) {
    const fam = normTaxonomyKey(col?.family);
    const byFamily = fam && COLOR_FAMILIES.find((f) => f.id === fam || normTaxonomyKey(f.name) === fam || `${normTaxonomyKey(f.name)}s` === fam);
    if (byFamily) { out.add(byFamily.id); continue; }
    const name = String(col?.name || "").toLowerCase();
    COLOR_FAMILIES.filter((f) => f.re.test(name)).forEach((f) => out.add(f.id));
  }
  return [...out];
}

// ── What's new ──────────────────────────────────────────────────────────────────────────────

export const NEW_ARRIVAL_DAYS = 60;

/** When the product was added to the shop (ms) or 0. */
export function apparelAddedAt(product) {
  const v = product?.addedAt || product?.importedAt || product?.createdAt;
  if (!v) return 0;
  if (typeof v === "object" && Number.isFinite(v.seconds)) return v.seconds * 1000;
  if (typeof v === "object" && Number.isFinite(v._seconds)) return v._seconds * 1000;
  const t = Date.parse(v);
  return Number.isFinite(t) ? t : 0;
}

/** Everything the shop filters on, worked out once per product. */
// Fabric weight bands, from the ounces in the name / description ("6 oz.", "5.3-ounce").
export const FABRIC_WEIGHTS = [
  { id: "light", name: "Lightweight", nameFr: "Léger", range: "under 4.5 oz", rangeFr: "moins de 4.5 oz", max: 4.5 },
  { id: "mid", name: "Midweight", nameFr: "Mi-lourd", range: "4.5–6.4 oz", rangeFr: "4.5–6.4 oz", max: 6.5 },
  { id: "heavy", name: "Heavyweight", nameFr: "Lourd", range: "6.5 oz +", rangeFr: "6.5 oz +", max: Infinity },
];
export const getFabricWeight = (id) => FABRIC_WEIGHTS.find((w) => w.id === id) || null;
/** Ounces per square yard named in the garment text, or null. */
export function apparelOunces(product) {
  const text = [product?.name, product?.cardTitle, product?.shortDescription, product?.description, product?.longDescription, product?.fabricContent]
    .filter((t) => typeof t === "string").join(" ");
  const m = text.match(/(\d{1,2}(?:\.\d{1,2})?)\s*-?\s*(?:oz\b|ounce)/i);
  const oz = m ? parseFloat(m[1]) : NaN;
  return oz > 1 && oz < 40 ? oz : null;
}
export function apparelWeightBand(product) {
  const oz = apparelOunces(product);
  return oz == null ? null : FABRIC_WEIGHTS.find((w) => oz < w.max).id;
}

export function apparelFacets(product, now = Date.now()) {
  const added = apparelAddedAt(product);
  return {
    paths: apparelCategoryPaths(product),
    audiences: apparelAudiences(product),
    colors: apparelColorFamilies(product),
    isNew: added > 0 && now - added <= NEW_ARRIVAL_DAYS * 86400000,
    weight: apparelWeightBand(product),
  };
}

/** Does a product's facets match the filters? path: a taxonomy path; others are ids. */
export function matchesApparelFilters(f, { path = null, audience = null, color = null, isNew = false, weight = null } = {}) {
  if (!f) return false;
  if (path && !(f.paths || []).some((p) => pathWithin(p, path))) return false;
  if (audience && !(f.audiences || []).includes(audience)) return false;
  if (color && !(f.colors || []).includes(color)) return false;
  if (isNew && !f.isNew) return false;
  if (weight && f.weight !== weight) return false;
  return true;
}

/**
 * The shop's category tree with product counts (the apparel sidebar and mobile pills): every
 * department, category and type that has products. items: products with their facets in `_f`.
 */
export function apparelCategoryTree(items) {
  const count = (path) => items.filter((it) => it._f.paths.some((p) => pathWithin(p, path))).length;
  return APPAREL_TAXONOMY.map((top) => ({
    id: top.id,
    name: top.name,
    shopBy: !!top.shopBy,
    count: count({ top: top.id }),
    children: top.children.map((sub) => ({
      id: `${top.id}/${sub.id}`,
      name: sub.name,
      count: count({ top: top.id, sub: sub.id }),
      children: (sub.children || [])
        .map((leaf) => ({ id: `${top.id}/${sub.id}/${leaf.id}`, name: leaf.name, count: count({ top: top.id, sub: sub.id, leaf: leaf.id }) }))
        .filter((c) => c.count > 0),
    })).filter((c) => c.count > 0),
  })).filter((c) => c.count > 0);
}

/**
 * Every product's shop facets (category paths, gender, colour families, weight, new) in a compact
 * form, for the category tree counts under the gender / colour / weight / new filters.
 * { paths, audiences, colors, weights, rows: ["0.4|0|1.3|2|1", ...] } (indexes into the lists).
 */
export function packFacets(items) {
  const lists = { paths: [], audiences: [], colors: [], weights: [] };
  const index = (list, value) => {
    let i = lists[list].indexOf(value);
    if (i < 0) i = lists[list].push(value) - 1;
    return i;
  };
  const rows = items.map(({ _f: f }) => [
    f.paths.map((p) => index("paths", [p.top, p.sub, p.leaf].filter(Boolean).join("/"))).join("."),
    f.audiences.map((a) => index("audiences", a)).join("."),
    f.colors.map((c) => index("colors", c)).join("."),
    f.weight ? index("weights", f.weight) : "",
    f.isNew ? 1 : 0,
  ].join("|"));
  return { ...lists, rows };
}

/** packFacets back to [{ _f }] (components/ApparelBrowser.js). */
export function unpackFacets(packed) {
  if (!packed?.rows) return [];
  const pick = (list, s) => (s ? s.split(".").map((i) => packed[list][Number(i)]) : []);
  return packed.rows.map((row) => {
    const [paths, audiences, colors, weight, isNew] = row.split("|");
    return {
      _f: {
        paths: pick("paths", paths).map((k) => { const [top, sub = null, leaf = null] = k.split("/"); return { top, sub, leaf }; }),
        audiences: pick("audiences", audiences),
        colors: pick("colors", colors),
        weight: weight === "" ? null : packed.weights[Number(weight)],
        isNew: isNew === "1",
      },
    };
  });
}
