// The site search list: every shown print product and apparel product, only the fields the
// search and its results need (lib/catalog-search.js). Used by the header search box and the
// /search results page. Cached until the site refresh clears it; loaded when search is first used.
//
// Apparel entries also carry their brand, style number, decoration methods and colours
// ([name, photo]) so "white hoodie" or "gildan 5000 embroidery" find them, and a searched colour's
// photo can lead the result.
import { adminDb } from "@/lib/firebase-admin";
import { isShownPrintProduct, displayCategoryName, cleanCustomerText } from "@/lib/print-visibility";
import { getProductImage } from "@/lib/product-image";
import { getSsSettings, listSsProducts } from "@/lib/ss-store";
import { toPublicSsProduct } from "@/lib/ss-catalog";
import { SS_COLOR_IMAGE_BASE } from "@/lib/catalog-search";

export const dynamic = "force-static";
export const revalidate = false;

const clip = (s, n) => (typeof s === "string" ? cleanCustomerText(s).slice(0, n) : undefined);
const list = (v) => (Array.isArray(v) ? v.slice(0, 30) : v ? [v] : undefined);

const METHOD_WORDS = { dtf: "DTF print", screen: "screen printing", embroidery: "embroidery embroidered" };

/** [[colour name, photo]] with the common S&S photo folder left off (see SS_COLOR_IMAGE_BASE). */
function colorList(colors) {
  if (!Array.isArray(colors)) return undefined;
  const out = [];
  for (const c of colors) {
    if (!c?.name) continue;
    const url = c.views?.front?.image || c.modelImage || c.image || "";
    out.push([String(c.name), url.startsWith(SS_COLOR_IMAGE_BASE) ? url.slice(SS_COLOR_IMAGE_BASE.length) : url]);
  }
  return out.length ? out : undefined;
}

function entry(id, d, isApparel) {
  const methods = Array.isArray(d.decorationMethods) ? d.decorationMethods.map((m) => METHOD_WORDS[m]).filter(Boolean) : [];
  const brand = isApparel ? String(d.brandName || d.brand || "").trim() : "";
  return {
    id,
    isApparel,
    name: d.cardTitle || d.name || d.title || d.sinalite?.name || "",
    brand: brand || undefined,
    sku: d.sku || d.sinalite?.sku || undefined,
    categoryId: d.categoryId || undefined,
    categoryOverride: d.categoryOverride || undefined,
    category: typeof d.category === "string" ? d.category : undefined,
    categoryLabel: isApparel && d.categoryLabel ? String(d.categoryLabel).split(/[›>]/).map((x) => x.trim()).filter(Boolean).pop() : undefined,
    subCategory: d.subCategory || undefined,
    categoryName: d.categoryName || undefined,
    sinalite: d.sinalite?.category ? { category: d.sinalite.category } : undefined,
    tags: list([...(Array.isArray(d.tags) ? d.tags : d.tags ? [d.tags] : []), brand, ...methods].filter(Boolean)),
    keywords: list(d.keywords),
    searchKeywords: list(d.searchKeywords),
    shortDescription: clip(d.shortDescription || d.description, 240),
    image: d.cardImage || getProductImage(d) || undefined,
    colors: isApparel ? colorList(d.colors) : undefined,
  };
}

export async function GET() {
  if (!adminDb) return Response.json({ categories: [], products: [] });
  const [catSnap, prodSnap, apparelSnap] = await Promise.all([
    adminDb.collection("categories").get(),
    adminDb.collection("products").get(),
    adminDb.collection("apparel_products").get(),
  ]);
  const categories = catSnap.docs.map((d) => ({ id: d.id, name: displayCategoryName(d.data().name), parentId: d.data().parentId || null }));
  const products = [];
  prodSnap.forEach((d) => { if (isShownPrintProduct(d.data())) products.push(entry(d.id, d.data(), false)); });
  apparelSnap.forEach((d) => { if (d.data().isVisible !== false) products.push(entry(d.id, d.data(), true)); });
  try {
    const [ss, settings] = await Promise.all([listSsProducts(), getSsSettings()]);
    for (const p of ss) if (p.isVisible !== false) products.push(entry(p.id, { ...toPublicSsProduct(p, settings), category: "Custom Apparel" }, true));
  } catch (e) {
    console.warn("[header search] S&S apparel unavailable:", e.message);
  }
  return Response.json({ categories, products }, { headers: { "Cache-Control": "public, max-age=0, must-revalidate" } });
}
