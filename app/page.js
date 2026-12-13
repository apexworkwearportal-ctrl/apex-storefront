import HomeClient from "@/components/HomeClient";
import { adminDb } from "@/lib/firebase-admin";
import { getApparelCardPricing } from "@/lib/apparel-pricing";
import { getProductImage } from "@/lib/product-image";
import { cardStartingPrice, withLocalStartingPrices } from "@/lib/starting-price-display";
import { getStartingPrice, listStartingPrices, shownStartingPrice, startingPriceStoreMode } from "@/lib/starting-prices";
import { isShownPrintProduct, displayCategoryName, withCleanText } from "@/lib/print-visibility";
import { getSsSettings, listSsProducts } from "@/lib/ss-store";
import { toPublicSsProduct } from "@/lib/ss-catalog";
import { apparelFacets, pathWithin, taxonomyKey } from "@/lib/apparel-taxonomy";

export const metadata = { alternates: { canonical: "/" } };

// Card price fields for one product. Apparel never uses site/category/product sales:
// it shows its 1-piece price crossed out by the best volume-tier price.
function cardPriceFields(p, globalSaleDiscount) {
  if (p.isApparel) {
    const t = getApparelCardPricing(p);
    return {
      price: t.regularPrice > 0 ? `$${t.regularPrice.toFixed(2)}` : "",
      salePrice: t.hasTierDeal ? `$${t.bestPrice.toFixed(2)}` : null,
      saleDiscountPercent: t.hasTierDeal ? t.bestDiscountPercent : null,
      saleBadge: t.hasTierDeal ? `Up to ${t.bestDiscountPercent}% off` : null,
      saleLabel: t.hasTierDeal ? "As low as" : null,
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

// Cached until the site refresh clears it (lib/site-refresh.js): never by time, so a price shown here
// is always the current one.
export const revalidate = false;

/** Print cards: the same starting price as the product page and category cards (shownStartingPrice). */
async function withShownPrintPrices(items) {
  return Promise.all(items.map(async (it) => {
    const m = String(it?.href || "").match(/^\/products\/([^/?#]+)/);
    if (!m) return it;
    const id = decodeURIComponent(m[1]);
    const auto = await getStartingPrice(id);
    const p = auto ? await shownStartingPrice(id, auto) : null;
    if (!(p?.price > 0)) return { ...it, price: "", salePrice: null, saleDiscountPercent: null };
    const sale = p.salePrice > 0 && p.salePrice < p.price ? p.salePrice : null;
    return { ...it, price: `${p.price.toFixed(2)}`, salePrice: sale ? `${sale.toFixed(2)}` : null, saleDiscountPercent: sale ? p.saleDiscountPercent : null };
  }));
}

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
    const snap = await adminDb.collection("categories").orderBy("displayOrder", "asc").get();
    if (snap.empty) {
      return fallbackCategories;
    }
    const list = [];
    snap.forEach(doc => {
      list.push(withCleanText({ id: doc.id, ...doc.data(), name: displayCategoryName(doc.data().name) }));
    });
    return list;
  } catch (error) {
    console.warn("Firestore error fetching categories, serving fallback:", error);
    return fallbackCategories;
  }
}

async function getFeaturedProducts(homeCategories) {
  // 1. Check if admin configured custom homepage featured products
  if (adminDb) {
    try {
      const featDoc = await adminDb.collection("settings").doc("homepageFeatured").get();
      if (featDoc.exists && Array.isArray(featDoc.data()?.items) && featDoc.data().items.length > 0) {
        const items = featDoc.data().items;
        return withShownPrintPrices(await Promise.all(items.map(async (item) => {
          const m = String(item?.href || "").match(/^\/apparel\/([^/?#]+)/);
          if (!m) return item;
          try {
            const snap = await adminDb.collection("apparel_products").doc(decodeURIComponent(m[1])).get();
            if (!snap.exists) return item;
            const data = { ...snap.data(), isApparel: true };
            return { ...item, ...cardPriceFields(data, null), image: item.image || getProductImage(data) };
          } catch {
            return item;
          }
        })));
      }
    } catch (e) {
      console.warn("Could not load homepageFeatured settings:", e);
    }
  }

  let allProducts = [];
  let globalSaleDiscount = null;
  if (adminDb) {
    try {
      const [prodSnap, apparelSnap, pricingSnap] = await Promise.all([
        adminDb.collection("products").get(),
        adminDb.collection("apparel_products").get().catch(() => ({ forEach: () => {} })),
        adminDb.collection("settings").doc("pricing").get().catch(() => null)
      ]);

      if (pricingSnap && pricingSnap.exists) {
        const gDiscount = parseFloat(pricingSnap.data()?.saleDiscountPercent);
        if (!isNaN(gDiscount) && gDiscount > 0 && gDiscount < 100) {
          globalSaleDiscount = gDiscount;
        }
      }
      
      prodSnap.forEach(doc => {
        const data = doc.data();
        if (isShownPrintProduct(data)) {
          allProducts.push({ id: doc.id, isApparel: false, ...data });
        }
      });

      // Development: starting prices worked out on this computer (live Firestore is never written).
      if (startingPriceStoreMode() === "local") {
        const local = await listStartingPrices().catch(() => new Map());
        allProducts = withLocalStartingPrices(allProducts, Object.fromEntries(local));
      }

      apparelSnap.forEach(doc => {
        const data = doc.data();
        if (data.isVisible !== false) {
          allProducts.push({ 
            id: doc.id, 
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

  const badgesList = ["Best Seller", "Trending", "Popular", "Top Rated", "Featured", "Hot Pick", "Commercial Choice", "Customer Favorite"];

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
      
      const priceFields = cardPriceFields(selected, globalSaleDiscount);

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
        const priceFields = cardPriceFields(p, globalSaleDiscount);

        featured.push({
          id: p.id,
          name: p.name || p.title || "Custom Product",
          category: p.categoryName || p.category || "Commercial Print",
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
const HOME_APPAREL_TILES = [
  { name: "T-Shirts", path: { top: "tops", sub: "t-shirts" }, desc: "Cotton, blend and performance tees" },
  { name: "Hoodies & Sweatshirts", path: { top: "tops", sub: "sweatshirts-fleece" }, desc: "Pullover hoodies, crewnecks and zips" },
  { name: "Polos", path: { top: "tops", sub: "polos-knits" }, desc: "Embroidered polos for teams and staff" },
  { name: "Hats & Headwear", path: { top: "headwear" }, desc: "Trucker caps, snapbacks and beanies" },
  { name: "Jackets & Outerwear", path: { top: "outerwear" }, desc: "Work jackets, soft shells and coats" },
  { name: "Hi-Vis & Safety", path: { top: "personal-protection", sub: "hi-vis" }, desc: "High-visibility workwear for crews" },
];

/** Apparel for the home page: { tiles, products } (shop cards, prices as on /apparel). */
async function getApparelHome() {
  const items = [];
  try {
    const [list, settings] = await Promise.all([listSsProducts(), getSsSettings()]);
    for (const p of list) if (p.isVisible !== false) items.push(toPublicSsProduct(p, settings));
  } catch (e) {
    console.warn("[home] S&S apparel unavailable:", e.message);
  }
  if (adminDb) {
    try {
      const snap = await adminDb.collection("apparel_products").get();
      snap.forEach((d) => { if (d.data().isVisible !== false) items.push(JSON.parse(JSON.stringify({ id: d.id, ...d.data() }, (k, x) => (x && typeof x === "object" && typeof x.toDate === "function" ? x.toDate().toISOString() : x)))); });
    } catch (e) {
      console.warn("[home] apparel products unavailable:", e.message);
    }
  }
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
    return { name: t.name, desc: t.desc, href: `/apparel?category=${encodeURIComponent(taxonomyKey(t.path))}`, count: inTile.length, image };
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

export default async function Home() {
  const categories = await getCategories();
  
  // Filter categories to show on home and sort by home page display order
  const homeCategories = categories
    .filter(cat => cat.showOnHome !== false)
    .sort((a, b) => {
      const orderA = a.homeOrder !== undefined ? parseInt(a.homeOrder) : (a.displayOrder || 0);
      const orderB = b.homeOrder !== undefined ? parseInt(b.homeOrder) : (b.displayOrder || 0);
      return orderA - orderB;
    });

  const [featuredProducts, apparel] = await Promise.all([getFeaturedProducts(homeCategories), getApparelHome()]);

  return <HomeClient categories={homeCategories} featuredProducts={featuredProducts} apparel={apparel} />;
}
