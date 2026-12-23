// Server only (read-only): the print shop's catalogue for /products (components/ProductsCatalog.js),
// so the grid and the category sidebar come with the page's HTML instead of being downloaded in the
// browser after a spinner.
//
// Same data the browser used to read itself (every category in display order, every shown print
// product, the visible Apparel Catalog products and the site-wide sale), from the lists the other
// shop pages use (at most a minute old, lib/live-lists.js). Print products are cut down to the
// fields the shop's cards, filters, sort and search read, so the page stays small.
import { inOrderBy, listCollection } from "@/lib/live-lists";
import { adminDb } from "@/lib/firebase-admin";
import { getProductImage } from "@/lib/product-image";
import { displayCategoryName, isShownPrintProduct } from "@/lib/print-visibility";
import { withLocalStartingPrices } from "@/lib/starting-price-display";
import { listStartingPrices, startingPriceStoreMode } from "@/lib/starting-prices";
import { isLocalMachine } from "@/lib/local-preview";

// Plain JSON (Firestore timestamps become ISO strings), as the browser can be sent.
const plain = (v) => JSON.parse(JSON.stringify(v, (k, x) => (x && typeof x === "object" && typeof x.toDate === "function" ? x.toDate().toISOString() : x)));

const KEEP = [
  "name", "title", "description", "shortDescription", "categoryId", "category", "categoryName", "categoryOverride",
  "subCategory", "categoryIds", "displayOrder", "saleDiscountPercent", "basePrice", "price", "sku", "brand", "brandName",
  "tags", "keywords", "searchKeywords", "colors", "isCustom",
];

// Category settings the shop page never reads (markup, fulfilment, edit times).
const CATEGORY_ADMIN_ONLY = ["updatedAt", "createdAt", "fulfillmentUpdatedAt", "fulfillmentOption", "quantityTiers", "useCustomMarkup", "markupType", "markupPercent", "setupCharge"];

/**
 * A print product cut down to what /products reads: the card (name, picture, description, price,
 * sale), the category filter (lib/category-match.js), sort and search (lib/catalog-search.js).
 * The long description is only searched, so it is left out when it repeats the description.
 */
function printCard(id, data) {
  const out = { id, isApparel: false };
  for (const k of KEEP) if (data[k] !== undefined) out[k] = data[k];
  const long = data.longDescription;
  if (long && long !== data.description && long !== data.shortDescription) out.longDescription = long;
  // The supplier record is never sent to the browser (its key and fields would be in the page
  // source): its name and SKU only fill in when the product has none, and its category becomes the
  // neutral printCategory (read by lib/category-match.js, lib/catalog-search.js, lib/print-visibility.js).
  const src = data.sinalite;
  if (src && typeof src === "object") {
    if (!out.name && src.name) out.name = src.name;
    if (!out.sku && src.sku) out.sku = src.sku;
    if (src.category) out.printCategory = src.category;
  }
  // The one picture the card shows (lib/product-image.js picks it the same way from images[0]).
  const image = getProductImage(data);
  if (image) out.images = [image];
  const pr = data.pricing;
  if (pr && typeof pr === "object") {
    out.pricing = {
      ...(pr.auto ? { auto: { price: pr.auto.price ?? null, salePrice: pr.auto.salePrice ?? null } } : {}),
      ...(pr.startingPriceOverride !== undefined ? { startingPriceOverride: pr.startingPriceOverride } : {}),
      ...(pr.startingPrice !== undefined ? { startingPrice: pr.startingPrice } : {}),
      ...(pr.salePrice !== undefined ? { salePrice: pr.salePrice } : {}),
      ...(pr.saleDiscountPercent !== undefined ? { saleDiscountPercent: pr.saleDiscountPercent } : {}),
    };
  }
  return out;
}

/** { categories, products, pricingSettings: { saleDiscountPercent } } for /products, or null when it can't be read. */
export async function loadPrintCatalog() {
  if (!adminDb) return null;
  const [categoryRows, productRows, apparelRows, pricingSnap] = await Promise.all([
    listCollection("categories"),
    listCollection("products"),
    listCollection("apparel_products").catch(() => []),
    adminDb.collection("settings").doc("pricing").get().catch(() => null),
  ]);
  const categories = inOrderBy(categoryRows, "displayOrder").map(({ id, ...data }) => {
    const out = { id, ...data, name: displayCategoryName(data.name) };
    for (const k of CATEGORY_ADMIN_ONLY) delete out[k];
    return out;
  });

  let products = [];
  for (const { id, ...data } of productRows) if (isShownPrintProduct(data)) products.push(printCard(id, data));
  // This computer: the starting prices worked out here (live Firestore is never written).
  if (isLocalMachine() && startingPriceStoreMode() === "local") {
    const local = await listStartingPrices().catch(() => new Map());
    const prices = {};
    for (const [id, a] of local) prices[id] = { price: a.price, salePrice: a.salePrice ?? null, quantity: a.quantity, searchedAt: a.searchedAt };
    products = withLocalStartingPrices(products, prices);
  }
  for (const { id, ...data } of apparelRows) {
    if (data.isVisible === false) continue;
    products.push({
      id,
      isApparel: true,
      isCustom: true,
      ...data,
      images: (data.images && data.images.length > 0) ? data.images : (getProductImage(data) ? [getProductImage(data)] : []),
    });
  }

  const sale = pricingSnap?.exists ? pricingSnap.data()?.saleDiscountPercent : undefined;
  return plain({ categories, products, pricingSettings: sale !== undefined ? { saleDiscountPercent: sale } : null });
}
