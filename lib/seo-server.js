// Server-only product loading for page metadata (link previews), structured data (JSON-LD),
// the Google Merchant Center feed and the apparel sitemap. Read-only.
import { cache } from "react";
import { adminDb } from "@/lib/firebase-admin";
import { getSsProduct, getSsSettings, listSsProducts } from "@/lib/ss-store";
import { ssPriceFromCost, toPublicSsProduct } from "@/lib/ss-catalog";
import { apparelPageSeo, merchantAttributes, SITE_NAME, SITE_URL } from "@/lib/apparel-seo";
import { taxonomyLabel, apparelCategoryPaths } from "@/lib/apparel-taxonomy";
import { getProductImage } from "@/lib/product-image";
import { getListing, getMerchantSettings } from "@/lib/merchant-store";
import { buildPrintItem, buildSsItems } from "@/lib/merchant-feed";
import { EMPTY_LISTING } from "@/lib/merchant-fields";
import { getPricingContext } from "@/lib/sinalite-catalog";
import { getStartingPrice, priceFromAuto } from "@/lib/starting-prices";

const isSsId = (id) => /^ss-\d+$/.test(String(id || ""));
const plain = (v) => JSON.parse(JSON.stringify(v ?? null, (k, x) => (x && typeof x === "object" && typeof x.toDate === "function" ? x.toDate().toISOString() : x)));
const strip = (s) => String(s || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const clip = (s, n) => (s.length > n ? `${s.slice(0, n - 1).replace(/\s+\S*$/, "")}…` : s);

/** Apparel product for SEO: { product (customer-safe), priceRange: {low, high} } or null. */
export const loadApparelForSeo = cache(async (id) => {
  try {
    if (isSsId(id)) {
      const [stored, settings, merchantSettings, listing] = await Promise.all([getSsProduct(id), getSsSettings(), getMerchantSettings(), getListing("ss", id)]);
      if (!stored || stored.isVisible === false) return null;
      // The exact items the Merchant feed sends, so the page's structured data always agrees.
      const variants = buildSsItems(stored, settings, { ...listing, excludedColors: [] }, merchantSettings);
      const costs = (stored.colors || []).flatMap((c) => Object.values(c.sizes || {}).map((s) => s.cost)).filter((n) => n > 0);
      return {
        product: toPublicSsProduct(stored, settings),
        priceRange: costs.length ? { low: ssPriceFromCost(Math.min(...costs)), high: ssPriceFromCost(Math.max(...costs)) } : null,
        inStock: (stored.colors || []).some((c) => Object.values(c.sizes || {}).some((s) => s.qty === null || s.qty > 0)),
        variants,
      };
    }
    if (!adminDb || !id || String(id).includes("/")) return null;
    const snap = await adminDb.collection("apparel_products").doc(String(id)).get();
    if (!snap.exists) return null;
    const data = plain({ id: snap.id, ...snap.data() });
    if (data.isVisible === false) return null;
    const price = parseFloat(data.basePrice ?? data.pricing?.basePrice ?? data.pricing?.startingPrice ?? 0) || null;
    return { product: data, priceRange: price ? { low: price, high: price } : null, inStock: true };
  } catch (e) {
    console.warn("[seo] apparel load failed:", e.message);
    return null;
  }
});

export const loadPrintProductForSeo = cache(async (id) => {
  try {
    if (!adminDb || !id || String(id).includes("/")) return null;
    const snap = await adminDb.collection("products").doc(String(id)).get();
    if (!snap.exists) return null;
    const data = plain({ id: snap.id, ...snap.data() });
    if (data.isVisible === false || data.isActive === false) return null;
    data.merchantListing = await getListing("print", data.id).catch(() => null);
    // The exact item the Merchant feed sends (price = the combination the page opens on).
    try {
      const [settings, startingAuto, ctx] = await Promise.all([
        getMerchantSettings(), getStartingPrice(data.id, snap.data()), getPricingContext(data.id),
      ]);
      const priced = startingAuto ? priceFromAuto(startingAuto, ctx) : null;
      data.googleItem = buildPrintItem(data, { ...EMPTY_LISTING, ...(data.merchantListing || {}) }, settings, { startingAuto, priced });
    } catch (e) {
      console.warn("[seo] print Google item failed:", e.message);
    }
    return data;
  } catch (e) {
    console.warn("[seo] product load failed:", e.message);
    return null;
  }
});

/** Next.js metadata (title, description, canonical, Open Graph / iMessage / WhatsApp previews). */
export function productMetadata({ title, description, path, image, imageAlt }) {
  const url = `${SITE_URL}${path}`;
  const images = image ? [{ url: image, alt: imageAlt || title }] : undefined;
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: { title, description, url, siteName: SITE_NAME, locale: "en_CA", type: "website", images },
    twitter: { card: image ? "summary_large_image" : "summary", title, description, images: image ? [image] : undefined },
  };
}

export function apparelMetadata(loaded, id) {
  if (!loaded) return { title: `Custom Apparel | ${SITE_NAME}`, robots: { index: false } };
  const p = loaded.product;
  const { title, description } = apparelPageSeo(p);
  const image = p.heroImage || getProductImage(p);
  return productMetadata({ title, description, path: `/apparel/${id}`, image, imageAlt: p.name });
}

/** schema.org Product + BreadcrumbList for an apparel page. */
export function apparelJsonLd(loaded, id) {
  if (!loaded) return null;
  const p = loaded.product;
  const url = `${SITE_URL}/apparel/${id}`;
  const attrs = merchantAttributes(p);
  const images = [...new Set([p.heroImage, ...(p.images || []), p.garmentViews?.front?.image].filter(Boolean))].slice(0, 6);
  const range = loaded.priceRange;
  const availability = loaded.inStock ? "https://schema.org/InStock" : "https://schema.org/OutOfStock";
  const product = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: p.name,
    description: clip(strip(p.longDescription || p.description || p.shortDescription || p.name), 4800),
    image: images,
    sku: p.sku || p.id,
    ...(p.styleName ? { mpn: p.styleName } : {}),
    ...(p.brandName || p.brand ? { brand: { "@type": "Brand", name: p.brandName || p.brand } } : {}),
    category: attrs.googleProductCategory,
    ...(p.fabricContent ? { material: p.fabricContent } : {}),
    ...(Array.isArray(p.colors) && p.colors.length ? { color: p.colors.slice(0, 20).map((c) => c.name).join(", ") } : {}),
    audience: { "@type": "PeopleAudience", suggestedGender: attrs.gender, suggestedAge: { "@type": "QuantitativeValue", description: attrs.ageGroup } },
    offers: range
      ? {
          "@type": "AggregateOffer",
          priceCurrency: "CAD",
          lowPrice: range.low.toFixed(2),
          highPrice: range.high.toFixed(2),
          offerCount: Math.max(1, (p.colors || []).length),
          availability,
          url,
          seller: { "@type": "Organization", name: SITE_NAME },
        }
      : undefined,
  };
  // S&S: a ProductGroup with one variant per colour, matching the Merchant feed item for item
  // (same ID, link, price and availability).
  const group = loaded.variants?.length
    ? {
        "@context": "https://schema.org",
        "@type": "ProductGroup",
        name: p.name,
        description: product.description,
        url,
        productGroupID: p.id,
        variesBy: ["https://schema.org/color"],
        ...(product.brand ? { brand: product.brand } : {}),
        ...(p.styleName ? { mpn: p.styleName } : {}),
        category: attrs.googleProductCategory,
        audience: product.audience,
        hasVariant: loaded.variants.map((v) => ({
          "@type": "Product",
          sku: v.id,
          name: v.title,
          color: v.color,
          image: [v.image_link, ...(v.additional_image_link || [])].filter(Boolean).slice(0, 4),
          ...(v.material ? { material: v.material } : {}),
          offers: {
            "@type": "Offer",
            url: v.link,
            priceCurrency: "CAD",
            price: parseFloat(v.price).toFixed(2),
            availability: v.availability === "in_stock" ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
            itemCondition: "https://schema.org/NewCondition",
            seller: { "@type": "Organization", name: SITE_NAME },
          },
        })),
      }
    : null;
  const label = taxonomyLabel(apparelCategoryPaths(p)[0]);
  const crumbs = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
      { "@type": "ListItem", position: 2, name: "Custom Apparel", item: `${SITE_URL}/apparel` },
      ...(label ? [{ "@type": "ListItem", position: 3, name: label.split(" › ")[0], item: `${SITE_URL}/apparel?category=${encodeURIComponent(apparelCategoryPaths(p)[0].top)}` }] : []),
      { "@type": "ListItem", position: label ? 4 : 3, name: p.name, item: url },
    ],
  };
  return [group || product, crumbs];
}

export function printMetadata(p, id) {
  if (!p) return { title: `Custom Printing | ${SITE_NAME}`, robots: { index: false } };
  const name = p.name || p.sinalite?.name || "Print Product";
  const title = p.seoTitle || `${name} | Custom Printing in Canada | ${SITE_NAME}`;
  const description = clip(strip(p.metaDescription || p.shortDescription || p.description || p.longDescription)
    || `Order custom ${name.toLowerCase()} online with instant pricing from ${SITE_NAME}.`, 160);
  return productMetadata({ title: clip(title, 70), description, path: `/products/${id}`, image: getProductImage(p), imageAlt: name });
}

export function printJsonLd(p, id) {
  if (!p) return null;
  // The price is the feed item's: the cheapest combination, which the page opens on, so Google sees
  // the same price on the page as in the listing. No price → no offer (never a guess).
  const listing = p.merchantListing || {};
  const item = p.googleItem || null;
  const price = parseFloat(item?.price || 0);
  const sale = parseFloat(item?.sale_price || 0);
  const image = getProductImage(p);
  return [{
    "@context": "https://schema.org",
    "@type": "Product",
    name: p.name || p.sinalite?.name,
    description: clip(strip(p.longDescription || p.description || p.shortDescription || p.name), 4800),
    ...(image ? { image: [image] } : {}),
    sku: item?.id || listing.offerId || p.sku || p.id,
    brand: { "@type": "Brand", name: listing.brand || SITE_NAME },
    ...(price > 0 ? {
      offers: {
        "@type": "Offer",
        priceCurrency: "CAD",
        price: (sale > 0 && sale < price ? sale : price).toFixed(2),
        ...(sale > 0 && sale < price ? {
          priceSpecification: [
            { "@type": "UnitPriceSpecification", price: sale.toFixed(2), priceCurrency: "CAD" },
            { "@type": "UnitPriceSpecification", priceType: "https://schema.org/StrikethroughPrice", price: price.toFixed(2), priceCurrency: "CAD" },
          ],
        } : {}),
        availability: "https://schema.org/InStock",
        itemCondition: "https://schema.org/NewCondition",
        url: `${SITE_URL}/products/${id}`,
        seller: { "@type": "Organization", name: SITE_NAME },
      },
    } : {}),
  }];
}

/** JSON for a <script type="application/ld+json"> (safe inside HTML). */
export function jsonLdString(data) {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

/** Every visible apparel product id + update time (sitemap). */
export async function listApparelForSitemap() {
  const out = [];
  try {
    for (const p of await listSsProducts()) if (p.isVisible !== false) out.push({ path: `/apparel/${p.id}`, updatedAt: p.updatedAt || p.lastSyncedAt });
  } catch { /* ignore */ }
  try {
    if (adminDb) {
      const snap = await adminDb.collection("apparel_products").get();
      snap.forEach((d) => { if (d.data().isVisible !== false) out.push({ path: `/apparel/${d.id}`, updatedAt: plain(d.data().updatedAt) }); });
    }
  } catch { /* ignore */ }
  return out;
}
