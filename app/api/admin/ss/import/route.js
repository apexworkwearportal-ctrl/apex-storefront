// Admin: quick-add (or refresh) S&S styles as apparel products.
// POST { styleIds: [39, 1234], categoryId? }  (max 20 per request; S&S allows 60 requests a minute)
import { requireAdmin } from "@/lib/admin-auth";
import { adminDb } from "@/lib/firebase-admin";
import { importSsStyle, ssProductId } from "@/lib/ss-catalog";
import { getSsProduct, getSsSettings, saveSsProduct } from "@/lib/ss-store";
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

  try {
    const settings = await getSsSettings();
    let categoryId = String(body?.categoryId || "");
    let categoryName = "";
    if (categoryId && adminDb) {
      const snap = await adminDb.collection("apparel_categories").doc(categoryId).get().catch(() => null);
      if (snap?.exists) categoryName = snap.data().name || categoryId;
      else categoryId = "";
    }

    const results = [];
    for (const styleId of styleIds) {
      try {
        const existing = await getSsProduct(ssProductId(styleId));
        const product = await importSsStyle(styleId, {
          categoryId,
          categoryName,
          existing,
          defaultMinimumQty: parseInt(settings.defaultMinimumQty, 10) || 12,
        });
        await saveSsProduct(product);
        results.push({ styleId, ok: true, id: product.id, name: product.name, refreshed: Boolean(existing), colors: product.colors.length, sizes: product.sizes.length });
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
