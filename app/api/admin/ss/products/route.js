// Admin: imported S&S products.
//   GET              -> list (with S&S cost range for the admin)
//   PATCH { id, isVisible?, categoryId?, minimumOrderQuantity?, embroiderySetupFee?, nameOverride? }
//   DELETE ?id=ss-39 -> remove from the website (S&S is not affected)
import { requireAdmin } from "@/lib/admin-auth";
import { adminDb } from "@/lib/firebase-admin";
import { deleteSsProduct, listSsProducts, updateSsProduct, ssStoreMode } from "@/lib/ss-store";
import { ssErrorResponse } from "@/lib/ss-route-helpers";

function summary(p) {
  const costs = (p.colors || []).flatMap((c) => Object.values(c.sizes || {}).map((s) => s.cost)).filter((n) => n > 0);
  return {
    id: p.id,
    name: p.name,
    nameOverride: p.nameOverride || "",
    brandName: p.brandName,
    styleName: p.styleName,
    ssStyleId: p.ssStyleId,
    image: p.images?.[0] || "",
    isVisible: p.isVisible !== false,
    categoryId: p.categoryId || "",
    category: p.category || "",
    colors: (p.colors || []).length,
    sizes: (p.sizes || []).map((s) => s.name),
    minCost: costs.length ? Math.min(...costs) : null,
    maxCost: costs.length ? Math.max(...costs) : null,
    startingPrice: p.pricing?.startingPrice || 0,
    minimumOrderQuantity: p.minimumOrderQuantity ?? 12,
    embroiderySetupFee: p.embroiderySetupFee || 0,
    lastSyncedAt: p.lastSyncedAt || null,
  };
}

export async function GET(req) {
  const authError = await requireAdmin(req);
  if (authError) return authError;
  try {
    const list = (await listSsProducts()).map(summary).sort((a, b) => String(a.name).localeCompare(String(b.name)));
    return Response.json({ products: list, storeMode: ssStoreMode() }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return ssErrorResponse(err, "Could not load S&S products.");
  }
}

export async function PATCH(req) {
  const authError = await requireAdmin(req);
  if (authError) return authError;
  let body;
  try { body = await req.json(); } catch { return Response.json({ error: "Invalid request body" }, { status: 400 }); }
  const patch = {};
  if (typeof body?.isVisible === "boolean") patch.isVisible = body.isVisible;
  if (body?.minimumOrderQuantity !== undefined) {
    const n = parseInt(body.minimumOrderQuantity, 10);
    if (!Number.isFinite(n) || n < 1 || n > 10000) return Response.json({ error: "Minimum quantity must be 1 or more." }, { status: 400 });
    patch.minimumOrderQuantity = n;
  }
  if (body?.embroiderySetupFee !== undefined) {
    const n = Number(body.embroiderySetupFee);
    if (!Number.isFinite(n) || n < 0 || n > 1000) return Response.json({ error: "Embroidery setup fee must be between 0 and 1000." }, { status: 400 });
    patch.embroiderySetupFee = Math.round(n * 100) / 100;
  }
  if (typeof body?.nameOverride === "string") patch.nameOverride = body.nameOverride.trim().slice(0, 160);
  try {
    if (typeof body?.categoryId === "string") {
      patch.categoryId = body.categoryId;
      patch.category = "Custom Apparel";
      if (body.categoryId && adminDb) {
        const snap = await adminDb.collection("apparel_categories").doc(body.categoryId).get().catch(() => null);
        if (!snap?.exists) return Response.json({ error: "Unknown category." }, { status: 400 });
        patch.category = snap.data().name || body.categoryId;
      }
    }
    const current = (await listSsProducts()).find((p) => p.id === body?.id);
    if (!current) return Response.json({ error: "Product not found." }, { status: 404 });
    if (patch.nameOverride !== undefined) {
      patch.name = patch.nameOverride || [current.brandName, current.styleName, current.title].filter(Boolean).join(" ");
    }
    const updated = await updateSsProduct(body.id, patch);
    return Response.json({ product: summary(updated) });
  } catch (err) {
    return ssErrorResponse(err, "Could not update the product.");
  }
}

export async function DELETE(req) {
  const authError = await requireAdmin(req);
  if (authError) return authError;
  const id = new URL(req.url).searchParams.get("id");
  try {
    if (!(await deleteSsProduct(id))) return Response.json({ error: "Product not found." }, { status: 404 });
    return Response.json({ success: true });
  } catch (err) {
    return ssErrorResponse(err, "Could not remove the product.");
  }
}
