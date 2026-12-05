// Admin: quick-add (or refresh) S&S styles as apparel products.
// POST { styleIds: [39, 1234], category?: "auto" | "top" | "top/sub" }
//   (max 20 per request; S&S allows 60 requests a minute). Categories come from S&S data
//   unless a category is chosen here (lib/apparel-taxonomy.js).
import { requireAdmin } from "@/lib/admin-auth";
import { importSsStyle, parseCategoryChoice, ssProductId } from "@/lib/ss-catalog";
import { getSsProduct, saveSsProduct } from "@/lib/ss-store";
import { ssErrorResponse } from "@/lib/ss-route-helpers";

const MAX_PER_REQUEST = 20;

export async function POST(req) {
  const authError = await requireAdmin(req);
  if (authError) return authError;

  let body;
  try { body = await req.json(); } catch { return Response.json({ error: "Invalid request body" }, { status: 400 }); }
  const styleIds = [...new Set((Array.isArray(body?.styleIds) ? body.styleIds : []).map((x) => parseInt(x, 10)).filter(Number.isFinite))];
  if (!styleIds.length) return Response.json({ error: "Choose at least one style." }, { status: 400 });
  if (styleIds.length > MAX_PER_REQUEST) return Response.json({ error: `Add up to ${MAX_PER_REQUEST} styles at a time.` }, { status: 400 });
  const override = parseCategoryChoice(body?.category);

  try {
    const results = [];
    for (const styleId of styleIds) {
      try {
        const existing = await getSsProduct(ssProductId(styleId));
        const product = await importSsStyle(styleId, {
          existing: override ? { ...(existing || {}), categoryOverride: override, ...(existing ? {} : { isVisible: true }) } : existing,
        });
        if (!existing) product.importedAt = product.lastSyncedAt;
        await saveSsProduct(product);
        results.push({ styleId, ok: true, id: product.id, name: product.name, category: product.category, refreshed: Boolean(existing), colors: product.colors.length, sizes: product.sizes.length });
      } catch (e) {
        results.push({ styleId, ok: false, error: e.message || "Import failed" });
        if (e.status === 429 || e.status === 503) break; // rate limit / not configured: stop early
      }
    }
    return Response.json({ results }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return ssErrorResponse(err, "Import failed.");
  }
}
