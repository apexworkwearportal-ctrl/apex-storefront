// Admin only: something changed in admin, so clear the cached pages and prices it affects and
// rebuild them right away (lib/site-refresh.js). Called by the admin panel
// (components/admin/SiteRefreshWatcher.js) a moment after a product, category or setting is saved.
//   POST { productIds?: string[], everything?: boolean }
import { after } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { devTokenOk } from "@/lib/local-preview";
import { expireSite, pagesToWarm, siteOrigin, warmPages } from "@/lib/site-refresh";

export const maxDuration = 300;

export async function POST(req) {
  // Admins; on this computer also the dev job token (to try the refresh without signing in).
  if (!(await devTokenOk(req))) {
    const authError = await requireAdmin(req);
    if (authError) return authError;
  }
  let body = {};
  try {
    body = await req.json();
  } catch {
    /* empty body: refresh everything */
  }
  const productIds = (Array.isArray(body.productIds) ? body.productIds : []).map(String).filter((x) => /^[\w-]{1,100}$/.test(x)).slice(0, 500);
  const everything = body.everything === true || !productIds.length;
  expireSite({ productIds, everything });
  const origin = siteOrigin(req);
  after(async () => {
    const t = Date.now();
    const pages = await pagesToWarm({ productIds, allProducts: everything });
    const r = await warmPages(origin, pages);
    const failed = r.filter((x) => x.status !== 200);
    console.log(`[site refresh] rebuilt ${r.length - failed.length}/${r.length} pages in ${Date.now() - t} ms${failed.length ? `; failed: ${failed.map((x) => x.path).join(", ")}` : ""}`);
  });
  return Response.json({ ok: true, everything, productIds }, { headers: { "Cache-Control": "no-store" } });
}
