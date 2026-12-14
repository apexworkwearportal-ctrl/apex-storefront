// Keeping the cached site current (server only).
//
// Product, category, home and menu pages are cached with no time limit (revalidate = false), so a
// customer always gets a ready page. When something that changes a page or a price changes, this:
//   1. throws away the cached data behind it at once (revalidateTag with expire: 0, never "stale"),
//      and the cached pages that show it (revalidatePath);
//   2. rebuilds those pages straight away by requesting them (warm), so the next customer gets a
//      ready page with the new price, not the old one and not a wait.
//
// Triggers:
//   - admin changes (products, categories, pricing / menu / homepage settings): the admin panel
//     reports them to POST /api/cache/refresh (components/admin/SiteRefreshWatcher.js);
//   - the daily job (/api/cron/starting-prices): SinaLite prices and option lists are fetched again.
import { revalidatePath, revalidateTag } from "next/cache";
import { TAGS } from "@/lib/cache-tags";
import { loadPrintTree } from "@/lib/landing-pages";

const NOW = { expire: 0 };
const WARM_CONCURRENCY = 4;

/**
 * Clear cached data and pages.
 *   productIds: products whose own document changed
 *   everything: categories or site-wide settings changed (affects every price)
 *   sinalite:   the daily check (SinaLite prices + option lists)
 */
export function expireSite({ productIds = [], everything = false, sinalite = false } = {}) {
  if (sinalite) {
    revalidateTag(TAGS.prices, NOW);
    revalidateTag(TAGS.catalog, NOW);
  }
  if (everything || sinalite) {
    revalidateTag(TAGS.pricing, NOW);
    revalidatePath("/products/[id]", "layout");
  } else {
    for (const id of productIds) {
      revalidateTag(TAGS.pricingOf(id), NOW);
      revalidatePath(`/products/${id}`);
    }
  }
  // Lists that show products and prices: every category page, the home page and the menu.
  revalidatePath("/print/[slug]", "page");
  revalidatePath("/");
  revalidatePath("/api/print/menu");
  revalidatePath("/api/header/menu");
  revalidatePath("/api/header/search");
}

/** Every page to rebuild after a change (products: only those given, unless all). */
export async function pagesToWarm({ productIds = [], allProducts = false } = {}) {
  const tree = await loadPrintTree();
  const products = allProducts ? tree.products.map((p) => String(p.id)) : productIds.map(String);
  // Changed products first (when only some changed), then the lists that show them.
  const productPages = products.map((id) => `/products/${id}`);
  const lists = ["/", "/api/print/menu", "/api/header/menu", "/api/header/search", ...[...tree.nodes.keys()].map((slug) => `/print/${slug}`)];
  return allProducts ? [...lists, ...productPages] : [...productPages, ...lists];
}

/**
 * Request each page so it is rebuilt now. Returns [{ path, status, cache, ms }].
 * origin: the site's own address (from the request that triggered the refresh).
 */
export async function warmPages(origin, paths) {
  const first = await warmOnce(origin, paths);
  // A page that failed (e.g. the supplier was briefly down) is tried once more a few seconds later,
  // so it is ready before a customer asks for it.
  const failed = first.filter((r) => r.status !== 200).map((r) => r.path);
  if (!failed.length) return first;
  await new Promise((r) => setTimeout(r, 5000));
  const again = new Map((await warmOnce(origin, failed)).map((r) => [r.path, r]));
  return first.map((r) => again.get(r.path) || r);
}

async function warmOnce(origin, paths) {
  const out = [];
  let next = 0;
  const worker = async () => {
    while (next < paths.length) {
      const path = paths[next++];
      const t = Date.now();
      try {
        const res = await fetch(new URL(path, origin), { headers: { "x-site-warm": "1" }, cache: "no-store", signal: AbortSignal.timeout(60_000) });
        await res.arrayBuffer();
        out.push({ path, status: res.status, cache: res.headers.get("x-nextjs-cache") || "", ms: Date.now() - t });
      } catch (e) {
        out.push({ path, status: 0, cache: "", ms: Date.now() - t, error: e.message });
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(WARM_CONCURRENCY, paths.length) }, worker));
  return out;
}

/** The address pages are rebuilt through: SITE_ORIGIN if set, else the request's own origin. */
export function siteOrigin(req) {
  return process.env.SITE_ORIGIN || new URL(req.url).origin;
}
