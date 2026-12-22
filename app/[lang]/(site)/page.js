import HomeClient from "@/components/HomeClient";
import { adminDb } from "@/lib/firebase-admin";
import { getApparelCardPricing } from "@/lib/apparel-pricing";
import { getProductImage } from "@/lib/product-image";
import { cardStartingPrice, withLocalStartingPrices } from "@/lib/starting-price-display";
import { cardStartingPrices, listStartingPrices, startingPriceStoreMode } from "@/lib/starting-prices";
import { inOrderBy, listCollection } from "@/lib/live-lists";
import { loadApparelSources, remembered } from "@/lib/apparel-browse";
import { isShownPrintProduct, displayCategoryName, withCleanText } from "@/lib/print-visibility";
import { apparelFacets, pathWithin, taxonomyKey } from "@/lib/apparel-taxonomy";
import { getT } from "@/lib/i18n/server";
import { LANG_SEGMENTS } from "@/lib/i18n/route-lang";
import { notFound } from "next/navigation";
import { frText, getContentTable, localizeCard, localizeWith } from "@/lib/i18n-content";

export const metadata = { alternates: { canonical: "/" } };

// Card price fields for one product. Apparel never uses site/category/product sales:
// it shows its 1-piece price crossed out by the best volume-tier price.
// t: this request's translator (lib/i18n/server.js getT), for the badge and label words.
function cardPriceFields(p, globalSaleDiscount, t) {
  if (p.isApparel) {
    const tier = getApparelCardPricing(p);
    return {
      price: tier.regularPrice > 0 ? `$${tier.regularPrice.toFixed(2)}` : "",
      salePrice: tier.hasTierDeal ? `$${tier.bestPrice.toFixed(2)}` : null,
      saleDiscountPercent: tier.hasTierDeal ? tier.bestDiscountPercent : null,
      saleBadge: tier.hasTierDeal ? t("home.apparel.upTo", { percent: tier.bestDiscountPercent }) : null,
      saleLabel: tier.hasTierDeal ? t("home.apparel.asLowAs") : null,
    };
  }
  const rawPrice = cardStartingPrice(p);
  const prodDiscount = parseFloat(p.saleDiscountPercent ?? p.pricing?.saleDiscountPercent);
  const effectiveDiscount = (!isNaN(prodDiscount) && prodDiscount > 0 && prodDiscount < 100) ? prodDiscount : globalSaleDiscount;
  const hasSale = !isNaN(effectiveDiscount) && effectiveDiscount > 0 && effectiveDiscount < 100;
  // Today's sale first (an ended sale never lingers); the stored sale price only for products
  // without an automatic starting price.
  const salePrice = (rawPrice > 0 && hasSale)
    ? Math.round(rawPrice * (1 - effectiveDiscount / 100) * 100) / 100
    : (rawPrice > 0 && !p.pricing?.auto && p.pricing?.salePrice !== undefined && p.pricing?.salePrice !== null && parseFloat(p.pricing.salePrice) < rawPrice)
      ? parseFloat(p.pricing.salePrice)
      : null;
  return {
    price: rawPrice > 0 ? `$${rawPrice.toFixed(2)}` : "",
    salePrice: salePrice !== null ? `$${salePrice.toFixed(2)}` : null,
    saleDiscountPercent: hasSale ? effectiveDiscount : null,
  };
}

// Built for every visitor with live data (no cached copy of the page anywhere).
export const dynamic = "force-dynamic";

/**
 * Print cards: the same starting price as the product page and the category cards
 * (lib/starting-prices.js cardStartingPrices).
 */
async function withShownPrintPrices(items) {
  const ids = items.map((it) => String(it?.href || "").match(/^\/products\/([^/?#]+)/)).map((m) => (m ? decodeURIComponent(m[1]) : null));
  const wanted = new Set(ids.filter(Boolean));
  const docs = wanted.size ? (await listCollection("products")).filter((d) => wanted.has(String(d.id))) : [];
  const prices = await cardStartingPrices(docs).catch(() => new Map());
  return items.map((it, i) => {
    if (!ids[i]) return it;
    const p = prices.get(ids[i]);
    if (!(p?.price > 0)) return { ...it, price: "", salePrice: null, saleDiscountPercent: null };
    const sale = p.salePrice > 0 && p.salePrice < p.price ? p.salePrice : null;
    return { ...it, price: `${p.price.toFixed(2)}`, salePrice: sale ? `${sale.toFixed(2)}` : null, saleDiscountPercent: sale ? p.saleDiscountPercent : null };
  });
}

const plainJson = (v) => JSON.parse(JSON.stringify(v, (k, x) => (x && typeof x === "object" && typeof x.toDate === "function" ? x.toDate().toISOString() : x)));

async function getCategories() {
  const fallbackCategories = [
    { id: "business-cards", name: "Business Cards", description: "Standard, premium, and silk cardstocks with custom coating overlays.", heroImage: "https://images.unsplash.com/photo-1589254065878-42c9da997008?q=80&w=600&auto=format&fit=crop" },
    { id: "gloss-flyers", name: "Gloss Flyers", description: "Vibrant full-color promotional flyers on lightweight gloss paper.", heroImage: "https://images.unsplash.com/photo-1606857521015-7f9fcf423740?q=80&w=600&auto=format&fit=crop" },
    { id: "premium-brochures", name: "Premium Brochures", description: "Bi-fold, tri-fold, and custom folding layouts for marketing campaigns.", heroImage: "https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?q=80&w=600&auto=format&fit=crop" },
    { id: "apparel", name: "Custom Apparel", description: "High quality corporate workwear, embroidered hoodies, and safety gear.", heroImage: "https://images.unsplash.com/photo-1521572267360-ee0c2909d518?q=80&w=600&auto=format&fit=crop" },
    { id: "ncr-forms", name: "NCR Forms", description: "Carbonless invoice and receipt books for business operations.", heroImage: "https://images.unsplash.com/photo-1450133064473-71024230f91b?q=80&w=600&auto=format&fit=crop" },
    { id: "coroplast-yard-signs", name: "Coroplast Yard Signs", description: "Weatherproof fluted plastic signs for real estate and local advertisements.", heroImage: "https://images.unsplash.com/photo-1563245372-f21724e3856d?q=80&w=600&auto=format&fit=crop" },
    { id: "vinyl-banners", name: "Vinyl Banners", description: "Heavy-duty outdoor banners with grommets for events and trade shows.", heroImage: "https://images.unsplash.com/photo-1541888946425-d0fbb186a5b3?q=80&w=600&auto=format&fit=crop" },
    { id: "labels-stickers", name: "Labels & Stickers", description: "Custom roll labels, product decals, and die-cut branding stickers.", heroImage: "https://images.unsplash.com/photo-1572375992501-4b0892d50c69?q=80&w=600&auto=format&fit=crop" }
  ];

  if (!adminDb) {
    return fallbackCategories;
  }

  try {
    // The category list as read for the other shop pages (at most a minute old, lib/live-lists.js),
    // in the order Firestore's orderBy("displayOrder") gave: only categories that have the field.
    const rows = inOrderBy(await listCollection("categories"), "displayOrder");
    if (!rows.length) {
      return fallbackCategories;
    }
    // Plain JSON for the page (Firestore timestamps such as fulfillmentUpdatedAt become ISO strings;
    // a Timestamp can't be passed to the page and broke the whole category section).
    return rows.map(({ id, ...data }) => plainJson(withCleanText({ id, ...data, name: displayCategoryName(data.name) })));
  } catch (error) {
    console.warn("Firestore error fetching categories, serving fallback:", error);
    return fallbackCategories;
  }
}

/** The admin's own home page picks (settings/homepageFeatured), or null. */
async function getFeaturedSetting() {
  if (!adminDb) return null;
  try {
    const featDoc = await adminDb.collection("settings").doc("homepageFeatured").get();
    const items = featDoc.exists ? featDoc.data()?.items : null;
    return Array.isArray(items) && items.length > 0 ? items : null;
  } catch (e) {
    console.warn("Could not load homepageFeatured settings:", e);
    return null;
  }
}

async function getFeaturedProducts(homeCategories, featuredSetting, t) {
  // 1. Check if admin configured custom homepage featured products
  const items = await featuredSetting;
  if (items) {
    // Apparel picks are priced from the Apparel Catalog list (at most a minute old, lib/live-lists.js).
    const wantsApparel = items.some((item) => /^\/apparel\//.test(String(item?.href || "")));
    const apparelById = wantsApparel
      ? new Map((await listCollection("apparel_products").catch(() => [])).map(({ id, ...data }) => [String(id), data]))
      : new Map();
    return withShownPrintPrices(items.map((item) => {
      const m = String(item?.href || "").match(/^\/apparel\/([^/?#]+)/);
      if (!m) return item;
      let id = m[1];
      try { id = decodeURIComponent(id); } catch { return item; }
      const found = apparelById.get(id);
      if (!found) return item;
      const data = { ...found, isApparel: true };
      return { ...item, ...cardPriceFields(data, null, t), image: item.image || getProductImage(data) };
    }));
  }

  let allProducts = [];
  let globalSaleDiscount = null;
  if (adminDb) {
    try {
      // The product lists as read for the shop pages (at most a minute old, lib/live-lists.js).
      const [prodRows, apparelRows, pricingSnap] = await Promise.all([
        listCollection("products"),
        listCollection("apparel_products").catch(() => []),
        adminDb.collection("settings").doc("pricing").get().catch(() => null)
      ]);

      if (pricingSnap && pricingSnap.exists) {
        const gDiscount = parseFloat(pricingSnap.data()?.saleDiscountPercent);
        if (!isNaN(gDiscount) && gDiscount > 0 && gDiscount < 100) {
          globalSaleDiscount = gDiscount;
        }
      }
      
      prodRows.forEach(({ id, ...data }) => {
        if (isShownPrintProduct(data)) {
          allProducts.push({ id, isApparel: false, ...data });
        }
      });

      // Development: starting prices worked out on this computer (live Firestore is never written).
      if (startingPriceStoreMode() === "local") {
        const local = await listStartingPrices().catch(() => new Map());
        allProducts = withLocalStartingPrices(allProducts, Object.fromEntries(local));
      }

      apparelRows.forEach(({ id, ...data }) => {
        if (data.isVisible !== false) {
          allProducts.push({ 
            id, 
            isApparel: true, 
            ...data,
            image: getProductImage(data)
          });
        }
      });
    } catch (err) {
      console.warn("Firestore error fetching products for homepage:", err);
    }
  }

  const badgesList = ["bestSeller", "trending", "popular", "topRated", "featured", "hotPick", "commercialChoice", "customerFavorite"].map((k) => t(`home.badges.${k}`));

  // Select up to 8 categories visible on home
  const targetCategories = (homeCategories || []).slice(0, 8);
  const featured = [];
  const addedProductIds = new Set();

  targetCategories.forEach((cat, index) => {
    const catIdStr = String(cat.id || "").toLowerCase();
    const catNameStr = String(cat.name || "").toLowerCase();

    // Find products matching this category
    const matchingProducts = allProducts.filter(p => {
      if (addedProductIds.has(p.id)) return false;
      const pCatId = String(p.categoryId || p.category || "").toLowerCase();
      const pCatName = String(p.categoryName || "").toLowerCase();
      return pCatId === catIdStr || 
             pCatName === catNameStr || 
             (pCatId && catIdStr && (pCatId.includes(catIdStr) || catIdStr.includes(pCatId))) ||
             (catNameStr && (pCatId.includes(catNameStr) || (p.category && String(p.category).toLowerCase().includes(catNameStr))));
    });

    if (matchingProducts.length > 0) {
      const selected = matchingProducts.find(p => p.badge || p.isFeatured || p.isBestSeller) || matchingProducts[0];
      addedProductIds.add(selected.id);
      
      const priceFields = cardPriceFields(selected, globalSaleDiscount, t);

      featured.push({
        id: selected.id,
        name: selected.name || selected.title || cat.name,
        category: cat.name,
        categoryId: cat.id,
        ...priceFields,
        image: getProductImage(selected) || cat.heroImage || "https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?q=80&w=600&auto=format&fit=crop",
        badge: selected.badge || badgesList[index % badgesList.length],
        href: selected.isApparel ? `/apparel/${selected.id}` : `/products/${selected.id}`
      });
    }
  });

  // If fewer than 6, fill with top available products
  if (featured.length < 6) {
    for (const p of allProducts) {
      if (featured.length >= 8) break;
      if (!addedProductIds.has(p.id)) {
        addedProductIds.add(p.id);
        const priceFields = cardPriceFields(p, globalSaleDiscount, t);

        featured.push({
          id: p.id,
          name: p.name || p.title || t("home.featured.customProduct"),
          category: p.categoryName || p.category || t("home.featured.commercialPrint"),
          categoryId: p.categoryId || "",
          ...priceFields,
          image: getProductImage(p) || "https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?q=80&w=600&auto=format&fit=crop",
          badge: badgesList[featured.length % badgesList.length],
          href: p.isApparel ? `/apparel/${p.id}` : `/products/${p.id}`
        });
      }
    }
  }

  return withShownPrintPrices(featured);
}

// Apparel tiles on the home page, in this order; a tile shows only when it has products.
// key: the tile's words in lib/i18n/messages/home.*.js (tiles.<key>), put in per visitor in Home().
const HOME_APPAREL_TILES = [
  { key: "tShirts", name: "T-Shirts", path: { top: "tops", sub: "t-shirts" }, desc: "Cotton, blend and performance tees" },
  { key: "hoodies", name: "Hoodies & Sweatshirts", path: { top: "tops", sub: "sweatshirts-fleece" }, desc: "Pullover hoodies, crewnecks and zips" },
  { key: "polos", name: "Polos", path: { top: "tops", sub: "polos-knits" }, desc: "Embroidered polos for teams and staff" },
  { key: "hats", name: "Hats & Headwear", path: { top: "headwear" }, desc: "Trucker caps, snapbacks and beanies" },
  { key: "jackets", name: "Jackets & Outerwear", path: { top: "outerwear" }, desc: "Work jackets, soft shells and coats" },
  { key: "hiVis", name: "Hi-Vis & Safety", path: { top: "personal-protection", sub: "hi-vis" }, desc: "High-visibility workwear for crews" },
];

/** Apparel for the home page: { tiles, products } (shop cards, prices as on /apparel). */
// Built from the shop's apparel data and remembered with it (lib/apparel-browse.js), so the work on
// 470 products runs once per list read, not for every visitor.
async function getApparelHome() {
  const sources = await loadApparelSources();
  return remembered("home", sources, async () => buildApparelHome(sources));
}

function buildApparelHome({ ss, inHouse }) {
  const items = ss.map((s) => s.pub);
  for (const p of inHouse) items.push(JSON.parse(JSON.stringify(p, (k, x) => (x && typeof x === "object" && typeof x.toDate === "function" ? x.toDate().toISOString() : x))));
  const cards = items.map((p) => {
    const views = p.garmentViews || p.apparelViews || {};
    const t = getApparelCardPricing(p);
    return {
      id: p.id,
      name: p.cardTitle || p.name || "Custom apparel",
      brand: [p.brandName || p.brand, p.sku].filter(Boolean).join(" · "),
      image: p.cardImage || p.heroImage || views.front?.image || getProductImage(p) || "",
      href: `/apparel/${encodeURIComponent(p.id)}`,
      price: t.regularPrice > 0 ? t.regularPrice : null,
      bestPrice: t.hasTierDeal ? t.bestPrice : null,
      bestDiscountPercent: t.hasTierDeal ? t.bestDiscountPercent : null,
      colors: Array.isArray(p.colors) ? p.colors.filter((c) => c && c.hex).slice(0, 5).map((c) => c.hex) : [],
      colorCount: Array.isArray(p.colors) ? p.colors.length : 0,
      paths: apparelFacets(p).paths,
    };
  }).filter((c) => c.image && c.price);

  // Each tile shows a different product picture where it can.
  const usedImages = new Set();
  const tiles = HOME_APPAREL_TILES.map((t) => {
    const inTile = cards.filter((c) => c.paths.some((p) => pathWithin(p, t.path)));
    const image = (inTile.find((c) => !usedImages.has(c.image)) || inTile[0])?.image || "";
    usedImages.add(image);
    return { key: t.key, name: t.name, desc: t.desc, href: `/apparel?category=${encodeURIComponent(taxonomyKey(t.path))}`, count: inTile.length, image };
  }).filter((t) => t.count > 0);

  // One product from each tile first (variety), then the rest; at most 8.
  const picked = [];
  for (const t of HOME_APPAREL_TILES) {
    const c = cards.find((x) => !picked.includes(x) && x.paths.some((p) => pathWithin(p, t.path)));
    if (c) picked.push(c);
  }
  for (const c of cards) if (picked.length < 8 && !picked.includes(c)) picked.push(c);
  return { tiles, products: picked.slice(0, 8).map(({ paths, ...c }) => c) };
}

/** A category tile with no photo uploaded in admin (e.g. Stationery, Sheet Stickers) shows the photo
 *  of a product filed in it or in one of its subcategories. Changes the page's copies only. */
async function fillMissingTileImages(homeCategories, categories) {
  const missing = homeCategories.filter((c) => !c.heroImage);
  if (!missing.length || !adminDb) return;
  try {
    const products = (await listCollection("products")).filter((p) => isShownPrintProduct(p));
    const parentOf = new Map(categories.map((c) => [c.id, c.parentId || null]));
    const within = (catId, ancestorId) => {
      for (let id = catId, hops = 0; id && hops < 6; id = parentOf.get(id), hops++) if (id === ancestorId) return true;
      return false;
    };
    for (const cat of missing) {
      const hit = products.find((p) => within(p.categoryId, cat.id) && getProductImage(p));
      if (hit) cat.heroImage = getProductImage(hit);
    }
  } catch (e) {
    console.warn("[home] category tile photos:", e.message);
  }
}

export default async function Home({ params }) {
  // /apple-touch-icon.png, /ads.txt... (files the proxy skips) land here with the file name as the
  // language: 404 before any database read (app/[lang]/layout.js checks too).
  if (!LANG_SEGMENTS.includes((await params).lang)) notFound();
  // The apparel part doesn't depend on the categories: both are read side by side.
  // The apparel part and the admin's featured picks don't depend on the categories: all three are
  // read side by side.
  const apparelPromise = getApparelHome();
  apparelPromise.catch(() => {});
  const featuredSetting = getFeaturedSetting();
  const t = await getT();
  const categories = await getCategories();
  
  // Filter categories to show on home and sort by home page display order
  const homeCategories = categories
    .filter(cat => cat.showOnHome !== false)
    .sort((a, b) => {
      const orderA = a.homeOrder !== undefined ? parseInt(a.homeOrder) : (a.displayOrder || 0);
      const orderB = b.homeOrder !== undefined ? parseInt(b.homeOrder) : (b.displayOrder || 0);
      return orderA - orderB;
    });

  await fillMissingTileImages(homeCategories, categories);

  const [featuredProducts, apparelData] = await Promise.all([getFeaturedProducts(homeCategories, featuredSetting, t), apparelPromise]);
  // Tile words in the visitor's language (the remembered apparel data itself stays in English).
  const apparelTiles = apparelData?.tiles
    ? { ...apparelData, tiles: apparelData.tiles.map((tile) => (tile.key ? { ...tile, name: t(`home.tiles.${tile.key}.name`), desc: t(`home.tiles.${tile.key}.desc`) } : tile)) }
    : apparelData;

  // French database text (lib/i18n-content.js), at render only: the categories were matched to
  // products above by their English names, and the remembered apparel cards stay English.
  const tr = await getContentTable(t.lang);
  if (!tr) return <HomeClient categories={homeCategories} featuredProducts={featuredProducts} apparel={apparelTiles} />;
  const catName = (id, name) => frText(tr, "category", id, "name", t.lang) || name;
  const categoriesShown = homeCategories.map((cat) => localizeWith(tr, cat, "category", t.lang));
  const featuredShown = (featuredProducts || []).map((item) => {
    const card = localizeCard(tr, item, t.lang);
    return item?.categoryId && item.category ? { ...card, category: catName(item.categoryId, item.category) } : card;
  });
  const apparel = apparelTiles?.products ? { ...apparelTiles, products: apparelTiles.products.map((c) => localizeCard(tr, c, t.lang)) } : apparelTiles;
  return <HomeClient categories={categoriesShown} featuredProducts={featuredShown} apparel={apparel} />;
}
