// Customer price for one option combination (server only). Only the fields the site uses: the
// supplier's own response (its cost breakdown) never leaves the server.
//: the body /api/price returns, shared
// with the product page's server render so the price in the page and the live price are the same
// calculation on the same cached numbers (lib/cache-tags.js).
import {
  getProductModel,
  getPricingContext,
  getSupplierPrice,
  customerPrice,
  getRollLabelSupplierPrice,
} from "@/lib/sinalite-catalog";
import { validateOptionIds, selectedQuantity } from "@/lib/product-options";
import { rollLabelQuantity } from "@/lib/roll-labels";

/** Roll labels: { status, body } for a typed-in selection ({ shape, width, length, stock, qty, ... }). */
/** A quote without the supplier cost and markup: what customers (and cached pages) may see. */
export function publicQuoteBody(body) {
  if (!body || typeof body !== "object") return body;
  const { rawBaseCost, markupPercent, markupAmount, ...rest } = body; // eslint-disable-line no-unused-vars
  return rest;
}

export async function quoteRollLabel(productId, model, selection) {
  const supplier = await getRollLabelSupplierPrice(productId, model, selection || {});
  if (!supplier.ok) {
    return { status: 400, body: { error: Object.values(supplier.issues)[0] || "Please check your options.", code: "incomplete_selection", issues: supplier.issues } };
  }
  if (!supplier.available) {
    return { status: 422, body: { error: "This combination isn't available. Please choose different options.", code: "unavailable" } };
  }
  const quantity = rollLabelQuantity(model, selection) || 1;
  const ctx = await getPricingContext(productId);
  const p = customerPrice(ctx, supplier.baseCost, quantity);
  return {
    status: 200,
    body: {
      quantity,
      rawBaseCost: supplier.baseCost,
      price: p.price,
      unitPrice: quantity > 0 ? Math.round(((p.salePrice ?? p.price) / quantity) * 10000) / 10000 : null,
      markupPercent: p.markupPercent,
      markupAmount: p.markupAmount,
      salePrice: p.salePrice,
      saleDiscountPercent: p.saleDiscountPercent,
    },
  };
}

/** Option-list products: { status, body } for a full list of option ids (one per group). */
export async function quoteOptionIds(productId, optionIds, clientQuantity) {
  // SinaLite silently prices incomplete selections with its own defaults, so require
  // exactly one option per group (hidden single-choice groups included).
  const model = await getProductModel(productId);
  const check = validateOptionIds(model, optionIds);
  if (!check.ok) {
    return {
      status: 400,
      body: { error: "Please choose an option for every group.", code: "incomplete_selection", missing: check.missing, unknown: check.unknown, duplicated: check.duplicated },
    };
  }
  const quantity = selectedQuantity(model, check.selection) || parseInt(clientQuantity, 10) || 1;
  const supplier = await getSupplierPrice(productId, optionIds);
  if (!supplier.available) {
    return { status: 422, body: { error: "This combination isn't available. Please choose different options.", code: "unavailable" } };
  }
  const ctx = await getPricingContext(productId);
  const p = customerPrice(ctx, supplier.baseCost, quantity);
  return {
    status: 200,
    body: {
      quantity,
      rawBaseCost: supplier.baseCost,
      price: p.price,
      unitPrice: quantity > 0 ? Math.round(((p.salePrice ?? p.price) / quantity) * 10000) / 10000 : null,
      markupPercent: p.markupPercent,
      markupAmount: p.markupAmount,
      // Sale price fields: null when no sale is active
      salePrice: p.salePrice,
      saleDiscountPercent: p.saleDiscountPercent,
    },
  };
}
