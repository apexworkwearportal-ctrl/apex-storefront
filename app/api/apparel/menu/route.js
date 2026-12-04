// Public: product counts behind the Custom Apparel menu. Counts come from each product's own
// placement (worked out automatically, lib/apparel-taxonomy.js), so a newly added product shows
// up in the menu without any menu editing. Read-only; cached by the CDN.
//   { total, counts: { "tops": 20, "tops/t-shirts": 12, "tops/t-shirts/short-sleeves": 9,
//                      "aud:womens": 4, "aud:womens|tops": 3, "color:blacks": 15, "new": 2 } }
import { adminDb } from "@/lib/firebase-admin";
import { getSsSettings, listSsProducts } from "@/lib/ss-store";
import { toPublicSsProduct } from "@/lib/ss-catalog";
import { TAXONOMY_VERSION, apparelFacets } from "@/lib/apparel-taxonomy";

export const dynamic = "force-dynamic"; // read at request time; the CDN caches it (below)

export async function GET() {
  const products = [];
  try {
    const [list, settings] = await Promise.all([listSsProducts(), getSsSettings()]);
    for (const p of list) if (p.isVisible !== false) products.push(toPublicSsProduct(p, settings));
  } catch (e) {
    console.warn("[apparel menu] S&S list failed:", e.message);
  }
  try {
    if (adminDb) {
      const snap = await adminDb.collection("apparel_products").get();
      snap.forEach((d) => {
        const data = d.data();
        if (data.isVisible !== false) products.push({ id: d.id, ...data });
      });
    }
  } catch (e) {
    console.warn("[apparel menu] apparel list failed:", e.message);
  }

  const counts = {};
  const now = Date.now();
  for (const p of products) {
    const f = apparelFacets(p, now);
    const keys = new Set();
    for (const path of f.paths) {
      keys.add(path.top);
      if (path.sub) keys.add(`${path.top}/${path.sub}`);
      if (path.sub && path.leaf) keys.add(`${path.top}/${path.sub}/${path.leaf}`);
    }
    const tops = new Set(f.paths.map((x) => x.top));
    for (const a of f.audiences) {
      keys.add(`aud:${a}`);
      tops.forEach((t) => keys.add(`aud:${a}|${t}`));
    }
    f.colors.forEach((c) => keys.add(`color:${c}`));
    if (f.isNew) keys.add("new");
    keys.forEach((k) => { counts[k] = (counts[k] || 0) + 1; });
  }
  return Response.json(
    { v: TAXONOMY_VERSION, total: products.length, counts },
    { headers: { "Cache-Control": "public, max-age=60, s-maxage=600, stale-while-revalidate=3600" } },
  );
}
