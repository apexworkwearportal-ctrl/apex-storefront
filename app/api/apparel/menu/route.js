// Public: product counts behind the Custom Apparel menu. Counts come from each product's own
// placement (worked out automatically, lib/apparel-taxonomy.js), so a newly added product shows
// up in the menu without any menu editing. Read-only and live; the browser keeps it a minute (never the CDN).
//   { total, counts: { "tops": 20, "tops/t-shirts": 12, "tops/t-shirts/short-sleeves": 9,
//                      "aud:womens": 4, "aud:womens|tops": 3, "color:blacks": 15, "new": 2 } }
import { loadApparelSources, remembered } from "@/lib/apparel-browse";
import { TAXONOMY_VERSION, apparelFacets } from "@/lib/apparel-taxonomy";

export const dynamic = "force-dynamic"; // read at request time

export async function GET() {
  // Every visible apparel product (S&S in its customer form + the Apparel Catalog), from the short
  // shared list memory (lib/apparel-browse.js); the counts are remembered with that same data.
  const sources = await loadApparelSources();
  const body = await remembered("menu-counts", sources, async () => countProducts([...sources.ss.map((s) => s.pub), ...sources.inHouse]));
  return Response.json(body, { headers: { "Cache-Control": "private, max-age=60" } });
}

function countProducts(products) {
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
  return { v: TAXONOMY_VERSION, total: products.length, counts };
}
