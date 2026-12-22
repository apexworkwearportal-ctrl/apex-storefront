// Category landing pages (server only, read-only): /print/<slug> and /apparel/<category>.
//
// Print: the categories collection (department → category → type). Every category has one short URL,
// /print/<slug> (slug = its slug or id without "sub-"). A type with the same name as its parent
// (e.g. Business Cards › Business Cards) is merged into the parent page so there are no duplicate pages.
// Apparel: the code-defined taxonomy (lib/apparel-taxonomy.js); every node is /apparel/<id>.
//
// Indexing rule: a page is indexed when it lists at least 4 products, or has text written (an admin
// intro, or the guide text in lib/landing-content) and at least one product; otherwise it is noindex
// (and left out of the sitemap). Admin text: print categories carry
// introText / seoTitle / seoDescription / faqs; apparel categories are in settings/apparel_category_pages.
import { cache } from "react";
import { adminDb } from "@/lib/firebase-admin";
import { buildCategoryIndex, categoryWithDescendants, productCategoryIds } from "@/lib/category-match";
import { cardStartingPrices } from "@/lib/starting-prices";
import { listCollection } from "@/lib/live-lists";
import { getProductImage } from "@/lib/product-image";
import { loadApparelSources, remembered } from "@/lib/apparel-browse";
import { APPAREL_TAXONOMY, apparelCategoryPaths, localName, pathWithin, taxonomyKey } from "@/lib/apparel-taxonomy";
import { SITE_NAME, SITE_URL } from "@/lib/apparel-seo";
import { landingContent } from "@/lib/landing-content";
import { getApparelCardPricing } from "@/lib/apparel-pricing";
import { isShownPrintProduct, displayCategoryName, localCategoryName, withCleanText } from "./print-visibility.js";
import { applyPrintOverlay } from "./print-taxonomy-overlay.js";
import { isMainApparelSubcategorySlug, isMainPrintCategorySlug, resolveMainCategoryConfig } from "./main-category-config.js";
import { localizeMainCategoryConfig } from "./main-category-config.fr.js";
import { getLang, getT } from "@/lib/i18n/server";
import { frFaqs, frText, getContentTable, localizeCard, localizeWith } from "@/lib/i18n-content";

// Language: the page loaders below read the visitor's language (apex_lang cookie) and return the
// page text in it (code copy only: lib/landing-content/fr, lib/main-category-config.fr.js, messages
// "landing"). Page titles / descriptions (metadata) and the indexing rule stay English.
// Database text (product / category names, descriptions, admin intro + FAQs) is shown in French when
// it is translated (lib/i18n-content.js, at render only; crumbs and metadata keep their old text);
// apparel taxonomy nodes may carry nameFr.

export const MIN_INDEXABLE_PRODUCTS = 4;
export const RESERVED_PRINT_SLUGS = new Set(["apparel-orders"]); // /print/apparel-orders = staff work sheets

const plain = (v) => JSON.parse(JSON.stringify(v ?? null, (k, x) => (x && typeof x === "object" && typeof x.toDate === "function" ? x.toDate().toISOString() : x)));
const strip = (s) => String(s || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const clip = (s, n) => (s.length > n ? `${s.slice(0, n - 1).replace(/\s+\S*$/, "")}…` : s);
const norm = (s) => String(s || "").trim().toLowerCase();
// Admin FAQs when written, otherwise the default FAQs for the page (lib/landing-content).
// French: the French default FAQs win over admin FAQs saved in English (admin text is translated
// later with the rest of the database content); without French FAQs: admin, then English defaults.
// ownFr: the admin FAQs translated (lib/i18n-content.js): they win in French when there are some.
const faqsFor = (adminFaqs, content, ownFr = null) => {
  if (ownFr?.length) return cleanFaqs(ownFr);
  if (content?.lang === "fr-CA" && content.faqs?.length) return cleanFaqs(content.faqs.map((f) => ({ question: f.q, answer: f.a })));
  const own = cleanFaqs(adminFaqs);
  return own.length ? own : cleanFaqs((content?.faqs || []).map((f) => ({ question: f.q, answer: f.a })));
};
// Indexing rule: 4+ products, or an intro written in admin. Pages with 1-3 products and no admin
// intro stay noindex (thin / near-duplicate), even though they show the default guide text, unless
// their guide text in lib/landing-content is marked `index: true` (a full page written for a range
// that is still growing, e.g. Sheet Stickers) and they have at least one product.
const passesIndexRule = (count, intro, content) => count >= MIN_INDEXABLE_PRODUCTS || intro.length > 0 || (count > 0 && content?.index === true);
// Breadcrumbs: a category named like the one under it (Business Cards › Business Cards) shows once,
// as the deeper (more specific) page.
const dedupeCrumbs = (crumbs) => crumbs.filter((c, i) => norm(c.name) !== norm(crumbs[i + 1]?.name));
const pct = (regular, sale) => (regular > 0 && sale > 0 && sale < regular ? Math.round((1 - sale / regular) * 100) : 0);
const SIDEBAR_ITEMS = 6;
const cleanFaqs = (faqs) => (Array.isArray(faqs) ? faqs : [])
  .map((f) => ({ question: strip(f?.question).slice(0, 300), answer: strip(f?.answer).slice(0, 2000) }))
  .filter((f) => f.question && f.answer)
  .slice(0, 20);

// ---------------------------------------------------------------------------
// Print
// ---------------------------------------------------------------------------

const baseSlug = (c) => String(c.slug || c.id).toLowerCase().replace(/^sub-/, "").replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "");

/**
 * The print category tree: nodes keyed by slug, with merged duplicate types. Built once per request
 * from the category and product lists (read at most once a minute per server, lib/live-lists.js).
 */
export const loadPrintTree = cache(async () => {
  if (!adminDb) return { nodes: new Map(), roots: [], byCategoryId: new Map(), index: buildCategoryIndex([]), products: [] };
  const [catRows, prodRows] = await Promise.all([listCollection("categories"), listCollection("products")]);
  // Stationery + Sheet Stickers until they are saved in Firestore (lib/print-taxonomy-overlay.js).
  const { categories, products } = applyPrintOverlay(
    catRows.map((c) => withCleanText(plain(c))),
    prodRows.map((p) => withCleanText(plain(p))).filter(isShownPrintProduct),
  );
  const byId = new Map(categories.map((c) => [c.id, c]));
  const children = (id) => categories.filter((c) => c.parentId === id).sort((a, b) => (a.displayOrder ?? a.order ?? 999) - (b.displayOrder ?? b.order ?? 999) || String(a.name).localeCompare(String(b.name)));

  // Live departments are the ones marked visible (older duplicate top-level entries are not).
  const roots = categories.filter((c) => !c.parentId && c.isVisible === true)
    .sort((a, b) => (a.displayOrder ?? a.order ?? 999) - (b.displayOrder ?? b.order ?? 999));
  const nodes = new Map(); // slug -> node
  const byCategoryId = new Map(); // category id -> slug (merged types point at their parent)

  const add = (c, parent, depth) => {
    let slug = baseSlug(c);
    if (!slug || RESERVED_PRINT_SLUGS.has(slug)) slug = `${slug || "category"}-${depth}`;
    if (nodes.has(slug)) slug = `${slug}-${baseSlug(parent || { id: "print" })}`;
    const node = { id: c.id, slug, name: displayCategoryName(c.name) || c.id, depth, parentSlug: parent ? byCategoryId.get(parent.id) : null, category: c, childSlugs: [], mergedIds: [c.id] };
    nodes.set(slug, node);
    byCategoryId.set(c.id, slug);
    for (const child of children(c.id)) {
      // Same name as this category: the same page, not a page of its own.
      if (norm(child.name) === norm(c.name) && !children(child.id).length) {
        node.mergedIds.push(child.id);
        byCategoryId.set(child.id, slug);
        continue;
      }
      const childSlug = add(child, c, depth + 1);
      node.childSlugs.push(childSlug);
    }
    return slug;
  };
  for (const r of roots) add(r, null, 0);
  return { nodes, roots: roots.map((r) => byCategoryId.get(r.id)), byCategoryId, index: buildCategoryIndex(categories), products, byId };
});

/** Starting prices for print products: the same number each product page opens on. */
async function printPrices(products) {
  // No SinaLite call per card (lib/starting-prices.js cardStartingPrices).
  const priced = await cardStartingPrices(products).catch(() => new Map());
  const out = new Map();
  products.forEach((p) => {
    const pr = priced.get(String(p.id));
    const price = pr?.price || null;
    const sale = pr?.salePrice && pr.salePrice < price ? pr.salePrice : null;
    out.set(p.id, { price: price > 0 ? price : null, salePrice: sale });
  });
  return out;
}

// English wording when no t() is passed (same text as messages landing.en.js).
const EN_T = (key, vars = {}) => ({
  "landing.printProduct": "Print product",
  "landing.saleOff": `SALE -${vars.pct}%`,
  "landing.sale": "SALE",
  "landing.moreCategories": "More categories",
  "landing.moreOf": `More ${vars.name}`,
})[key] ?? key;

const printCard = (p, prices, t = EN_T) => {
  const { price = null, salePrice = null } = prices.get(p.id) || {};
  const off = pct(price, salePrice);
  return {
    id: p.id,
    name: p.name || p.sinalite?.name || t("landing.printProduct"),
    href: `/products/${p.id}`,
    image: getProductImage(p) || "",
    blurb: clip(strip(p.shortDescription || p.description || ""), 120),
    price,
    salePrice,
    badge: off ? t("landing.saleOff", { pct: off }) : salePrice ? t("landing.sale") : null,
  };
};

/** Sidebar groups (Vistaprint style): each subcategory with its own types, or its products. */
function sidebarGroups(subs, current, siblings, parent, t = EN_T) {
  const groups = subs.map((s) => ({
    name: s.name,
    href: s.href,
    items: (s.children?.length ? s.children : s.products || []).slice(0, SIDEBAR_ITEMS).map(({ name, href }) => ({ name, href })),
    more: (s.children?.length || s.products?.length || 0) > SIDEBAR_ITEMS || Boolean(s.children?.length),
  }));
  if (!groups.length) {
    // A category with no types: list its products, then the other types of the parent.
    groups.push({ name: current.name, href: current.href, items: current.products.slice(0, 10).map(({ name, href }) => ({ name, href })), more: current.products.length > 10 });
  }
  // Parent = all printing (/products) or all apparel (/apparel): "More categories".
  const topLevel = parent.href === "/products" || parent.href === "/apparel";
  if (siblings.length) groups.push({ name: topLevel ? t("landing.moreCategories") : t("landing.moreOf", { name: parent.name }), href: parent.href, items: siblings.map(({ name, href }) => ({ name, href })), more: false });
  return groups;
}

/** Everything a print landing page needs, or null (unknown slug). */
export const getPrintLanding = cache(async (slugOrId) => {
  const tree = await loadPrintTree();
  const key = String(slugOrId || "").toLowerCase();
  const slug = tree.nodes.has(key) ? key : tree.byCategoryId.get(slugOrId) || tree.byCategoryId.get(key) || null;
  const node = slug ? tree.nodes.get(slug) : null;
  if (!node) return null;
  const lang = await getLang();
  const t = await getT(lang);
  // French product / category text (display only; page title, description for Google and crumbs stay as before).
  const tr = await getContentTable(lang);
  const L = (p) => localizeWith(tr, p, "print", lang);

  const crumbs = [];
  for (let n = node; n; n = n.parentSlug ? tree.nodes.get(n.parentSlug) : null) crumbs.unshift({ name: n.name, href: `/print/${n.slug}` });

  // Products in this category or anything under it (exact matching, as the shop sidebar does).
  const ids = new Set(node.mergedIds.flatMap((id) => [...categoryWithDescendants(id, tree.index)]));
  const inCat = tree.products.filter((p) => [...productCategoryIds(p, tree.index)].some((id) => ids.has(id)));
  const prices = await printPrices(inCat);
  const products = inCat.map((p) => printCard(L(p), prices, t)).sort((a, b) => a.name.localeCompare(b.name));

  const productsOf = (n) => {
    const all = new Set(n.mergedIds.flatMap((id) => [...categoryWithDescendants(id, tree.index)]));
    return tree.products.filter((p) => [...productCategoryIds(p, tree.index)].some((id) => all.has(id)));
  };
  const countFor = (n) => productsOf(n).length;
  const ln = (name) => localCategoryName(t, name); // renamed departments in French (lib/print-visibility.js)
  const cn = (n) => frText(tr, "category", n.id, "name", lang) || ln(n.name); // translated category name first
  const link = (s) => { const n = tree.nodes.get(s); return { name: cn(n), href: `/print/${n.slug}`, count: countFor(n), image: n.category.heroImage || n.category.image || "" }; };
  const parent = node.parentSlug ? tree.nodes.get(node.parentSlug) : null;
  const siblings = (parent ? parent.childSlugs : tree.roots).filter((s) => s !== node.slug).map(link);
  const subcategories = node.childSlugs.map(link).filter((c) => c.count > 0);
  const subGroups = node.childSlugs.map((s) => {
    const n = tree.nodes.get(s);
    return {
      ...link(s),
      children: n.childSlugs.map(link).filter((c) => c.count > 0),
      products: productsOf(n).map((p) => ({ name: L(p).name || p.sinalite?.name || t("landing.printProduct"), href: `/products/${p.id}` })).sort((a, b) => a.name.localeCompare(b.name)),
    };
  }).filter((c) => c.count > 0);
  const parentLink = parent ? { name: cn(parent), href: `/print/${parent.slug}` } : { name: t("landing.allPrinting"), href: "/products" };

  const c = node.category;
  const cFr = localizeWith(tr, c, "category", lang); // display text only (intro, summary, FAQs)
  const intro = strip(c.introText || ""); // indexing rule: English
  const content = landingContent("print", node.slug, lang);
  const nameFr = frText(tr, "category", node.id, "name", lang);
  return {
    kind: "print",
    lang,
    slug: node.slug,
    path: `/print/${node.slug}`,
    name: cn(node),
    // French: the translated name (an admin heading is English text from the database).
    heading: (nameFr ? "" : strip(c.seoHeading || "")) || cn(node),
    title: strip(c.seoTitle || "") || `${node.name} | Custom Printing in Canada | ${SITE_NAME}`,
    description: clip(strip(c.seoDescription || "") || strip(c.description || "") || `Order custom ${node.name.toLowerCase()} online with instant pricing and fast turnaround from ${SITE_NAME} in Mississauga, Ontario.`, 160),
    summary: strip(cFr.description || ""),
    intro: strip(cFr.introText || ""),
    lead: content?.lead || "",
    contentLang: content?.lang || "en", // "fr-CA" when the guide text is French
    article: content?.sections || [],
    faqs: faqsFor(c.faqs, content, frFaqs(tr, "category", c.id, lang)),
    heroImage: c.heroImage || c.image || "",
    crumbs: [{ name: t("landing.crumbPrint"), href: "/products" }, ...dedupeCrumbs(crumbs).map((x) => ({ ...x, name: ln(x.name) }))],
    parent: parentLink,
    siblings,
    subcategories,
    products,
    sidebar: sidebarGroups(subGroups, { name: cn(node), href: `/print/${node.slug}`, products }, siblings.filter((s) => s.count > 0), parentLink, t),
    indexable: passesIndexRule(products.length, intro, landingContent("print", node.slug)),
  };
});

// ---------------------------------------------------------------------------
// Apparel
// ---------------------------------------------------------------------------

/** id -> { path, node, parentId } for every node of the apparel taxonomy. */
const APPAREL_NODES = (() => {
  const map = new Map();
  for (const top of APPAREL_TAXONOMY) {
    map.set(top.id, { path: { top: top.id, sub: null, leaf: null }, node: top, parentId: null });
    for (const sub of top.children || []) {
      map.set(sub.id, { path: { top: top.id, sub: sub.id, leaf: null }, node: sub, parentId: top.id });
      for (const leaf of sub.children || []) map.set(leaf.id, { path: { top: top.id, sub: sub.id, leaf: leaf.id }, node: leaf, parentId: sub.id });
    }
  }
  return map;
})();

/** A taxonomy node's name in the visitor's language (nameFr when the taxonomy has one). */
const nodeName = (node, lang) => (lang === "fr-CA" && node?.nameFr) || node?.name || "";

export const isApparelCategoryId = (id) => APPAREL_NODES.has(String(id || ""));
export const apparelCategoryIds = () => [...APPAREL_NODES.keys()];

/** Admin text for apparel category pages: { [id]: { introText, seoTitle, seoDescription, faqs } }. */
export const getApparelCategoryPages = cache(async () => {
  try {
    if (!adminDb) return {};
    const snap = await adminDb.collection("settings").doc("apparel_category_pages").get();
    return snap.exists ? (snap.data()?.pages || {}) : {};
  } catch {
    return {};
  }
});

/** Card price for apparel: 1-piece price, crossed out by the best volume-tier price (as the old archive did). */
function apparelDeal(p) {
  const t = getApparelCardPricing(p);
  const fallback = parseFloat(p.basePrice ?? p.pricing?.basePrice ?? p.pricing?.startingPrice ?? 0) || null;
  if (!t.regularPrice) return { price: fallback, salePrice: null, badge: null };
  return { price: t.regularPrice, salePrice: t.hasTierDeal ? t.bestPrice : null, badge: t.hasTierDeal ? `Up to ${t.bestDiscountPercent}% off` : null, dealQty: t.bestTierMinQty || null };
}

/** Every visible apparel product as a card with its category paths (S&S + Apparel Catalog). */
function extractFabricWeight(text) {
  const s = String(text || "");
  const m = s.match(/\b(\d+(?:\.\d+)?\s*(?:oz\.?(?:\/yd²?)?|gsm))\b/i);
  return m ? m[1].replace(/\.$/, "") : "";
}

// Remembered with the apparel data it is built from (lib/apparel-browse.js loadApparelSources), so
// the few hundred ms of work runs once per list read, not for every visitor. Callers must not
// change the cards in place.
export const loadApparelCards = cache(async () => {
  const sources = await loadApparelSources();
  return remembered("landing-cards", sources, async () => buildApparelCards(sources));
});

function buildApparelCards({ ss, inHouse }) {
  const out = [];
  try {
    for (const { stored: p, pub } of ss) {
      const weight = extractFabricWeight(pub.fabricContent || p.fabricWeight || p.weight);
      const specLine = [pub.brandName, pub.styleName, weight].filter(Boolean).join(" · ");
      out.push({
        id: pub.id,
        name: pub.cardTitle || pub.name,
        brand: [pub.brandName, pub.styleName].filter(Boolean).join(" · "),
        specLine,
        href: `/apparel/${pub.id}`,
        image: pub.cardImage || pub.heroImage || pub.colors?.[0]?.views?.front?.image || pub.images?.[0] || pub.garmentViews?.front?.image || "",
        sortOrder: p.displayOrder ?? p.sortOrder ?? null,
        ...apparelDeal(pub),
        paths: pub.categoryPaths || [],
        methods: pub.decorationMethods || [],
      });
    }
  } catch (e) {
    console.warn("[landing] S&S products failed:", e.message);
  }
  try {
    {
      inHouse.forEach((raw) => {
        const p = plain(raw);
        const weight = extractFabricWeight(p.fabricWeight || p.fabricContent || p.weight);
        const specLine = [p.brand, p.sku, weight].filter(Boolean).join(" · ");
        out.push({
          id: p.id,
          name: p.name || "Custom apparel",
          brand: p.brand || "",
          specLine,
          href: `/apparel/${p.id}`,
          image: getProductImage(p) || p.images?.[0] || p.garmentViews?.front?.image || "",
          sortOrder: p.displayOrder ?? p.sortOrder ?? null,
          ...apparelDeal(p),
          paths: apparelCategoryPaths(p),
          methods: [],
        });
      });
    }
  } catch (e) {
    console.warn("[landing] apparel catalog failed:", e.message);
  }
  return out;
}

export const getApparelLanding = cache(async (id) => {
  const hit = APPAREL_NODES.get(String(id || ""));
  if (!hit) return null;
  const lang = await getLang();
  const t = await getT(lang);
  const nm = (n) => nodeName(n, lang);
  const [cards, pages, tr] = await Promise.all([loadApparelCards(), getApparelCategoryPages(), getContentTable(lang)]);
  const within = (path) => cards.filter((c) => c.paths.some((p) => pathWithin(p, path)));
  // French product names at render (the remembered cards stay English).
  const products = within(hit.path).map(({ paths, ...c }) => localizeCard(tr, c, lang)).sort((a, b) => a.name.localeCompare(b.name));

  const crumbs = [];
  for (let k = String(id); k; k = APPAREL_NODES.get(k)?.parentId) crumbs.unshift({ name: nm(APPAREL_NODES.get(k).node), href: `/apparel/${k}` });
  const link = (k) => ({ name: nm(APPAREL_NODES.get(k).node), href: `/apparel/${k}`, count: within(APPAREL_NODES.get(k).path).length, image: "" });
  const kids = (hit.node.children || []).map((c) => c.id);
  const siblingIds = hit.parentId
    ? (APPAREL_NODES.get(hit.parentId).node.children || []).map((c) => c.id)
    : APPAREL_TAXONOMY.map((t) => t.id);
  const page = pages[id] || {};
  const pageFr = localizeWith(tr, page, "apparelCategory", lang, String(id)); // display text only
  const intro = strip(page.introText || ""); // indexing rule: English
  const content = landingContent("apparel", id, lang);
  const enName = hit.node.name; // title / description (metadata) stay English
  const name = nm(hit.node);
  const parent = hit.parentId ? APPAREL_NODES.get(hit.parentId) : null;
  const parentLink = parent ? { name: nm(parent.node), href: `/apparel/${hit.parentId}` } : { name: t("landing.allApparel"), href: "/apparel" };
  const siblingLinks = siblingIds.filter((k) => k !== String(id)).map(link).filter((s) => s.count > 0);
  const subGroups = kids.map((k) => ({
    ...link(k),
    children: (APPAREL_NODES.get(k).node.children || []).map((c) => link(c.id)).filter((c) => c.count > 0),
    products: within(APPAREL_NODES.get(k).path).map((c) => localizeCard(tr, c, lang)).map(({ name, href }) => ({ name, href })).sort((a, b) => a.name.localeCompare(b.name)),
  })).filter((c) => c.count > 0);
  const methods = [...new Set(products.flatMap((p) => p.methods || []))];
  const how = methods.length ? methods.map((m) => ({ dtf: "DTF printed", screen: "screen printed", embroidery: "embroidered" }[m])).join(", ").replace(/, ([^,]*)$/, " or $1") : "printed or embroidered";
  return {
    kind: "apparel",
    lang,
    slug: String(id),
    taxonomyKey: taxonomyKey(hit.path),
    path: `/apparel/${id}`,
    name,
    // French: the generated heading (an admin heading is English text from the database).
    heading: (lang === "fr-CA" ? "" : strip(page.seoHeading || "")) || t("landing.customName", { name }),
    title: strip(page.seoTitle || "") || `Custom ${enName} with Your Logo | ${SITE_NAME}`,
    description: clip(strip(page.seoDescription || "") || `Custom ${enName.toLowerCase()} ${how} with your logo in Mississauga, Ontario. Live design preview, bulk pricing and shipping across Canada.`, 160),
    summary: "",
    intro: strip(pageFr.introText || ""),
    lead: content?.lead || "",
    contentLang: content?.lang || "en", // "fr-CA" when the guide text is French
    article: content?.sections || [],
    faqs: faqsFor(page.faqs, content, frFaqs(tr, "apparelCategory", String(id), lang)),
    heroImage: "",
    crumbs: [{ name: t("landing.crumbApparel"), href: "/apparel" }, ...crumbs],
    parent: parentLink,
    siblings: siblingLinks,
    subcategories: kids.map(link).filter((c) => c.count > 0),
    products,
    sidebar: sidebarGroups(subGroups, { name, href: `/apparel/${id}`, products }, siblingLinks, parentLink, t),
    indexable: passesIndexRule(products.length, intro),
  };
});

// ---------------------------------------------------------------------------
// Metadata + structured data shared by both
// ---------------------------------------------------------------------------

export function landingMetadata(page) {
  if (!page) return { title: `Not found | ${SITE_NAME}`, robots: { index: false } };
  const image = page.heroImage || page.products.find((p) => p.image)?.image;
  return {
    title: { absolute: clip(page.title, 70) },
    description: page.description,
    // Filter / sort URLs (?sort=, ?page=…) all point back to the clean page.
    alternates: { canonical: page.path },
    robots: page.indexable ? { index: true, follow: true } : { index: false, follow: true },
    openGraph: { title: page.title, description: page.description, url: `${SITE_URL}${page.path}`, siteName: SITE_NAME, locale: "en_CA", type: "website", ...(image ? { images: [{ url: image, alt: page.name }] } : {}) },
  };
}

export function landingJsonLd(page) {
  const crumbs = [{ name: page.lang === "fr-CA" ? "Accueil" : "Home", href: "/" }, ...page.crumbs];
  const out = [{
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: crumbs.map((c, i) => ({ "@type": "ListItem", position: i + 1, name: c.name, item: `${SITE_URL}${c.href === "/" ? "" : c.href}` })),
  }, {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: page.heading,
    description: page.description,
    url: `${SITE_URL}${page.path}`,
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: page.products.length,
      itemListElement: page.products.slice(0, 50).map((p, i) => ({ "@type": "ListItem", position: i + 1, url: `${SITE_URL}${p.href}`, name: p.name })),
    },
  }];
  if (page.faqs.length) {
    out.push({
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: page.faqs.map((f) => ({ "@type": "Question", name: f.question, acceptedAnswer: { "@type": "Answer", text: f.answer } })),
    });
  }
  return out;
}

/** Sitemap entries: category pages that pass the indexing rule (counts only, no pricing: fast). */
export async function landingSitemapEntries() {
  const out = [];
  try {
    const tree = await loadPrintTree();
    const catsOf = new Map(tree.products.map((p) => [p.id, [...productCategoryIds(p, tree.index)]]));
    for (const node of tree.nodes.values()) {
      const ids = new Set(node.mergedIds.flatMap((id) => [...categoryWithDescendants(id, tree.index)]));
      const count = tree.products.filter((p) => catsOf.get(p.id).some((id) => ids.has(id))).length;
      if (passesIndexRule(count, strip(node.category.introText || ""), landingContent("print", node.slug))) out.push({ path: `/print/${node.slug}`, priority: node.depth === 0 ? 0.8 : 0.7 });
    }
  } catch (e) {
    console.warn("[sitemap] print categories failed:", e.message);
  }
  try {
    const [cards, pages] = await Promise.all([loadApparelCards(), getApparelCategoryPages()]);
    for (const [id, hit] of APPAREL_NODES) {
      const count = cards.filter((c) => c.paths.some((p) => pathWithin(p, hit.path))).length;
      if (passesIndexRule(count, strip(pages[id]?.introText || ""))) out.push({ path: `/apparel/${id}`, priority: hit.parentId ? 0.7 : 0.8 });
    }
  } catch (e) {
    console.warn("[sitemap] apparel categories failed:", e.message);
  }
  return out;
}

/** Breadcrumbs for a print product page: Print › department › category (landing page URLs). */
export async function printCrumbsForProduct(product) {
  try {
    const tree = await loadPrintTree();
    const filed = tree.products.find((p) => String(p.id) === String(product?.id)) || product; // with the category changes in lib/print-taxonomy-overlay.js
    const ids = [...productCategoryIds(filed, tree.index)];
    // Deepest category the product is filed under that has a page.
    let best = null;
    for (const id of ids) {
      const slug = tree.byCategoryId.get(id);
      const node = slug ? tree.nodes.get(slug) : null;
      if (node && (!best || node.depth > best.depth)) best = node;
    }
    const crumbs = [];
    for (let n = best; n; n = n.parentSlug ? tree.nodes.get(n.parentSlug) : null) crumbs.unshift({ name: n.name, href: `/print/${n.slug}`, categoryId: n.category?.id || null });
    // The product itself comes last on the page, so a category with its name (Letterhead › Letterhead) is left out.
    const name = filed?.name || filed?.sinalite?.name || "";
    return [{ name: "Print", href: "/products" }, ...dedupeCrumbs([...crumbs, { name }]).slice(0, -1)];
  } catch {
    return [{ name: "Print", href: "/products" }];
  }
}

/** Breadcrumbs for an apparel product: Apparel › department › category (landing page URLs). */
/** Breadcrumbs for an apparel category path. lang "fr-CA" gives French names (display only;
 *  JSON-LD and anything saved keep the English default). */
export function apparelCrumbsForPath(path, lang) {
  const crumbs = [{ name: lang === "fr-CA" ? "Vêtements" : "Apparel", href: "/apparel" }];
  if (!path) return crumbs;
  for (const id of [path.top, path.sub, path.leaf].filter(Boolean)) {
    const hit = APPAREL_NODES.get(id);
    if (hit) crumbs.push({ name: localName(hit.node, lang), href: `/apparel/${id}` });
  }
  return crumbs;
}

// ---------------------------------------------------------------------------
// Print mega menu
// ---------------------------------------------------------------------------

const MENU_ITEMS = 8;

// Highlighted at the top of a department's menu: [label, category slug or product-name pattern].
const MENU_FEATURED = {
  "business-cards-stationery": [
    ["Specialty", "specialty-business-cards"],
    ["Ultra Smooth", /^ultra smooth business cards$/i],
    ["Standard", /^standard business cards$/i],
    ["Soft Touch", /^soft touch business cards$/i],
    ["Painted Edge", /painted edge business cards/i],
    ["Spot UV", /spot uv business cards/i],
    ["Metallic Foil", /^metallic foil business cards$/i], // no embossed foil product yet
  ],
};

/** Every print department with its categories and what's in them, for the header mega menu. */
export const getPrintMenu = cache(async () => {
  const tree = await loadPrintTree();
  const productsOf = (n) => {
    const all = new Set(n.mergedIds.flatMap((id) => [...categoryWithDescendants(id, tree.index)]));
    return tree.products.filter((p) => [...productCategoryIds(p, tree.index)].some((id) => all.has(id)));
  };
  const productLinks = (list) => list.map((p) => ({ name: p.name || p.sinalite?.name || "Print product", href: `/products/${p.id}` }))
    .sort((a, b) => a.name.localeCompare(b.name));
  return tree.roots.map((slug) => {
    const dept = tree.nodes.get(slug);
    const groups = dept.childSlugs.map((s) => {
      const sub = tree.nodes.get(s);
      const count = productsOf(sub).length;
      if (!count) return null;
      // Its types first (Business Cards → Specialty, Folded…), then products that sit in no type.
      const typeNodes = sub.childSlugs.map((t) => tree.nodes.get(t));
      const types = typeNodes.map((t) => ({ name: t.name, href: `/print/${t.slug}`, count: productsOf(t).length })).filter((t) => t.count > 0);
      const inTypes = new Set(typeNodes.flatMap((t) => productsOf(t).map((p) => p.id)));
      const all = [...types, ...productLinks(productsOf(sub).filter((p) => !inTypes.has(p.id)))];
      return { name: sub.name, href: `/print/${sub.slug}`, count, items: all.slice(0, MENU_ITEMS), more: all.length > MENU_ITEMS };
    }).filter(Boolean);
    const featured = (MENU_FEATURED[slug] || []).map(([label, match]) => {
      if (typeof match === "string") {
        const n = tree.nodes.get(match);
        if (!n) return null;
        const list = productsOf(n);
        return list.length ? { name: label, href: `/print/${n.slug}`, image: n.category.image || n.category.heroImage || getProductImage(list[0]) || "" } : null;
      }
      const p = productsOf(dept).find((x) => match.test(x.name || x.sinalite?.name || ""));
      return p ? { name: label, href: `/products/${p.id}`, image: getProductImage(p) || p.images?.[0] || "" } : null;
    }).filter(Boolean);
    // Every category under the department that has products: the menu cards link to these pages.
    const links = {};
    const walk = (s) => {
      const n = tree.nodes.get(s);
      const count = productsOf(n).length;
      if (count) links[n.slug] = { href: `/print/${n.slug}`, count };
      n.childSlugs.forEach(walk);
    };
    dept.childSlugs.forEach(walk);
    return {
      id: slug,
      name: dept.name,
      featured,
      links,
      href: `/print/${dept.slug}`,
      count: productsOf(dept).length,
      image: dept.category.heroImage || dept.category.image || "",
      groups,
    };
  }).filter((d) => d.count > 0);
});

// ---------------------------------------------------------------------------
// Main Category Landing Pages (8 Google Ads / main category pages)
// ---------------------------------------------------------------------------

/** Short spec line shown above a print product name (e.g. "14pt · High-gloss UV"). */
// French labels for the derived spec line (lang "fr-CA").
const SPEC_FR = {
  "Painted edges": "Tranches peintes",
  "Metallic foil": "Dorure métallique",
  "Spot UV": "Vernis UV sélectif",
  "Soft touch laminate": "Laminé toucher velours",
  "Matte laminate": "Laminé mat",
  "Gloss laminate": "Laminé lustré",
  "High-gloss UV": "UV très lustré",
  "Matte finish": "Fini mat",
  "Gloss finish": "Fini lustré",
  "AQ coating": "Enduit AQ",
  "Uncoated, writable": "Non couché, on peut écrire dessus",
  "Recycled stock": "Papier recyclé",
  "Natural kraft": "Kraft naturel",
  "Linen texture": "Texture lin",
  "Pearl shimmer": "Reflets nacrés",
  "Waterproof synthetic": "Synthétique imperméable",
  "Custom shape": "Forme sur mesure",
  "3-hour turnaround": "Prêt en 3 heures",
  "Fast turnaround": "Production rapide",
  "Weatherproof coroplast": "Coroplast résistant aux intempéries",
  "Outdoor aluminum": "Aluminium pour l'extérieur",
  "Lightweight foam board": "Carton mousse léger",
  "Rigid PVC board": "Panneau PVC rigide",
  "Smooth styrene": "Styrène lisse",
  "Durable vinyl": "Vinyle durable",
  "Magnetic vinyl": "Vinyle magnétique",
  "No-adhesive cling": "Électrostatique sans adhésif",
  "Carbonless NCR": "Autocopiant NCR",
  "4-panel folded": "Plié, 4 panneaux",
  "Custom print": "Impression personnalisée",
};

function derivePrintSpecLine(p, fallbackLabel = "", lang = "en") {
  const fr = lang === "fr-CA";
  if (fr && !(p.specLine && String(p.specLine).trim())) {
    const en = derivePrintSpecLine(p, "\u0000", "en");
    if (en === "\u0000") return fallbackLabel || SPEC_FR["Custom print"];
    return en.split(" · ").map((x) => SPEC_FR[x] || x).join(" · ");
  }
  if (p.specLine && String(p.specLine).trim()) return strip(p.specLine).slice(0, 64);
  const name = String(p.name || p.sinalite?.name || "");
  const parts = [];
  const pt = name.match(/\b(\d+\s*pt|\d+\s*lb|\d+\s*mil|\d+\s*oz|\d+\s*mm)\b/i);
  if (pt) parts.push(pt[1].replace(/\s+/g, ""));
  const finishes = [
    [/painted\s*edge/i, "Painted edges"],
    [/metallic\s*foil|gold\s*foil|silver\s*foil|\bfoil\b/i, "Metallic foil"],
    [/spot\s*uv/i, "Spot UV"],
    [/soft\s*touch|suede/i, "Soft touch laminate"],
    [/silk\s*lam|matte\s*lam/i, "Matte laminate"],
    [/gloss\s*lam/i, "Gloss laminate"],
    [/uv\s*gloss|high[- ]gloss/i, "High-gloss UV"],
    [/\bmatte\b/i, "Matte finish"],
    [/\bgloss\b/i, "Gloss finish"],
    [/\baq\b|aqueous/i, "AQ coating"],
    [/writable|uncoated/i, "Uncoated, writable"],
    [/enviro|recycled/i, "Recycled stock"],
    [/\bkraft\b/i, "Natural kraft"],
    [/\blinen\b/i, "Linen texture"],
    [/\bpearl\b/i, "Pearl shimmer"],
    [/waterproof|synthetic|plastic/i, "Waterproof synthetic"],
    [/die[- ]?cut/i, "Custom shape"],
    [/3[- ]?hour/i, "3-hour turnaround"],
    [/quick\s*ship/i, "Fast turnaround"],
    [/coroplast/i, "Weatherproof coroplast"],
    [/aluminum/i, "Outdoor aluminum"],
    [/foam\s*board/i, "Lightweight foam board"],
    [/sintra/i, "Rigid PVC board"],
    [/styrene/i, "Smooth styrene"],
    [/vinyl/i, "Durable vinyl"],
    [/magnet/i, "Magnetic vinyl"],
    [/static\s*cling|cling/i, "No-adhesive cling"],
    [/ncr|carbonless/i, "Carbonless NCR"],
    [/folded/i, "4-panel folded"],
  ];
  for (const [re, label] of finishes) {
    if (re.test(name) && !parts.includes(label)) {
      parts.push(label);
      if (parts.length >= 2) break;
    }
  }
  if (parts.length > 0) return parts.join(" · ");
  return fallbackLabel || "Custom print";
}

function lowestCardPrice(card) {
  const s = Number(card?.salePrice);
  const p = Number(card?.price);
  if (Number.isFinite(s) && s > 0) return s;
  if (Number.isFinite(p) && p > 0) return p;
  return null;
}

/** Admin sort order first, then lowest price first, then alphabetical. */
function sortCategoryCards(cards) {
  return [...cards].sort((a, b) => {
    const ao = a.sortOrder != null && Number.isFinite(Number(a.sortOrder)) ? Number(a.sortOrder) : null;
    const bo = b.sortOrder != null && Number.isFinite(Number(b.sortOrder)) ? Number(b.sortOrder) : null;
    if (ao !== null && bo !== null && ao !== bo) return ao - bo;
    if (ao !== null && bo === null) return -1;
    if (ao === null && bo !== null) return 1;
    const ap = lowestCardPrice(a);
    const bp = lowestCardPrice(b);
    if (ap !== null && bp !== null && ap !== bp) return ap - bp;
    if (ap !== null && bp === null) return -1;
    if (ap === null && bp !== null) return 1;
    return String(a.name || "").localeCompare(String(b.name || ""));
  });
}

function pickHeroImages(adminHeroImages, sections, fallbackHero) {
  const out = [];
  const seen = new Set();
  const push = (url) => {
    const u = String(url || "").trim();
    if (!u || seen.has(u)) return;
    seen.add(u);
    out.push(u);
  };
  (adminHeroImages || []).forEach(push);
  for (const sec of sections) {
    if (out.length >= 3) break;
    if (sec.tileImage) push(sec.tileImage);
  }
  for (const sec of sections) {
    for (const p of sec.allProducts || sec.products || []) {
      if (out.length >= 3) break;
      if (p.image) push(p.image);
    }
    if (out.length >= 3) break;
  }
  if (out.length < 3 && fallbackHero) push(fallbackHero);
  return out.slice(0, 3);
}

/**
 * Server data loader for the 7 main print category pages (/print/<slug>).
 * Returns null if slug is not one of the 7 main print categories or not found.
 */
export const getMainPrintCategoryPage = cache(async (slugOrId) => {
  const tree = await loadPrintTree();
  const key = String(slugOrId || "").toLowerCase();
  const slug = tree.nodes.has(key) ? key : tree.byCategoryId.get(slugOrId) || tree.byCategoryId.get(key) || null;
  if (!slug || !isMainPrintCategorySlug(slug)) return null;
  const node = tree.nodes.get(slug);
  if (!node) return null;
  const lang = await getLang();
  const t = await getT(lang);
  const fr = lang === "fr-CA";
  const tr = await getContentTable(lang); // French product / category text (display only)
  const cn = (n) => frText(tr, "category", n.id, "name", lang) || n.name;

  const ids = new Set(node.mergedIds.flatMap((id) => [...categoryWithDescendants(id, tree.index)]));
  const inCat = tree.products.filter((p) => [...productCategoryIds(p, tree.index)].some((id) => ids.has(id)));
  const prices = await printPrices(inCat);

  const toCard = (p, fallbackSpec) => {
    const base = localizeCard(tr, printCard(p, prices, t), lang, "print"); // nameEn: the English name (analytics)
    return {
      ...base,
      specLine: derivePrintSpecLine(p, fallbackSpec, lang),
      sortOrder: p.displayOrder ?? p.sortOrder ?? p.order ?? null,
      mostPopular: Boolean(p.mostPopular),
    };
  };

  const productsOfNode = (n) => {
    const all = new Set(n.mergedIds.flatMap((id) => [...categoryWithDescendants(id, tree.index)]));
    return tree.products.filter((p) => [...productCategoryIds(p, tree.index)].some((id) => all.has(id)));
  };

  const c = node.category;
  const cfg = localizeMainCategoryConfig(resolveMainCategoryConfig(slug, c, inCat.length), slug, lang, inCat.length);

  // Resolve Level-2 section nodes:
  // If a department has a single L2 wrapper with the same display name (e.g. Business Cards -> sub-business-cards),
  // unwrap it so its children (Business Cards, Specialty Business Cards, Folded Business Cards) become the sections.
  let sectionSlugs = [...node.childSlugs];
  if (sectionSlugs.length === 1) {
    const onlyChild = tree.nodes.get(sectionSlugs[0]);
    if (onlyChild && norm(onlyChild.name) === norm(node.name) && onlyChild.childSlugs.length > 0) {
      sectionSlugs = [...onlyChild.childSlugs];
    }
  }

  // Labels & Packaging tree fix (Section 8.7): fold `sheet-stickers` under `labels-stickers` as an L3 sub-group.
  let foldedSheetStickersNode = null;
  if (slug === "labels-packaging" && sectionSlugs.includes("sheet-stickers") && sectionSlugs.includes("labels-stickers")) {
    foldedSheetStickersNode = tree.nodes.get("sheet-stickers");
    sectionSlugs = sectionSlugs.filter((s) => s !== "sheet-stickers");
  }

  const placedGlobally = new Set();
  const sections = [];

  for (const secSlug of sectionSlugs) {
    const secNode = tree.nodes.get(secSlug);
    if (!secNode) continue;

    // Collect L3 child nodes (plus folded sheet-stickers if this is labels-stickers)
    const l3Nodes = secNode.childSlugs.map((s) => tree.nodes.get(s)).filter(Boolean);
    if (foldedSheetStickersNode && secSlug === "labels-stickers") {
      l3Nodes.push(foldedSheetStickersNode);
    }

    const secSeen = new Set();
    const subGroups = [];

    if (l3Nodes.length > 0) {
      for (const l3 of l3Nodes) {
        const l3Prods = productsOfNode(l3)
          .filter((p) => !secSeen.has(p.id) && !placedGlobally.has(p.id));
        if (!l3Prods.length) continue;
        l3Prods.forEach((p) => { secSeen.add(p.id); placedGlobally.add(p.id); });
        const cards = sortCategoryCards(l3Prods.map((p) => toCard(p, l3.name)));
        subGroups.push({
          slug: l3.slug,
          name: cn(l3),
          href: `/print/${l3.slug}`,
          products: cards,
        });
      }
    }

    // Any remaining products directly on this L2 section
    const directProds = productsOfNode(secNode)
      .filter((p) => !secSeen.has(p.id) && !placedGlobally.has(p.id));
    if (directProds.length > 0) {
      directProds.forEach((p) => { secSeen.add(p.id); placedGlobally.add(p.id); });
      const cards = sortCategoryCards(directProds.map((p) => toCard(p, secNode.name)));
      if (subGroups.length > 0) {
        subGroups.push({ slug: `${secNode.slug}-more`, name: t("landing.moreOf", { name: cn(secNode) }), href: `/print/${secNode.slug}`, products: cards });
      } else {
        subGroups.push({ slug: secNode.slug, name: "", href: `/print/${secNode.slug}`, products: cards });
      }
    }

    const allSecProducts = subGroups.flatMap((g) => g.products);
    if (!allSecProducts.length) continue;

    // If there is only 1 sub-group and its name matches the L2 section (or is empty), render flat without a divider.
    const flatProducts = subGroups.length === 1 && (!subGroups[0].name || norm(subGroups[0].name) === norm(cn(secNode)))
      ? subGroups[0].products
      : null;

    const secPrices = allSecProducts.map(lowestCardPrice).filter((v) => v !== null);
    const minPrice = secPrices.length ? Math.min(...secPrices) : null;
    const tileImage = secNode.category.tileImage || secNode.category.image || secNode.category.heroImage || allSecProducts.find((p) => p.image)?.image || "";
    const description = (fr && cfg.frSectionDescriptions?.[secNode.slug]) || strip(frText(tr, "category", secNode.id, "description", lang) || secNode.category.description || "") || cfg.sectionDescriptions[secNode.slug] || "";

    sections.push({
      slug: secNode.slug,
      name: cn(secNode),
      href: `/print/${secNode.slug}`,
      description,
      tileImage,
      totalCount: allSecProducts.length,
      minPrice,
      products: flatProducts || [],
      subGroups: flatProducts ? [] : subGroups,
      allProducts: allSecProducts,
    });
  }

  // Fallback: if any visible product in this department wasn't covered by an L2, include it so no product is lost.
  const leftovers = inCat.filter((p) => !placedGlobally.has(p.id));
  if (leftovers.length > 0) {
    const cards = sortCategoryCards(leftovers.map((p) => toCard(p, node.name)));
    const lp = cards.map(lowestCardPrice).filter((v) => v !== null);
    sections.push({
      slug: `${node.slug}-other`,
      name: sections.length ? t("landing.moreOf", { name: cn(node) }) : cn(node),
      href: `/print/${node.slug}`,
      description: "",
      tileImage: cards.find((p) => p.image)?.image || "",
      totalCount: cards.length,
      minPrice: lp.length ? Math.min(...lp) : null,
      products: cards,
      subGroups: [],
      allProducts: cards,
    });
  }

  const allShownProducts = sections.flatMap((s) => s.allProducts);
  const allPrices = allShownProducts.map(lowestCardPrice).filter((v) => v !== null);
  const minPrice = allPrices.length ? Math.min(...allPrices) : null;

  const related = tree.roots
    .filter((s) => s !== node.slug)
    .map((s) => {
      const n = tree.nodes.get(s);
      return n && productsOfNode(n).length > 0 ? { name: localCategoryName(t, n.name), href: `/print/${n.slug}` } : null;
    })
    .filter(Boolean);

  const content = landingContent("print", node.slug, lang);
  const intro = strip(c.introText || "");
  const heroImages = pickHeroImages(cfg.heroImages, sections, c.heroImage || c.image || "");

  return {
    kind: "print",
    lang,
    slug: node.slug,
    path: `/print/${node.slug}`,
    name: node.name,
    heading: cfg.h1,
    eyebrow: cfg.eyebrow,
    intro: cfg.intro,
    cta1Label: cfg.cta1Label,
    cta2Label: cfg.cta2Label,
    cta2Url: cfg.cta2Url,
    tilesHeading: cfg.tilesHeading,
    tilesSubheading: cfg.tilesSubheading,
    trustPoints: cfg.trustPoints,
    decorationChips: false,
    heroImages,
    reviewQuotes: cfg.reviewQuotes,
    productsPerSection: 0,
    totalCount: allShownProducts.length,
    minPrice,
    sections,
    related,
    title: strip(c.seoTitle || "") || `${node.name} | Custom Printing in Canada | ${SITE_NAME}`,
    description: clip(strip(c.seoDescription || "") || strip(c.description || "") || `Order custom ${node.name.toLowerCase()} online with instant pricing and fast turnaround from ${SITE_NAME} in Mississauga, Ontario.`, 160),
    article: content?.sections || [],
    faqs: faqsFor(c.faqs, content, frFaqs(tr, "category", c.id, lang)),
    crumbs: [{ name: localCategoryName(t, node.name), href: `/print/${node.slug}` }],
    products: allShownProducts,
    heroImage: heroImages[0] || c.heroImage || c.image || "",
    indexable: passesIndexRule(allShownProducts.length, intro, landingContent("print", node.slug)),
  };
});

// French names for the fixed "Related categories" links of the main apparel pages.
const RELATED_FR = {
  "Business Cards": "Cartes d'affaires",
  "Signs & Banners": "Enseignes et bannières",
  "Vinyl & Decals": "Vinyle et décalques",
  "Labels & Packaging": "Étiquettes et emballages",
  "All Apparel": "Tous les vêtements",
  "T-Shirts": "T-shirts",
  "Sweatshirts & Fleece": "Cotons ouatés et molleton",
  "Polos & Knits": "Polos et tricots",
  Headwear: "Couvre-chefs",
  Outerwear: "Vêtements d’extérieur",
};
const relatedName = (r, lang) => (lang === "fr-CA" && RELATED_FR[r.name] ? { ...r, name: RELATED_FR[r.name] } : r);

// The 6 main apparel sections in Section 8.1 order.
const MAIN_APPAREL_SECTION_IDS = ["tops", "outerwear", "bottoms", "headwear", "accessories", "personal-protection"];

/**
 * Server data loader for the main Apparel category page (/apparel).
 */
export const getMainApparelCategoryPage = cache(async () => {
  const [cards, pages] = await Promise.all([loadApparelCards(), getApparelCategoryPages()]);
  const adminRoot = pages.apparel || {};
  const lang = await getLang();
  // French admin FAQs. Product cards: the page draws the shop cards (apparelCardsById), localized by the route.
  const tr = await getContentTable(lang);
  const t = await getT(lang);
  const fr = lang === "fr-CA";
  const nm = (n) => nodeName(n, lang);
  const cfg = localizeMainCategoryConfig(resolveMainCategoryConfig("apparel", adminRoot, cards.length), "apparel", lang, cards.length);
  const cap = cfg.productsPerSection || 10;

  const within = (path) => cards.filter((c) => c.paths.some((p) => pathWithin(p, path)));
  const sections = [];

  for (const secId of MAIN_APPAREL_SECTION_IDS) {
    const hit = APPAREL_NODES.get(secId);
    if (!hit) continue;
    const allInSec = sortCategoryCards(within(hit.path).map(({ paths, ...c }) => c));
    if (!allInSec.length) continue;

    const secPrices = allInSec.map(lowestCardPrice).filter((v) => v !== null);
    const minPrice = secPrices.length ? Math.min(...secPrices) : null;
    const adminSec = pages[secId] || {};

    // Under Tops, show level-3 sub-groups from the tree (T-Shirts, Sweatshirts & Fleece, Polos & Knits, Activewear Tops, Woven Shirts)
    // capped at `cap` total products across the section so the page stays fast & scannable.
    const l3Nodes = hit.node.children || [];
    const subGroups = [];
    let shownProducts = [];

    if (secId === "tops" && l3Nodes.length > 0) {
      const seen = new Set();
      // Show a full 6-column desktop row (6 styles) per sub-category under Tops so rows are never sparse.
      const perSub = 6;
      for (const l3 of l3Nodes) {
        const l3Hit = APPAREL_NODES.get(l3.id);
        if (!l3Hit) continue;
        const l3Cards = sortCategoryCards(within(l3Hit.path).map(({ paths, ...c }) => c))
          .filter((c) => !seen.has(c.id));
        if (!l3Cards.length) continue;
        const take = l3Cards.slice(0, perSub);
        take.forEach((c) => seen.add(c.id));
        subGroups.push({
          slug: l3.id,
          name: nm(l3),
          href: `/apparel/${l3.id}`,
          totalCount: l3Cards.length,
          products: take,
        });
      }
      shownProducts = subGroups.flatMap((g) => g.products);
    } else {
      shownProducts = allInSec.slice(0, cap);
    }

    const tileImage = adminSec.tileImage || allInSec.find((p) => p.image)?.image || "";
    const description = (fr && cfg.frSectionDescriptions?.[secId]) || strip(adminSec.description || "") || cfg.sectionDescriptions[secId] || "";

    sections.push({
      slug: secId,
      name: nm(hit.node),
      href: `/apparel/${secId}`,
      description,
      tileImage,
      totalCount: allInSec.length,
      minPrice,
      products: subGroups.length ? [] : shownProducts,
      subGroups,
      allProducts: shownProducts,
      viewAllHref: allInSec.length > shownProducts.length ? `/apparel/${secId}` : null,
    });
  }

  const allShownProducts = sections.flatMap((s) => s.allProducts);
  const allPrices = cards.map(lowestCardPrice).filter((v) => v !== null);
  const minPrice = allPrices.length ? Math.min(...allPrices) : null;
  const heroImages = pickHeroImages(cfg.heroImages, sections, "");

  // CTA 2 ("Upload your logo"): open the live Mockup Builder on a featured garment if no custom URL is set.
  const firstProductHref = allShownProducts[0]?.href || "#types";
  const cta2Url = cfg.cta2Url && cfg.cta2Url !== "#types" ? cfg.cta2Url : firstProductHref;

  const content = landingContent("apparel", "apparel", lang);
  const related = [
    { name: "Business Cards", href: "/print/business-cards-stationery" },
    { name: "Signs & Banners", href: "/print/signs-banners" },
    { name: "Vinyl & Decals", href: "/print/vinyl-decals-graphics" },
    { name: "Labels & Packaging", href: "/print/labels-packaging" },
  ].map((r) => relatedName(r, lang));

  return {
    kind: "apparel",
    lang,
    slug: "apparel",
    path: "/apparel",
    name: "Apparel", // also the analytics category name (MainCategoryTracker): stays English
    heading: cfg.h1,
    eyebrow: cfg.eyebrow,
    intro: cfg.intro,
    cta1Label: cfg.cta1Label,
    cta2Label: cfg.cta2Label,
    cta2Url,
    tilesHeading: cfg.tilesHeading,
    tilesSubheading: cfg.tilesSubheading,
    trustPoints: cfg.trustPoints,
    decorationChips: cfg.decorationChips,
    heroImages,
    reviewQuotes: cfg.reviewQuotes,
    productsPerSection: cap,
    totalCount: cards.length,
    minPrice,
    sections,
    related,
    title: strip(adminRoot.seoTitle || "") || `Custom Apparel & Embroidery — T-Shirts, Hoodies, Polos & Hats | ${SITE_NAME}`,
    description: clip(strip(adminRoot.seoDescription || "") || "Custom printed and embroidered t-shirts, hoodies, polos, jackets, hats and bags with your logo. Live design preview, low minimums and bulk pricing across Canada.", 160),
    article: content?.sections || [],
    faqs: faqsFor(adminRoot.faqs, content, frFaqs(tr, "apparelCategory", "apparel", lang)),
    crumbs: [{ name: t("landing.crumbApparel"), href: "/apparel" }],
    products: allShownProducts,
    heroImage: heroImages[0] || "",
    indexable: true,
  };
});

/**
 * Server data loader for the 4 dedicated apparel category landing pages:
 *   /apparel/polos-knits, /apparel/t-shirts, /apparel/sweatshirts-fleece, /apparel/headwear
 * Each shows its own sub-categories as Shop-by-type tiles and product sections (with L3 sub-groups if any).
 */
export const getMainApparelSubcategoryPage = cache(async (id) => {
  const slug = String(id || "").toLowerCase();
  if (!isMainApparelSubcategorySlug(slug)) return null;
  const hit = APPAREL_NODES.get(slug);
  if (!hit) return null;

  const [cards, pages] = await Promise.all([loadApparelCards(), getApparelCategoryPages()]);
  const within = (path) => cards.filter((c) => c.paths.some((p) => pathWithin(p, path)));
  const allCategoryCards = sortCategoryCards(within(hit.path).map(({ paths, ...c }) => c));
  const adminPage = pages[slug] || {};
  const lang = await getLang();
  const t = await getT(lang);
  const fr = lang === "fr-CA";
  const nm = (n) => nodeName(n, lang);
  const tr = await getContentTable(lang); // French admin FAQs
  const cfg = localizeMainCategoryConfig(resolveMainCategoryConfig(slug, adminPage, allCategoryCards.length), slug, lang, allCategoryCards.length);
  const cap = cfg.productsPerSection || 12;

  const sections = [];
  const placedGlobally = new Set();

  for (const child of hit.node.children || []) {
    const childHit = APPAREL_NODES.get(child.id);
    if (!childHit) continue;
    const allInSec = sortCategoryCards(within(childHit.path).map(({ paths, ...c }) => c))
      .filter((c) => !placedGlobally.has(c.id));
    if (!allInSec.length) continue;

    const secPrices = allInSec.map(lowestCardPrice).filter((v) => v !== null);
    const minPrice = secPrices.length ? Math.min(...secPrices) : null;
    const adminSec = pages[child.id] || {};
    const l3Nodes = child.children || [];
    const subGroups = [];
    let shownProducts = [];

    if (l3Nodes.length > 0) {
      const seen = new Set();
      const perSub = 6;
      for (const l3 of l3Nodes) {
        const l3Hit = APPAREL_NODES.get(l3.id);
        if (!l3Hit) continue;
        const l3Cards = sortCategoryCards(within(l3Hit.path).map(({ paths, ...c }) => c))
          .filter((c) => !seen.has(c.id) && !placedGlobally.has(c.id));
        if (!l3Cards.length) continue;
        const take = l3Cards.slice(0, perSub);
        take.forEach((c) => { seen.add(c.id); placedGlobally.add(c.id); });
        subGroups.push({
          slug: l3.id,
          name: nm(l3),
          href: `/apparel/${l3.id}`,
          totalCount: l3Cards.length,
          products: take,
        });
      }
      shownProducts = subGroups.flatMap((g) => g.products);
    }

    if (!subGroups.length) {
      shownProducts = allInSec.slice(0, cap);
      shownProducts.forEach((c) => placedGlobally.add(c.id));
    }

    const tileImage = adminSec.tileImage || allInSec.find((p) => p.image)?.image || "";
    const description = (fr && cfg.frSectionDescriptions?.[child.id]) || strip(adminSec.description || "") || cfg.sectionDescriptions[child.id] || "";

    sections.push({
      slug: child.id,
      name: nm(child),
      href: `/apparel/${child.id}`,
      description,
      tileImage,
      totalCount: allInSec.length,
      minPrice,
      products: subGroups.length ? [] : shownProducts,
      subGroups,
      allProducts: shownProducts,
      viewAllHref: allInSec.length > shownProducts.length ? `/apparel/${child.id}` : null,
    });
  }

  // Fallback if any products sit directly on the category without matching a child
  const leftovers = allCategoryCards.filter((c) => !placedGlobally.has(c.id));
  if (!sections.length && leftovers.length > 0) {
    const shown = leftovers.slice(0, cap);
    const lp = leftovers.map(lowestCardPrice).filter((v) => v !== null);
    sections.push({
      slug: hit.node.id,
      name: nm(hit.node),
      href: `/apparel/${hit.node.id}`,
      description: "",
      tileImage: leftovers.find((p) => p.image)?.image || "",
      totalCount: leftovers.length,
      minPrice: lp.length ? Math.min(...lp) : null,
      products: shown,
      subGroups: [],
      allProducts: shown,
      viewAllHref: null,
    });
  }

  const allShownProducts = sections.flatMap((s) => s.allProducts);
  const allPrices = allCategoryCards.map(lowestCardPrice).filter((v) => v !== null);
  const minPrice = allPrices.length ? Math.min(...allPrices) : null;
  const heroImages = pickHeroImages(cfg.heroImages, sections, "");
  const firstProductHref = allShownProducts[0]?.href || "#types";
  const cta2Url = cfg.cta2Url && cfg.cta2Url !== "#types" ? cfg.cta2Url : firstProductHref;

  const content = landingContent("apparel", slug, lang);
  const intro = strip(adminPage.introText || "");
  const enName = hit.node.name; // title / description (metadata) stay English

  // Build crumbs: Apparel -> (optional parent like Tops) -> Current
  const trail = [];
  for (let k = slug; k; k = APPAREL_NODES.get(k)?.parentId) {
    trail.unshift({ name: nm(APPAREL_NODES.get(k).node), href: `/apparel/${k}` });
  }
  const crumbs = [{ name: t("landing.crumbApparel"), href: "/apparel" }, ...trail];

  const related = [
    { name: "All Apparel", href: "/apparel" },
    { name: "T-Shirts", href: "/apparel/t-shirts" },
    { name: "Sweatshirts & Fleece", href: "/apparel/sweatshirts-fleece" },
    { name: "Polos & Knits", href: "/apparel/polos-knits" },
    { name: "Headwear", href: "/apparel/headwear" },
    { name: "Outerwear", href: "/apparel/outerwear" },
  ].filter((r) => r.href !== `/apparel/${slug}`).map((r) => relatedName(r, lang));

  return {
    kind: "apparel",
    lang,
    slug,
    path: `/apparel/${slug}`,
    name: enName, // also the analytics category name (MainCategoryTracker): stays English
    heading: cfg.h1,
    eyebrow: cfg.eyebrow,
    intro: cfg.intro,
    cta1Label: cfg.cta1Label,
    cta2Label: cfg.cta2Label,
    cta2Url,
    tilesHeading: cfg.tilesHeading,
    tilesSubheading: cfg.tilesSubheading,
    trustPoints: cfg.trustPoints,
    decorationChips: cfg.decorationChips,
    heroImages,
    reviewQuotes: cfg.reviewQuotes,
    productsPerSection: cap,
    totalCount: allCategoryCards.length,
    minPrice,
    sections,
    related,
    title: strip(adminPage.seoTitle || "") || `Custom ${enName} with Your Logo | ${SITE_NAME}`,
    description: clip(strip(adminPage.seoDescription || "") || `Custom ${enName.toLowerCase()} printed or embroidered with your logo in Mississauga, Ontario. Live design preview, bulk pricing and shipping across Canada.`, 160),
    article: content?.sections || [],
    faqs: faqsFor(adminPage.faqs, content, frFaqs(tr, "apparelCategory", slug, lang)),
    crumbs,
    products: allShownProducts,
    heroImage: heroImages[0] || "",
    indexable: passesIndexRule(allCategoryCards.length, intro, landingContent("apparel", slug)),
  };
});
