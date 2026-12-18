// Everything the print product page needs to show its options and price straight away (server only):
// the product, its option model opened on the cheapest combination, and the price of that
// combination, worked out exactly as /api/price does (lib/price-quote.js). The page is cached with
// this inside it, so customers see options and the right price without waiting for extra requests.
import { adminDb } from "@/lib/firebase-admin";
import { getPricingContext, getProductModel, getRollLabelModel } from "@/lib/sinalite-catalog";
import { getStartingPrice } from "@/lib/starting-prices";
import { resolveSaleDiscount } from "@/lib/markup-engine";
import { getCustomPrintSettings } from "@/lib/custom-print-pricing-server";
import { normalizeCustomPrintSettings } from "@/lib/custom-product-options";
import { selectedQuantity } from "@/lib/product-options";
import { publicQuoteBody, quoteOptionIds, quoteRollLabel } from "@/lib/price-quote";
import { selectionKeyOf } from "@/lib/selection-key";
import { FULFILLMENT_OPTIONS, resolveFulfillment } from "@/lib/fulfillment";

const plain = (v) => JSON.parse(JSON.stringify(v ?? null, (k, x) => (x && typeof x === "object" && typeof x.toDate === "function" ? x.toDate().toISOString() : x)));

/** Use the saved cheapest selection as the defaults, only where every option still exists. */
export function applyCheapestDefaults(model, selection) {
  const ok = model.groups.every((g) => !g.options.length || g.options.some((o) => o.id === String(selection[g.key])));
  if (!ok) return;
  for (const g of model.groups) {
    if (!g.options.length) continue;
    g.defaultOptionId = String(selection[g.key]);
    model.defaultSelections[g.key] = g.defaultOptionId;
  }
}

/** The option model the product page opens with (= GET /api/product/<id>/options). */
export async function productOptionModel(id, productDoc) {
  const model = await getProductModel(id);
  const auto = await getStartingPrice(id, productDoc || (await getPricingContext(id)).product || {});
  if (auto?.kind === "sinalite" && auto.selection) applyCheapestDefaults(model, auto.selection);
  return model;
}

/**
 * Fulfilment: the product's own, else its category's, else both (lib/fulfillment.js). Only a real
 * choice comes out ("both", "shipping_only", "pickup_only"): a category saved as "inherit" or with an
 * unknown value counts as no choice.
 */
async function effectiveFulfillment(data) {
  const own = data.fulfillmentOption;
  if (FULFILLMENT_OPTIONS.includes(own)) return own;
  const catId = data.categoryId || data.category;
  let printCat, apparelCat;
  if (catId && adminDb && !String(catId).includes("/")) {
    const c = await adminDb.collection("categories").doc(String(catId)).get();
    printCat = c.exists ? c.data().fulfillmentOption : undefined;
    if (!FULFILLMENT_OPTIONS.includes(printCat)) {
      const a = await adminDb.collection("apparel_categories").doc(String(catId)).get();
      apparelCat = a.exists ? a.data().fulfillmentOption : undefined;
    }
  }
  return resolveFulfillment(own, printCat, apparelCat);
}

/**
 * { product, options, customPrintSettings, initialPrice } or null (not a print product).
 * Errors are thrown: a cached page then keeps its last good copy rather than showing a wrong price.
 */
export async function loadProductPageConfig(id, productDoc) {
  const data = productDoc ? plain(productDoc) : null;
  if (!data || data.isApparel) return null;
  const product = { ...data, fulfillmentOption: await effectiveFulfillment(data) };

  if (product.isCustom) {
    const [settings, ctx] = await Promise.all([getCustomPrintSettings(), getPricingContext(id)]);
    product.saleDiscountPercent = resolveSaleDiscount(ctx) ?? null;
    return { product, customPrintSettings: normalizeCustomPrintSettings(settings), options: null, initialPrice: null };
  }

  const rollLabel = await getRollLabelModel(id);
  if (rollLabel) {
    const selection = rollLabel.defaults || {};
    const q = await quoteRollLabel(id, rollLabel, selection);
    return {
      product,
      options: { kind: "roll-label", rollLabel, optionGroups: {}, groups: [], defaultSelections: selection },
      initialPrice: q.status === 200 ? { key: selectionKeyOf(selection), data: publicQuoteBody(q.body) } : null,
    };
  }

  const model = await productOptionModel(id, productDoc);
  const selection = model.defaultSelections || {};
  const ids = Object.values(selection).map((x) => parseInt(x, 10));
  const complete = model.groups.length > 0 && Object.keys(model.optionGroups || {}).every((k) => selection[k] !== undefined && selection[k] !== "");
  const q = complete ? await quoteOptionIds(id, ids, selectedQuantity(model, selection)) : null;
  return {
    product,
    options: { kind: "options", ...model },
    initialPrice: q?.status === 200 ? { key: selectionKeyOf(selection), data: publicQuoteBody(q.body) } : null,
  };
}
