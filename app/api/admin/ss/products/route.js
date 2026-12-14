// Admin: imported S&S products.
//   GET              -> list (with S&S cost range for the admin)
//   PATCH { id, isVisible?, category?, minimumOrderQuantity?, embroiderySetupFee?, nameOverride?,
//           tierMode?, customTiers?, seo?, printOverrides?, decorationMethods? ({dtf,screen,embroidery} or null) }
//   DELETE ?id=ss-39 -> remove from the website (S&S is not affected)
import { requireAdmin } from "@/lib/admin-auth";
import { deleteSsProduct, getSsProduct, getSsSettings, listSsProducts, updateSsProduct, ssStoreMode } from "@/lib/ss-store";
import { cleanTiers, parseCategoryChoice, toPublicSsProduct } from "@/lib/ss-catalog";
import { apparelCategoryPaths, normalizeTaxonomyPath, taxonomyCategoryName, taxonomyKey, taxonomyLabel } from "@/lib/apparel-taxonomy";
import { generateSsSeo } from "@/lib/apparel-seo";
import { chestFromSizeChart, printTemplateKeyFor, sanitizeCalibration } from "@/lib/apparel-print-templates";
import { ssErrorResponse } from "@/lib/ss-route-helpers";
import { cleanMethods, methodsFor } from "@/lib/decoration-pricing";
import { sortSizes } from "@/lib/size-order";

const SEO_FIELDS = { seoTitle: 70, metaDescription: 170, shortDescription: 400, longDescription: 6000, merchantTitle: 150 };

function summary(p, settings) {
  const costs = (p.colors || []).flatMap((c) => Object.values(c.sizes || {}).map((s) => s.cost)).filter((n) => n > 0);
  const pub = toPublicSsProduct(p, settings);
  return {
    id: p.id,
    name: p.name,
    nameOverride: p.nameOverride || "",
    brandName: p.brandName,
    styleName: p.styleName,
    title: p.title,
    ssStyleId: p.ssStyleId,
    image: pub.heroImage || p.images?.[0] || "",
    flatImage: pub.garmentViews?.front?.image || "",
    backImage: pub.garmentViews?.back?.image || "",
    isVisible: p.isVisible !== false,
    categoryChoice: normalizeTaxonomyPath(p.categoryOverride) ? taxonomyKey(normalizeTaxonomyPath(p.categoryOverride)) : "auto",
    categoryLabel: pub.categoryLabel,
    // Every place it shows in the shop (for the admin category filter).
    categoryKeys: (pub.categoryPaths || []).map(taxonomyKey),
    categoryAutoLabel: apparelCategoryPaths({ ...p, categoryOverride: null }).map(taxonomyLabel).join(", "),
    colors: (p.colors || []).length,
    sizes: sortSizes(p.sizes || []).map((s) => s.name),
    minCost: costs.length ? Math.min(...costs) : null,
    maxCost: costs.length ? Math.max(...costs) : null,
    // What the shop shows ("from", with decoration), not the garment-only price saved at import.
    startingPrice: pub.basePrice || 0,
    // Own ticks (null = category default) and the methods that apply.
    decorationMethods: cleanMethods(p.decorationMethods),
    effectiveMethods: methodsFor(p, pub.categoryPaths, settings?.decorationCategoryMethods),
    // Own minimum (null = global default) and the minimum that applies.
    minimumOrderQuantity: p.minimumOrderQuantity ?? null,
    effectiveMinimum: pub.minimumOrderQuantity,
    embroiderySetupFee: p.embroiderySetupFee || 0,
    tierMode: p.tierMode || "global",
    customTiers: cleanTiers(p.customTiers),
    effectiveTiers: pub.tieredPricing,
    seo: p.seo || {},
    seoGenerated: generateSsSeo({ ...p, resolvedMethods: pub.decorationMethods, minimumOrderQuantity: pub.minimumOrderQuantity }),
    printOverrides: p.printOverrides || null,
    printCalibration: pub.garmentViews ? { front: pub.garmentViews.front.calibration, back: pub.garmentViews.back.calibration } : null,
    printTemplateKey: printTemplateKeyFor(pub.categoryPaths?.[0]),
    chestIn: chestFromSizeChart(p.sizeChart, "M"),
    lastSyncedAt: p.lastSyncedAt || null,
  };
}

export async function GET(req) {
  const authError = await requireAdmin(req);
  if (authError) return authError;
  try {
    const [list, settings] = await Promise.all([listSsProducts(), getSsSettings()]);
    const products = list.map((p) => summary(p, settings)).sort((a, b) => String(a.name).localeCompare(String(b.name)));
    return Response.json({ products, storeMode: ssStoreMode() }, { headers: { "Cache-Control": "no-store" } });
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
  if (body?.minimumOrderQuantity === null || body?.minimumOrderQuantity === "") {
    patch.minimumOrderQuantity = null; // use the global default
  } else if (body?.minimumOrderQuantity !== undefined) {
    const n = parseInt(body.minimumOrderQuantity, 10);
    if (!Number.isFinite(n) || n < 1 || n > 10000) return Response.json({ error: "Minimum quantity must be 1 or more." }, { status: 400 });
    patch.minimumOrderQuantity = n;
  }
  if (body?.embroiderySetupFee !== undefined) {
    const n = Number(body.embroiderySetupFee);
    if (!Number.isFinite(n) || n < 0 || n > 1000) return Response.json({ error: "Embroidery setup fee must be between 0 and 1000." }, { status: 400 });
    patch.embroiderySetupFee = Math.round(n * 100) / 100;
  }
  if (body?.decorationMethods !== undefined) {
    if (body.decorationMethods === null) patch.decorationMethods = null;
    else {
      const m = cleanMethods(body.decorationMethods);
      if (!m) return Response.json({ error: "Tick at least one decoration method." }, { status: 400 });
      patch.decorationMethods = m;
    }
  }
  if (typeof body?.nameOverride === "string") patch.nameOverride = body.nameOverride.trim().slice(0, 160);
  if (typeof body?.category === "string") {
    const choice = parseCategoryChoice(body.category);
    if (body.category !== "auto" && !choice) return Response.json({ error: "Unknown category." }, { status: 400 });
    patch.categoryOverride = choice;
  }
  if (body?.tierMode !== undefined) {
    if (!["global", "custom", "none"].includes(body.tierMode)) return Response.json({ error: "Unknown pricing tier option." }, { status: 400 });
    patch.tierMode = body.tierMode;
  }
  if (body?.customTiers !== undefined) patch.customTiers = cleanTiers(body.customTiers);
  if (body?.seo && typeof body.seo === "object") {
    patch.seo = Object.fromEntries(Object.entries(SEO_FIELDS).map(([k, max]) => [k, String(body.seo[k] || "").trim().slice(0, max)]));
  }
  if (body?.printOverrides !== undefined) {
    const o = body.printOverrides || {};
    const front = sanitizeCalibration(o.front);
    const back = sanitizeCalibration(o.back);
    patch.printOverrides = front || back ? { front, back } : null;
  }
  try {
    const current = await getSsProduct(body?.id);
    if (!current) return Response.json({ error: "Product not found." }, { status: 404 });
    if (patch.nameOverride !== undefined) {
      patch.name = patch.nameOverride || [current.brandName, current.styleName, current.title].filter(Boolean).join(" ");
    }
    if (patch.categoryOverride !== undefined) {
      const paths = patch.categoryOverride ? [patch.categoryOverride] : apparelCategoryPaths({ ...current, categoryOverride: null });
      patch.categoryPaths = paths;
      patch.categoryId = paths[0]?.top || "";
      patch.subcategoryId = paths[0]?.sub || "";
      patch.category = taxonomyCategoryName(paths[0]) || "Custom Apparel";
    }
    const [updated, settings] = await Promise.all([updateSsProduct(body.id, patch), getSsSettings()]);
    return Response.json({ product: summary(updated, settings) });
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
