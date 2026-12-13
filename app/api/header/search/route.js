// The header search list: every shown print product and apparel product, only the fields the
// search and its results need (lib/catalog-search.js). Cached until the site refresh clears it;
// the header loads it when the search box is first used.
import { adminDb } from "@/lib/firebase-admin";
import { isShownPrintProduct, displayCategoryName, cleanCustomerText } from "@/lib/print-visibility";
import { getProductImage } from "@/lib/product-image";
import { getSsSettings, listSsProducts } from "@/lib/ss-store";
import { toPublicSsProduct } from "@/lib/ss-catalog";

export const dynamic = "force-static";
export const revalidate = false;

const clip = (s, n) => (typeof s === "string" ? cleanCustomerText(s).slice(0, n) : undefined);
const list = (v) => (Array.isArray(v) ? v.slice(0, 30) : v ? [v] : undefined);

function entry(id, d, isApparel) {
  return {
    id,
    isApparel,
    name: d.cardTitle || d.name || d.title || d.sinalite?.name || "",
    sku: d.sku || d.sinalite?.sku || undefined,
    categoryId: d.categoryId || undefined,
    categoryOverride: d.categoryOverride || undefined,
    category: typeof d.category === "string" ? d.category : undefined,
    subCategory: d.subCategory || undefined,
    categoryName: d.categoryName || undefined,
    sinalite: d.sinalite?.category ? { category: d.sinalite.category } : undefined,
    tags: list(d.tags),
    keywords: list(d.keywords),
    searchKeywords: list(d.searchKeywords),
    shortDescription: clip(d.shortDescription || d.description, 240),
    image: d.cardImage || getProductImage(d) || undefined,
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
