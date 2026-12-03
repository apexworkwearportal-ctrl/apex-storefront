import {
  getProductModel,
  getPricingContext,
  getSupplierPrice,
  customerPrice,
  getRollLabelModel,
  getRollLabelSupplierPrice,
} from "@/lib/sinalite-catalog";
import { validateOptionIds, selectedQuantity } from "@/lib/product-options";
import { rollLabelQuantity } from "@/lib/roll-labels";

// Roll labels: POST { productId, selection: { shape, width, length, stock, qty, ... } }.
async function priceRollLabel(productId, model, selection) {
  const supplier = await getRollLabelSupplierPrice(productId, model, selection || {});
  if (!supplier.ok) {
    return Response.json(
      { error: Object.values(supplier.issues)[0] || "Please check your options.", code: "incomplete_selection", issues: supplier.issues },
      { status: 400 }
    );
  }
  if (!supplier.available) {
    return Response.json(
      { error: "This combination isn't available. Please choose different options.", code: "unavailable" },
      { status: 422 }
    );
  }
  const quantity = rollLabelQuantity(model, selection) || 1;
  const ctx = await getPricingContext(productId);
  const p = customerPrice(ctx, supplier.baseCost, quantity);
  return Response.json({
    packageInfo: supplier.raw?.packageInfo || null,
    supplierOptions: supplier.supplierOptions,
    quantity,
    rawBaseCost: supplier.baseCost,
    price: p.price,
    unitPrice: quantity > 0 ? Math.round(((p.salePrice ?? p.price) / quantity) * 10000) / 10000 : null,
    markupPercent: p.markupPercent,
    markupAmount: p.markupAmount,
    salePrice: p.salePrice,
    saleDiscountPercent: p.saleDiscountPercent,
  });
}

export async function POST(req) {
  let body;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid request body" }, { status: 400 });
  }
  const { productId, optionIds, quantity: clientQuantity, selection } = body || {};

  if (productId && selection && typeof selection === "object" && !Array.isArray(selection)) {
    try {
      const rollModel = await getRollLabelModel(productId);
      if (rollModel) return await priceRollLabel(productId, rollModel, selection);
    } catch (error) {
      console.error("Live price query failed:", error.message);
      return Response.json({ error: "Live pricing is unavailable right now. Please try again.", code: "upstream" }, { status: 502 });
    }
  }

  if (!productId || !Array.isArray(optionIds) || optionIds.length === 0) {
    return Response.json({ error: "Missing required fields" }, { status: 400 });
  }

  try {
    // SinaLite silently prices incomplete selections with its own defaults, so require
    // exactly one option per group (hidden single-choice groups included).
    const model = await getProductModel(productId);
    const check = validateOptionIds(model, optionIds);
    if (!check.ok) {
      return Response.json(
        {
          error: "Please choose an option for every group.",
          code: "incomplete_selection",
          missing: check.missing,
          unknown: check.unknown,
          duplicated: check.duplicated,
        },
        { status: 400 }
      );
    }

    const quantity = selectedQuantity(model, check.selection) || parseInt(clientQuantity, 10) || 1;
    const supplier = await getSupplierPrice(productId, optionIds);

    if (!supplier.available) {
      return Response.json(
        { error: "This combination isn't available. Please choose different options.", code: "unavailable" },
        { status: 422 }
      );
    }

    const ctx = await getPricingContext(productId);
    const p = customerPrice(ctx, supplier.baseCost, quantity);
    const raw = supplier.raw && typeof supplier.raw === "object" ? supplier.raw : {};

    return Response.json({
      ...raw,
      quantity,
      rawBaseCost: supplier.baseCost,
      price: p.price,
      unitPrice: quantity > 0 ? Math.round(((p.salePrice ?? p.price) / quantity) * 10000) / 10000 : null,
      markupPercent: p.markupPercent,
      markupAmount: p.markupAmount,
      // Sale price fields — null when no sale is active
      salePrice: p.salePrice,
      saleDiscountPercent: p.saleDiscountPercent,
    });
  } catch (error) {
    console.error("Live price query failed:", error.message);
    return Response.json({ error: "Live pricing is unavailable right now. Please try again.", code: "upstream" }, { status: 502 });
  }
}
