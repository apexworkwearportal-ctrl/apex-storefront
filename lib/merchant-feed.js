// Google Merchant Center items for every product source (server only). Used by the product
// feed (/api/feeds/google-merchant), the product pages' structured data (so the page and the
// feed always agree on price) and the admin preview.
//
//   S&S:      one item per colour (item_group_id = the style). Price = one piece of the colour's
//             lowest-priced size with the standard logo (Merchant settings), priced by the same
//             quote the customer gets. The product page shows that price for ?color=.
//   Print:    one item per product. Price = the automatic "starting from" price (cheapest option
//             combination, lib/starting-prices.js) with today's markup, and sale_price = today's
//             sale, the same numbers the product page opens on. The item ID is the SKU (or the ID
//             saved in its Google Merchant tab), matching the listings already in Merchant Center.
//   Apparel:  one item per product (Apparel Catalog), price from the tab or the product.
import { adminDb } from "@/lib/firebase-admin";
import { sortSizes } from "@/lib/size-order";
import { getSsSettings, listSsProducts } from "@/lib/ss-store";
import { decorationMinimum, quoteSsItem, ssMethodsFor, STANDARD_DECORATION_LOGO, toPublicSsProduct } from "@/lib/ss-catalog";
import { merchantAttributes, SITE_NAME, SITE_URL } from "@/lib/apparel-seo";
import { getProductImage } from "@/lib/product-image";
import { getMerchantSettings, listListings, listingKey } from "@/lib/merchant-store";
import { EMPTY_LISTING, ssColorOfferId } from "@/lib/merchant-fields";
import { resolveMockup } from "@/lib/merchant-mockup";
import { mockupImageUrl } from "@/lib/merchant-mockup-url";
import { printMerchantAuto } from "@/lib/print-merchant";
import { bulkPricingContexts, listStartingPrices, priceFromAuto } from "@/lib/starting-prices";
import { apparelShippingKg } from "@/lib/merchant-weights";
import { apparelKind, apparelProductType, apparelTitle } from "@/lib/apparel-merchant-titles";
import { DEFAULT_MERCHANT_SETTINGS } from "@/lib/merchant-fields";
import { isShownPrintProduct } from "./print-visibility.js";

const clean = (s) => String(s || "").replace(/[™®©]/g, "").replace(/&trade;|&reg;|&copy;/gi, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const clip = (s, n) => {
  const t = clean(s);
  if (t.length <= n) return t;
  const cut = t.slice(0, n - 1);
  const at = cut.lastIndexOf(" ");
  return `${at > n * 0.6 ? cut.slice(0, at) : cut}…`;
};
const plainText = (s, n) => String(s || "")
  .replace(/<li[^>]*>/gi, "\n• ").replace(/<\/(p|div|ul|ol|h\d)>|<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, " ")
  .replace(/[ \t]+/g, " ").replace(/\n\s*\n+/g, "\n").trim().slice(0, n);
const money = (n) => `${Number(n).toFixed(2)} CAD`;
const nonEmpty = (v) => v !== undefined && v !== null && v !== "" && !(Array.isArray(v) && !v.length);

function saleWindow(listing) {
  if (!listing.saleStart && !listing.saleEnd) return "";
  const start = listing.saleStart || new Date().toISOString().slice(0, 10);
  const end = listing.saleEnd || "2099-12-31";
  return `${start}T00:00-05:00/${end}T23:59-05:00`;
}

/** Fields every source shares: listing values win over the automatic ones. */
function commonAttributes(listing, auto, settings) {
  const pick = (k) => (nonEmpty(listing[k]) ? listing[k] : auto[k]);
  const gtin = listing.gtin || auto.gtin || "";
  const identifierExists = listing.identifierExists === "yes" ? "yes"
    : listing.identifierExists === "no" ? "no"
    : gtin ? "yes" : "no"; // custom-decorated goods: no GTIN unless one is given
  return {
    brand: pick("brand"),
    gtin: identifierExists === "no" ? "" : gtin,
    mpn: pick("mpn"),
    identifier_exists: identifierExists,
    condition: listing.condition || "new",
    google_product_category: pick("googleProductCategory"),
    product_type: pick("productType"),
    age_group: pick("ageGroup"),
    gender: pick("gender"),
    color: pick("color"),
    size: pick("size"),
    material: clip(pick("material"), 200),
    pattern: pick("pattern"),
    product_highlight: nonEmpty(listing.highlights) ? listing.highlights : (auto.highlights || []),
    product_detail: nonEmpty(listing.details) ? listing.details : (auto.details || []),
    lifestyle_image_link: listing.lifestyleImage || auto.lifestyleImage || "",
    // The tab's weight, else an estimate by product type (lib/merchant-weights.js).
    shipping_weight: (listing.shippingWeightKg || auto.shippingWeightKg) ? `${listing.shippingWeightKg || auto.shippingWeightKg} kg` : "",
    adult: "no",
    shipping_label: settings?.shippingLabel || DEFAULT_MERCHANT_SETTINGS.shippingLabel,
    return_policy_label: settings?.returnPolicyLabel || DEFAULT_MERCHANT_SETTINGS.returnPolicyLabel,
    min_handling_time: listing.minHandlingDays !== "" ? listing.minHandlingDays : settings.minHandlingDays,
    max_handling_time: listing.maxHandlingDays !== "" ? listing.maxHandlingDays : settings.maxHandlingDays,
    multipack: listing.multipack || "",
    excluded_destination: listing.excludedDestinations || [],
    custom_label: [0, 1, 2, 3, 4].map((i) => listing.customLabels?.[i] || auto.customLabels?.[i] || ""),
  };
}

// ---------------------------------------------------------------------------
// S&S
// ---------------------------------------------------------------------------

/**
 * Google price per colour: { [colorName]: { price, size } }.
 * DTF products: one piece with the standard logo (what the product page opens on).
 * Screen print / embroidery only: the per-piece price at the method's minimum with a 3.5" × 2" logo,
 * the same "from" price the product page shows (the one-time setup fee is shown on the page).
 */
export function ssGooglePrices(stored, ssSettings, merchantSettings) {
  const method = ssMethodsFor(stored, ssSettings)[0] || "dtf";
  const logo = method === "dtf" ? (merchantSettings?.standardLogo || { widthIn: 4, heightIn: 4 }) : STANDARD_DECORATION_LOGO;
  const qty = method === "dtf" ? 1 : decorationMinimum(method, ssSettings);
  const out = {};
  for (const color of stored?.colors || []) {
    const sizes = Object.entries(color.sizes || {}).filter(([, s]) => s.cost > 0);
    if (!sizes.length) continue;
    // Lowest-cost size, in size order (S before XL when they cost the same).
    const order = (stored.sizes || []).map((s) => s.name);
    sizes.sort((a, b) => a[1].cost - b[1].cost || order.indexOf(a[0]) - order.indexOf(b[0]));
    const [size] = sizes[0];
    try {
      const q = quoteSsItem(
        { ...stored, minimumOrderQuantity: 1 },
        { colorName: color.name, sizeQuantities: { [size]: qty }, logos: [{ ...logo, side: "front" }], method },
        ssSettings,
      );
      out[color.name] = { price: method === "dtf" ? q.grandTotal : q.averageUnitPrice, size, method, minQty: qty };
    } catch { /* colour without a priceable size */ }
  }
  return out;
}

const METHOD_WORDS = { dtf: "DTF printing", screen: "screen printing", embroidery: "embroidery" };
const listWords = (arr) => (arr.length > 1 ? `${arr.slice(0, -1).join(", ")} or ${arr.at(-1)}` : arr[0] || "");
const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);

/** "S-4XL": first and last size this colour is made in, in the product's size order. */
export function sizeRange(stored, color) {
  const order = sortSizes(stored?.sizes || []).map((s) => s.name);
  const made = Object.keys(color?.sizes || {}).sort((a, b) => order.indexOf(a) - order.indexOf(b));
  if (!made.length) return "";
  return made.length === 1 ? made[0] : `${made[0]}-${made.at(-1)}`;
}

/** One Merchant product highlight per decoration method the product offers (each under 150 characters). */
export function methodHighlights(pub) {
  const methods = pub.decorationMethods?.length ? pub.decorationMethods : ["dtf"];
  const rules = pub.decorationRules || {};
  const min = (m, d) => Math.max(1, parseInt(rules[m]?.minQty || d));
  const out = [];
  if (methods.includes("dtf")) {
    out.push(min("dtf", 1) > 1
      ? `Full-colour DTF printing of any logo or design, no setup fee, from ${min("dtf", 1)} pieces`
      : "Full-colour DTF printing of any logo or design, no setup fee, order from 1 piece");
  }
  if (methods.includes("screen")) {
    out.push(`Custom screen printing in 1 to ${rules.screen?.maxColors || 4} ink colours, from ${min("screen", 25)} pieces, best value for bulk team orders`);
  }
  if (methods.includes("embroidery")) {
    out.push(`Custom logo embroidery, professionally digitized and stitched, from ${min("embroidery", 10)} pieces`);
  }
  return out;
}

function ssAuto(stored, pub) {
  const attrs = pub.merchant || merchantAttributes(pub);
  const features = String(stored.ssFeatures || "").split("\n").map((l) => l.replace(/^•\s*/, "").trim())
    .filter((l) => l && l.length <= 150 && !/ are \d|is \d+\/\d+|\bcolou?rs?\b|heather|safety green|compliant/i.test(l));
  // S&S lists blends per colour ("Ash Grey is 99/1…"): then the style-level fabric isn't true for
  // every colour, so it's left out rather than risk a wrong material on Google.
  const blendsVary = /\bare \d+\/\d+|\bis \d+\/\d+/i.test(String(stored.ssFeatures || ""));
  const material = blendsVary ? "" : (pub.fabricContent || "");
  const sizes = (pub.sizes || []).map((s) => s.name);
  return {
    brand: pub.brandName || "",
    mpn: pub.styleName || "",
    googleProductCategory: attrs.googleProductCategory,
    // "Apparel & Accessories > Clothing > Shirts & Tops > Custom T-Shirts"
    productType: apparelProductType(attrs.googleProductCategory, apparelKind(attrs.productType, pub.cardTitle || pub.name)),
    ageGroup: attrs.ageGroup,
    gender: attrs.gender,
    material,
    // Decoration first (what people search for), then the shop, then the garment's own features.
    highlights: [
      ...methodHighlights(pub),
      "Free live mockup of your logo on the garment before you order",
      `Decorated in Mississauga, Ontario and shipped across Canada, or pick up in store`,
      "Volume discounts on larger orders",
      ...features,
    ].slice(0, 10),
    details: [
      material && { section: "Garment", name: "Fabric", value: clean(material) },
      pub.fit && { section: "Garment", name: "Fit", value: clean(pub.fit) },
      sizes.length && { section: "Garment", name: "Sizes", value: sizes.length > 1 ? `${sizes[0]} to ${sizes[sizes.length - 1]}` : sizes[0] },
      { section: "Garment", name: "Colours", value: String((pub.colors || []).length) },
      stored.countryOfOrigin && { section: "Garment", name: "Country of origin", value: clean(stored.countryOfOrigin) },
      { section: "Decoration", name: "Methods", value: cap(listWords((pub.decorationMethods || ["dtf"]).map((m) => METHOD_WORDS[m]))) },
      ...((pub.decorationMethods || []).includes("screen") ? [{ section: "Decoration", name: "Screen printing", value: `1 to 4 ink colours, minimum ${pub.decorationRules?.screen?.minQty || 25} pieces, setup per screen` }] : []),
      ...((pub.decorationMethods || []).includes("embroidery") ? [{ section: "Decoration", name: "Embroidery", value: `Priced by logo size (stitches), minimum ${pub.decorationRules?.embroidery?.minQty || 10} pieces, setup per design` }] : []),
      { section: "Decoration", name: "Price shown", value: (pub.decorationMethods || ["dtf"])[0] === "dtf"
        ? "One piece with your logo DTF printed on the front (up to 10 x 10 in); bulk orders cost less per piece"
        : `Per piece at the ${pub.minimumOrderQuantity}-piece minimum with a 3.5 x 2 in logo, plus a one-time setup fee` },
    ].filter(Boolean),
    customLabels: ["Apparel", pub.category || "", pub.brandName || "", "", ""],
    // S&S's own unit weight (saved on import and refresh), else an estimate by garment type.
    shippingWeightKg: Number(stored.shippingWeightKg) > 0 ? Number(stored.shippingWeightKg) : apparelShippingKg(`${pub.category || ""} ${attrs.productType || ""} ${pub.cardTitle || pub.name || ""}`),
  };
}

/** One Merchant item per colour of an S&S product. */
export function buildSsItems(stored, ssSettings, listing = EMPTY_LISTING, merchantSettings) {
  const pub = toPublicSsProduct(stored, ssSettings);
  const prices = ssGooglePrices(stored, ssSettings, merchantSettings);
  const auto = ssAuto(stored, pub);
  const common = commonAttributes(listing, auto, merchantSettings);
  const fullName = clean([pub.brandName, pub.styleName, pub.cardTitle || pub.name].filter(Boolean).join(" "));
  const methods = pub.decorationMethods || ["dtf"];
  const printed = methods.some((m) => m !== "embroidery");
  const kind = apparelKind((pub.merchant || merchantAttributes(pub)).productType, pub.cardTitle || pub.name);
  const description = listing.description || plainText(pub.longDescription || pub.description, 5000);
  const excluded = new Set(listing.excludedColors || []);
  // "Your Design Here" printed on the front photo by Cloudinary (Admin → Google Merchant → Design images).
  const design = merchantSettings?.mockup?.enabled ? resolveMockup(pub, listing.mockup, merchantSettings.mockup) : null;
  const calibration = pub.garmentViews?.front?.calibration;
  const items = [];
  for (const color of stored.colors || []) {
    if (excluded.has(color.name)) continue;
    const price = prices[color.name];
    if (!price) continue;
    const pubColor = (pub.colors || []).find((c) => c.name === color.name) || {};
    const front = pubColor.views?.front?.image || "";
    const model = pubColor.modelImage || "";
    // The "Your Logo Here" mockup is a photo of one colour: used only for that colour's item.
    const mockup = stored.logoMockup?.url && stored.logoMockup.color === color.name ? stored.logoMockup.url : "";
    // Always on the flat front photo (that is what the placement is measured on); the model photo
    // of the colour, when there is one, still goes out as the lifestyle image below.
    const placed = !mockup && design && front ? design.forColor({ name: color.name, hex: color.hex, image: front }) : null;
    const designed = placed && placed.kind !== "off"
      ? mockupImageUrl({ image: front, calibration, kind: placed.kind, adjust: placed.adjust, tone: placed.tone })
      : "";
    const image = mockup || designed || model || front || pub.heroImage;
    const title = listing.title
      ? clip(`${listing.title} - ${color.name}`, 150)
      : apparelTitle({ embroideredOnly: !printed, kind, fullName, color: color.name });
    items.push({
      source: "ss",
      productId: pub.id,
      productName: pub.name,
      id: ssColorOfferId(pub.id, color.name),
      item_group_id: pub.id,
      title,
      description,
      link: `${SITE_URL}/apparel/${pub.id}?color=${encodeURIComponent(color.name)}`,
      image_link: image,
      additional_image_link: [front, pubColor.views?.back?.image, stored.heroImage].filter((u) => u && u !== image).slice(0, 10),
      availability: pubColor.inStock === false ? "out_of_stock" : "in_stock",
      price: money(price.price),
      ...common,
      color: color.name,
      size: listing.size || sizeRange(stored, color),
      lifestyle_image_link: listing.lifestyleImage || (model && model !== image ? model : ""),
    });
  }
  return items;
}

// ---------------------------------------------------------------------------
// Print products and Apparel Catalog
// ---------------------------------------------------------------------------

/**
 * Merchant Center item ID for a print / Apparel Catalog product. Apex's existing Merchant Center
 * listings use the product's SKU as the item ID, so the SKU is the default: the website feed and
 * the dashboard then refer to the same listing instead of creating a new one.
 */
export function productOfferId(source, product, listing) {
  const clean = (v) => String(v || "").trim().slice(0, 50);
  return clean(listing?.offerId) || clean(product?.sku) || clean(product?.sinalite?.sku)
    || `${source === "print" ? "print" : "apparel"}-${product?.id}`.slice(0, 50);
}

/** Lower-cased lookup keys for matching a Google item ID to a product. */
export function productIdKeys(product, listing) {
  return [listing?.offerId, product?.sku, product?.sinalite?.sku]
    .map((v) => String(v || "").trim().toLowerCase())
    .filter(Boolean);
}

function singleItem({ source, product, listing, settings, link, defaultPrice, auto, priced }) {
  // priced (print): the live price the product page opens on, which Google must match exactly.
  const price = priced?.price || listing.price || defaultPrice || 0;
  const image = listing.imageLink || getProductImage(product);
  const sale = priced?.price
    ? (priced.salePrice > 0 && priced.salePrice < price ? priced.salePrice : "")
    : (listing.salePrice && listing.salePrice < price ? listing.salePrice : "");
  const common = commonAttributes(listing, auto, settings);
  return {
    source,
    productId: product.id,
    productName: product.name || product.sinalite?.name || product.id,
    id: productOfferId(source, product, listing),
    title: clip(listing.title || product.name || product.sinalite?.name || "", 150),
    description: listing.description || plainText(product.longDescription || product.description || product.shortDescription || product.name, 5000),
    link,
    image_link: image,
    additional_image_link: [...(listing.additionalImages || []), ...((product.images || []).filter((u) => typeof u === "string" && u !== image))].slice(0, 10),
    availability: "in_stock",
    price: price > 0 ? money(price) : "",
    sale_price: sale ? money(sale) : "",
    // A site / category / product sale runs until it's switched off: no end date to state.
    sale_price_effective_date: sale && !priced?.price ? saleWindow(listing) : "",
    ...common,
  };
}

/**
 * One print product. startingAuto = its saved cheapest combination; priced = that combination's
 * price and sale with today's settings (priceFromAuto). Without them the tab's price is used.
 */
export function buildPrintItem(product, listing = EMPTY_LISTING, settings, { startingAuto = null, priced = null } = {}) {
  return singleItem({
    source: "print",
    product,
    listing,
    settings,
    link: `${SITE_URL}/products/${product.id}`,
    defaultPrice: 0,
    priced,
    auto: { brand: SITE_NAME, ...printMerchantAuto(product, startingAuto) },
  });
}

export function buildApparelItem(product, listing = EMPTY_LISTING, settings) {
  const attrs = merchantAttributes(product);
  const price = parseFloat(product.basePrice ?? product.pricing?.basePrice ?? product.pricing?.startingPrice ?? 0) || 0;
  return singleItem({
    source: "apparel",
    product,
    listing,
    settings,
    link: `${SITE_URL}/apparel/${product.id}`,
    defaultPrice: price,
    auto: {
      brand: product.brandName || product.brand || SITE_NAME,
      googleProductCategory: attrs.googleProductCategory,
      productType: attrs.productType,
      ageGroup: attrs.ageGroup,
      gender: attrs.gender,
      color: Array.isArray(product.colors) ? product.colors.slice(0, 3).map((c) => c.name).filter(Boolean).join("/") : "",
      customLabels: ["Apparel catalog", "", "", "", ""],
      highlights: [
        "Custom decorated with your logo",
        "Live design preview before you order",
        "Volume discounts on larger orders",
        "Decorated in Mississauga, Ontario",
        "Shipped anywhere in Canada",
      ],
      details: [
        { section: "Garment", name: "Brand", value: clean(product.brandName || product.brand || SITE_NAME) },
        { section: "Garment", name: "Colours", value: String(Array.isArray(product.colors) ? product.colors.length || 1 : 1) },
        { section: "Decoration", name: "Methods", value: "DTF printing, screen printing or embroidery" },
      ],
      shippingWeightKg: apparelShippingKg(`${attrs.productType || ""} ${product.category || ""} ${product.name || ""}`),
    },
  });
}

/** Problems Google would reject an item for (shown in the admin preview). */
export function itemProblems(item) {
  const p = [];
  if (!item.title) p.push("No title");
  if (!item.description) p.push("No description");
  if (!item.image_link) p.push("No image");
  if (!item.price) p.push("No Google price");
  if (!item.brand) p.push("No brand");
  return p;
}

// ---------------------------------------------------------------------------
// Whole feed
// ---------------------------------------------------------------------------

/**
 * Everything the feed sends, plus what it leaves out and why.
 * Returns { items, skipped: [{source, productId, name, reason}] }.
 */
export async function collectMerchantFeed() {
  const [settings, listings] = await Promise.all([getMerchantSettings(), listListings()]);
  const listingFor = (source, id) => listings.get(listingKey(source, id)) || EMPTY_LISTING;
  const items = [];
  const skipped = [];

  try {
    const [stored, ssSettings] = await Promise.all([listSsProducts(), getSsSettings()]);
    for (const p of stored) {
      const listing = listingFor("ss", p.id);
      if (p.isVisible === false) { skipped.push({ source: "ss", productId: p.id, name: p.name, reason: "Hidden in the shop" }); continue; }
      if (listing.inFeed === false) { skipped.push({ source: "ss", productId: p.id, name: p.name, reason: "Turned off in its Google Merchant tab" }); continue; }
      items.push(...buildSsItems(p, ssSettings, listing, settings));
    }
  } catch (e) {
    console.error("[merchant] S&S products failed:", e.message);
  }

  if (adminDb) {
    try {
      const snap = await adminDb.collection("products").get();
      const docs = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      const [ctxFor, starting] = await Promise.all([bulkPricingContexts(), listStartingPrices(docs)]);
      for (const product of docs) {
        const listing = listingFor("print", product.id);
        const name = product.name || product.sinalite?.name || product.id;
        if (!isShownPrintProduct(product)) continue;
        const startingAuto = starting.get(product.id) || null;
        const priced = startingAuto ? priceFromAuto(startingAuto, ctxFor(product)) : null;
        // With an automatic price a product is in the feed unless its tab turns it off.
        const inFeed = listing.inFeed ?? (priced?.price ? true : settings.printDefaultInFeed);
        if (!inFeed) { skipped.push({ source: "print", productId: product.id, name, reason: "Turned off in its Google Merchant tab" }); continue; }
        if (!priced?.price && !listing.price) {
          skipped.push({ source: "print", productId: product.id, name, reason: product.isCustom ? "In-house product: needs a Google price in its tab" : "Starting price not worked out yet (runs daily, or Admin → Sync → Calculate Starting Prices)" });
          continue;
        }
        items.push(buildPrintItem(product, listing, settings, { startingAuto, priced }));
      }
    } catch (e) {
      console.error("[merchant] print products failed:", e.message);
    }
    try {
      const snap = await adminDb.collection("apparel_products").get();
      snap.forEach((d) => {
        const product = { id: d.id, ...d.data() };
        const listing = listingFor("apparel", d.id);
        if (product.isVisible === false) return;
        if (listing.inFeed === false) { skipped.push({ source: "apparel", productId: d.id, name: product.name, reason: "Turned off in its Google Merchant tab" }); return; }
        const item = buildApparelItem(product, listing, settings);
        if (!item.price) { skipped.push({ source: "apparel", productId: d.id, name: product.name, reason: "Needs a price" }); return; }
        items.push(item);
      });
    } catch (e) {
      console.error("[merchant] apparel products failed:", e.message);
    }
  }
  return { items, skipped };
}

// ---------------------------------------------------------------------------
// XML
// ---------------------------------------------------------------------------
const esc = (s) => String(s ?? "")
  .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;")
  .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "");
const tag = (name, value) => (nonEmpty(value) ? `<g:${name}>${esc(value)}</g:${name}>` : "");

const SINGLE = ["id", "item_group_id", "title", "description", "link", "image_link", "lifestyle_image_link", "availability",
  "price", "sale_price", "sale_price_effective_date", "brand", "gtin", "mpn", "identifier_exists", "condition",
  "google_product_category", "product_type", "color", "size", "gender", "age_group", "material", "pattern",
  "shipping_weight", "min_handling_time", "max_handling_time", "multipack", "adult", "shipping_label", "return_policy_label"];

export function itemXml(item) {
  const parts = SINGLE.map((k) => tag(k, item[k]));
  for (const u of item.additional_image_link || []) parts.push(tag("additional_image_link", u));
  for (const h of item.product_highlight || []) parts.push(tag("product_highlight", h));
  for (const d of item.product_detail || []) {
    parts.push(`<g:product_detail>${tag("section_name", d.section)}${tag("attribute_name", d.name)}${tag("attribute_value", d.value)}</g:product_detail>`);
  }
  for (const d of item.excluded_destination || []) parts.push(tag("excluded_destination", d));
  (item.custom_label || []).forEach((v, i) => parts.push(tag(`custom_label_${i}`, v)));
  return `<item>${parts.join("")}</item>`;
}

export function feedXml(items) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">
<channel>
<title>${esc(SITE_NAME)}</title>
<link>${SITE_URL}</link>
<description>Custom printing and custom apparel from ${esc(SITE_NAME)}</description>
${items.map(itemXml).join("\n")}
</channel>
</rss>`;
}
