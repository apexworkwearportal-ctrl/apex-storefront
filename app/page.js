import HomeClient from "@/components/HomeClient";
import { adminDb } from "@/lib/firebase-admin";
import { getApparelCardPricing } from "@/lib/apparel-pricing";
import { getProductImage } from "@/lib/product-image";
import { cardStartingPrice, withLocalStartingPrices } from "@/lib/starting-price-display";
import { listStartingPrices, startingPriceStoreMode } from "@/lib/starting-prices";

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

export const revalidate = 3600; // Revalidate static homepage cache hourly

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
      list.push({ id: doc.id, ...doc.data() });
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
        return Promise.all(items.map(async (item) => {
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
        }));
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
        if (data.isVisible !== false) {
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

  return featured;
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

  const featuredProducts = await getFeaturedProducts(homeCategories);

  return <HomeClient categories={homeCategories} featuredProducts={featuredProducts} />;
}
