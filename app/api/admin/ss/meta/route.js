// Admin: S&S setup status, brands, categories, settings and apparel categories for the S&S Catalog page.
import { requireAdmin } from "@/lib/admin-auth";
import { adminDb } from "@/lib/firebase-admin";
import { getSsBrands, getSsCategories, ssConfig } from "@/lib/ss-api";
import { getSsSettings, ssStoreMode } from "@/lib/ss-store";
import { ssErrorResponse } from "@/lib/ss-route-helpers";

export async function GET(req) {
  const authError = await requireAdmin(req);
  if (authError) return authError;
  try {
    const { configured, base } = ssConfig();
    const [settings, apparelCategories] = await Promise.all([
      getSsSettings(),
      adminDb
        ? adminDb.collection("apparel_categories").get()
          .then((snap) => snap.docs.map((d) => ({ id: d.id, name: d.data().name || d.id, parentId: d.data().parentId || null })))
          .catch(() => [])
        : [],
    ]);
    let brands = [];
    let categories = [];
    let apiError = "";
    if (configured) {
      try {
        const [b, c] = await Promise.all([getSsBrands(), getSsCategories()]);
        brands = b.map((x) => x.name).filter(Boolean).sort((x, y) => x.localeCompare(y));
        categories = c.map((x) => ({ id: String(x.categoryID), name: x.name })).filter((x) => x.name).sort((x, y) => x.name.localeCompare(y.name));
      } catch (e) {
        apiError = e.message;
      }
    }
    return Response.json({
      configured,
      apiHost: new URL(base).host,
      storeMode: ssStoreMode(),
      apiError,
      brands,
      categories,
      settings,
      apparelCategories: apparelCategories.sort((a, b) => a.name.localeCompare(b.name)),
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return ssErrorResponse(err, "Could not load S&S settings.");
  }
}
