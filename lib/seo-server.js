// Server-only product loading for page metadata (link previews), structured data (JSON-LD),
// the Google Merchant Center feed and the apparel sitemap. Read-only.
import { cache } from "react";
import { adminDb } from "@/lib/firebase-admin";
import { getSsProduct, getSsSettings, listSsProducts } from "@/lib/ss-store";
import { quoteSsItem, ssPriceFromCost, toPublicSsProduct } from "@/lib/ss-catalog";
import { ssStartQuoteBody } from "@/lib/apparel-start";
import { apparelPageSeo, merchantAttributes, SITE_NAME, SITE_URL } from "@/lib/apparel-seo";
import { apparelCategoryPaths } from "@/lib/apparel-taxonomy";
import { getProductImage } from "@/lib/product-image";
import { getListing, getMerchantSettings } from "@/lib/merchant-store";
import { buildPrintItem, buildSsItems, ssGooglePrices } from "@/lib/merchant-feed";
import { EMPTY_LISTING } from "@/lib/merchant-fields";
import { getStartingPrice, shownStartingPrice } from "@/lib/starting-prices";
import { apparelCrumbsForPath, printCrumbsForProduct } from "@/lib/landing-pages";
import { isShownPrintProduct, withCleanText } from "./print-visibility.js";

/**
 * Shipping and returns for every Offer (Google merchant listings).
 * Shipping: Canada; handling days from Admin → Google Merchant settings; 1–7 business days in transit.
 * No shippingRate: rates are live quotes (SinaLite / shipping classes), so none is stated rather than a guess.
 * Returns: the published policy (/refunds): defective or damaged items, reported within 3 days of
 * delivery, free return shipping, by mail or in store.
 */
export function offerPolicies(handling = {}) {
  const min = Number.isFinite(Number(handling.minHandlingDays)) ? Number(handling.minHandlingDays) : 3;
  const max = Math.max(min, Number.isFinite(Number(handling.maxHandlingDays)) ? Number(handling.maxHandlingDays) : 10);
  return {
    shippingDetails: {
      "@type": "OfferShippingDetails",
      shippingDestination: { "@type": "DefinedRegion", addressCountry: "CA" },
      deliveryTime: {
        "@type": "ShippingDeliveryTime",
        handlingTime: { "@type": "QuantitativeValue", minValue: min, maxValue: max, unitCode: "DAY" },
        transitTime: { "@type": "QuantitativeValue", minValue: 1, maxValue: 7, unitCode: "DAY" },
      },
    },
    hasMerchantReturnPolicy: {
      "@type": "MerchantReturnPolicy",
      applicableCountry: "CA",
      returnPolicyCategory: "https://schema.org/MerchantReturnFiniteReturnWindow",
      merchantReturnDays: 3,
      returnMethod: ["https://schema.org/ReturnByMail", "https://schema.org/ReturnInStore"],
      returnFees: "https://schema.org/FreeReturn",
      merchantReturnLink: `${SITE_URL}/refunds`,
    },
  };
}

const breadcrumbList = (crumbs, last) => ({
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  itemListElement: [{ name: "Home", href: "/" }, ...crumbs, last].map((c, i) => ({
    "@type": "ListItem", position: i + 1, name: c.name, item: c.url || `${SITE_URL}${c.href === "/" ? "" : c.href}`,
  })),
});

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
      const product = toPublicSsProduct(stored, settings);
      // "1 piece with a W×H logo" price per colour, as /api/apparel/ss/<id> sends it (the product page
      // gets the product from here, so it doesn't have to download it again).
      const single = ssGooglePrices(stored, settings, merchantSettings);
      const singlePieceOffer = {
        logo: merchantSettings.standardLogo,
        prices: Object.fromEntries(Object.entries(single).map(([c, v]) => [c, v.price])),
        method: Object.values(single)[0]?.method || "dtf",
        minQty: Object.values(single)[0]?.minQty || 1,
      };
      // The designer's starting order, priced here (the same quote /api/apparel/ss/quote gives:
      // final prices only), so its price area is drawn with its final numbers and doesn't move
      // when the live quote arrives. The designer uses it only while that body is still the order.
      let startQuote = null;
      try {
        const key = ssStartQuoteBody(product);
        const body = key ? JSON.parse(key) : null;
        // Only when the stored stock covers that order: otherwise the live quote answers "out of
        // stock" and the page shows that instead (no full price first that then disappears).
        const color = (stored.colors || []).find((c) => c?.name === body?.colorName);
        const covered = color && Object.entries(body?.sizeQuantities || {}).every(([size, raw]) => {
          const want = parseInt(raw, 10) || 0;
          const qty = color.sizes?.[size]?.qty;
          return want <= 0 || qty === null || qty === undefined || (Number.isFinite(qty) && qty >= want);
        });
        if (body && covered) startQuote = { key, data: quoteSsItem(stored, body, settings) };
      } catch {
        startQuote = null; // e.g. the first colour has nothing in stock to price: the page loads the quote itself
      }
      return {
        handling: merchantSettings,
        product,
        pageProduct: JSON.parse(JSON.stringify({ ...product, singlePieceOffer, startQuote })),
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
    const handling = await getMerchantSettings().catch(() => ({}));
    return { product: data, pageProduct: data, priceRange: price ? { low: price, high: price } : null, inStock: true, handling };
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
    const data = withCleanText(plain({ id: snap.id, ...snap.data() }));
    if (!isShownPrintProduct(data)) return null;
    data.merchantListing = await getListing("print", data.id).catch(() => null);
    // The exact item the Merchant feed sends (price = the combination the page opens on).
    try {
      const [settings, startingAuto] = await Promise.all([getMerchantSettings(), getStartingPrice(data.id, snap.data())]);
      // The same price the page opens on and the category cards show (shownStartingPrice).
      const priced = startingAuto ? await shownStartingPrice(data.id, startingAuto) : null;
      data.googleItem = buildPrintItem(data, { ...EMPTY_LISTING, ...(data.merchantListing || {}) }, settings, { startingAuto, priced });
      data.handling = { minHandlingDays: settings.minHandlingDays, maxHandlingDays: settings.maxHandlingDays };
      data.startingLabels = startingAuto?.labels || null;
    } catch (e) {
      console.warn("[seo] print Google item failed:", e.message);
    }
    data.crumbs = await printCrumbsForProduct(data);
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
          ...offerPolicies(loaded.handling),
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
          // Google's Merchant listings check wants a description on every variant, not only the group.
          description: clip(strip(v.description || product.description || v.title), 4800),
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
            ...offerPolicies(loaded.handling),
          },
        })),
      }
    : null;
  // Breadcrumbs follow the category landing pages (/apparel/<department>/…).
  const crumbs = breadcrumbList(apparelCrumbsForPath(apparelCategoryPaths(p)[0]), { name: p.name, url });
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
        ...offerPolicies(p.handling),
      },
    } : {}),
  }, breadcrumbList(p.crumbs || [{ name: "Print", href: "/products" }], { name: p.name || p.sinalite?.name || "Product", url: `${SITE_URL}/products/${id}` })];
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
