/**
 * Order Splitting Engine
 * Splits mixed customer cart orders into distinct fulfillment jobs:
 * 1. SinaLite Print (External API production & wholesale shipping)
 * 2. In-House Custom Print (Workshop printing & internal finishing)
 * 3. Apparel Workshop (DTF/Embroidery garment production)
 *
 * The split never changes what the customer paid: discount, shipping and tax are shared out
 * from the charged totals, in cents, so the parts always add up to the amount charged.
 * Pure functions (no database), so the admin pages can use the same item checks.
 */

import { allocateCents, allocateTaxBreakdown, isTaxBreakdown } from "./tax.js"; // relative: also loaded by node --test

const truthy = (v) => v === true || v === "true";

/** Apparel line item: garments, S&S blanks, embroidery. */
export function isApparelItem(i) {
  if (!i) return false;
  return Boolean(
    truthy(i.isApparel) ||
    i.category === "apparel" ||
    i.categoryId === "apparel" ||
    i.supplier === "ss" ||
    i.apparelViews ||
    i.garmentViews ||
    i.selectedSizes ||
    (i.sizeBreakdown && typeof i.sizeBreakdown === "object" && Object.keys(i.sizeBreakdown).length > 0) ||
    Number(i.embroiderySetupFee) > 0 ||
    truthy(i.isEmbroidery)
  );
}

/** In-house custom print line item (not SinaLite, not apparel). */
export function isCustomPrintItem(i) {
  if (!i || isApparelItem(i)) return false;
  const pid = String(i.productId || "").trim();
  return Boolean(
    truthy(i.isCustom) ||
    i.sidesPages ||
    i.customPrintSizes ||
    /[^0-9]/.test(pid) ||
    pid.length > 7
  );
}

/** SinaLite wholesale print line item (numeric SinaLite product id). */
export function isSinaliteItem(i) {
  return Boolean(i) && !isApparelItem(i) && !isCustomPrintItem(i) && /^\d+$/.test(String(i.productId || "").trim());
}

/** "sinalite" | "custom_print" | "apparel" */
export function classifyOrderItem(i) {
  if (isApparelItem(i)) return "apparel";
  if (isCustomPrintItem(i)) return "custom_print";
  return "sinalite";
}

/**
 * Which order manager an order belongs to: "apparel", "custom_print" or "print" (SinaLite).
 * Split parts carry their own orderType; older orders are judged by their items.
 */
export function orderKind(order) {
  if (!order) return "print";
  if (order.orderType === "apparel" || order.splitType === "APPAREL") return "apparel";
  if (order.orderType === "custom_print" || order.splitType === "CUSTOM") return "custom_print";
  if (order.orderType === "print" || order.splitType === "SINALITE") return "print";
  const items = Array.isArray(order.items) ? order.items : [];
  if (truthy(order.isApparel) || items.some(isApparelItem)) return "apparel";
  if (truthy(order.isCustom) || items.some(isCustomPrintItem)) return "custom_print";
  return "print";
}

const toCents = (v) => Math.round((parseFloat(v) || 0) * 100);
const money = (c) => (c / 100).toFixed(2);
// A line's charged total: lineTotal (saved at checkout from 2026-12-20, the server's line total)
// or, on older orders, price per piece × quantity.
const itemCents = (i) => {
  const lt = parseFloat(i?.lineTotal);
  return Number.isFinite(lt) && lt >= 0 ? toCents(lt) : toCents((parseFloat(i?.price) || 0) * (parseInt(i?.quantity) || 1));
};
const lineCents = (items) => items.reduce((acc, i) => acc + itemCents(i), 0);

/** Share `total` cents by `weights`; the last part takes the rounding remainder. */
function shareCents(total, weights) {
  const sum = weights.reduce((a, b) => a + b, 0);
  let left = total;
  return weights.map((w, idx) => {
    if (idx === weights.length - 1) return left;
    const part = sum > 0 ? Math.round((total * w) / sum) : Math.round(total / weights.length);
    left -= part;
    return part;
  });
}

const SPLIT_META = {
  SINALITE: { orderType: "print", fulfillmentType: "sinalite", label: "Print" },
  CUSTOM: { orderType: "custom_print", fulfillmentType: "in_house_print", label: "In-house print" },
  APPAREL: { orderType: "apparel", fulfillmentType: "internal_admin", label: "Apparel" },
};

export function splitOrderIfNeeded(rawOrder) {
  const items = rawOrder.items || [];

  const sinaliteItems = items.filter(isSinaliteItem);
  const customPrintItems = items.filter(isCustomPrintItem);
  const apparelItems = items.filter(isApparelItem);
  // Anything that fits no group (should not happen) stays with SinaLite print, as before.
  const leftovers = items.filter((i) => !sinaliteItems.includes(i) && !customPrintItems.includes(i) && !apparelItems.includes(i));

  const groups = [
    { key: "SINALITE", items: [...sinaliteItems, ...leftovers] },
    { key: "CUSTOM", items: customPrintItems },
    { key: "APPAREL", items: apparelItems },
  ].filter((g) => g.items.length > 0);

  // Single-group orders: no split needed
  if (groups.length <= 1) {
    const key = groups[0]?.key || "SINALITE";
    const meta = SPLIT_META[key];
    return [{
      ...rawOrder,
      orderType: meta.orderType,
      fulfillmentType: meta.fulfillmentType,
      shippingMethod: rawOrder.shippingMethod || rawOrder.shippingAddress?.ShipMethod || null,
    }];
  }

  // Multi-group orders: separate fulfillment sub-orders that add up to what was charged.
  const mainId = rawOrder.id;
  const t = rawOrder.totals || {};
  // Each part's products, adding up exactly to the subtotal charged: if the lines don't (a 4-decimal
  // price × a big quantity on an older order), the charged subtotal is shared by them.
  const lineSubtotals = groups.map((g) => lineCents(g.items));
  const chargedSubtotal = t.subtotal !== undefined && t.subtotal !== null && t.subtotal !== "" ? toCents(t.subtotal) : null;
  const subtotals = chargedSubtotal !== null && chargedSubtotal !== lineSubtotals.reduce((a, b) => a + b, 0)
    ? allocateCents(chargedSubtotal, lineSubtotals)
    : lineSubtotals;
  const subtotalSum = subtotals.reduce((a, b) => a + b, 0);

  const discountTotal = Math.min(toCents(t.discount ?? rawOrder.promoCode?.discountAmount ?? 0), subtotalSum);
  const discounts = shareCents(discountTotal, subtotals);
  const discounted = subtotals.map((s, idx) => Math.max(0, s - discounts[idx]));

  // The customer picked one shipping rate. It was quoted for the first group in this order
  // (SinaLite if present, else in-house print, else apparel; see /api/shipping), so that part
  // carries the whole charge and the others ship under the same paid service.
  // In a print + apparel cart the rate includes the apparel's own shipping (shippingApparelSurcharge:
  // in a SinaLite cart priced by address, any amount; lib/shipping-rules.js); that part is the
  // apparel order's shipping. How it was priced (shippingApparel) is copied to every part.
  const shippingTotal = toCents(t.shipping);
  const apparelIdx = groups.findIndex((g) => g.key === "APPAREL");
  const apparelShip = apparelIdx > 0 ? Math.min(toCents(rawOrder.shippingApparelSurcharge), shippingTotal) : 0;
  const shippings = groups.map((_, idx) => (idx === 0 ? shippingTotal - apparelShip : idx === apparelIdx ? apparelShip : 0));
  // A Free Shipping code's waiver, shared the same way (for the shop's own cost estimate only: what
  // the customer paid is totals.shipping). The apparel part's share is what came off its add-on.
  const freePromo = rawOrder.promoCode?.freeShipping ? rawOrder.promoCode : null;
  const waivedTotal = freePromo ? Math.max(0, toCents(freePromo.shippingWaived)) : 0;
  const apparelWaived = waivedTotal && apparelIdx > 0 ? Math.min(waivedTotal, Math.max(0, toCents(freePromo.apparelSurchargeBeforeWaiver) - toCents(rawOrder.shippingApparelSurcharge))) : 0;
  const waivers = groups.map((_, idx) => (!waivedTotal ? 0 : idx === 0 ? waivedTotal - apparelWaived : idx === apparelIdx ? apparelWaived : 0));

  // Tax: share the tax actually charged, by each part's taxable amount. Orders with a per-province
  // taxBreakdown (2026-12-20 on) share every tax line (GST / PST / QST / HST and its federal part)
  // by largest remainder, so each part has its own breakdown and the parts add up to the parent
  // line by line. Older orders (one flat tax amount) are shared as before.
  const taxBase = discounted.map((d, idx) => d + shippings[idx]);
  const partBreakdowns = isTaxBreakdown(rawOrder.taxBreakdown) ? allocateTaxBreakdown(rawOrder.taxBreakdown, taxBase) : null;
  const taxTotal = t.tax !== undefined ? toCents(t.tax) : null;
  const taxes = partBreakdowns
    ? partBreakdowns.map((b) => toCents(b.total))
    : (taxTotal !== null ? shareCents(taxTotal, taxBase) : taxBase.map(() => 0));

  const ids = groups.map((g) => `${mainId}-${g.key}`);
  const paidMethod = rawOrder.shippingMethod || rawOrder.shippingAddress?.ShipMethod || null;

  return groups.map((g, idx) => {
    const meta = SPLIT_META[g.key];
    const carriesShipping = idx === 0;
    const part = {
      ...rawOrder,
      id: ids[idx],
      parentOrderId: mainId,
      isSplitOrder: true,
      splitType: g.key,
      splitSiblingIds: ids.filter((x) => x !== ids[idx]),
      splitParts: groups.map((x, j) => ({ id: ids[j], splitType: x.key, label: SPLIT_META[x.key].label })),
      orderType: meta.orderType,
      fulfillmentType: meta.fulfillmentType,
      items: g.items,
      shippingMethod: paidMethod,
      shippingPaidOn: idx === 0 ? null : ids[0],
      totals: {
        subtotal: money(subtotals[idx]),
        discount: money(discounts[idx]),
        discountedSubtotal: money(discounted[idx]),
        shipping: money(shippings[idx]),
        ...(waivers[idx] > 0 ? { shippingWaived: money(waivers[idx]) } : {}),
        tax: money(taxes[idx]),
        grandTotal: money(discounted[idx] + shippings[idx] + taxes[idx]),
      },
      // The whole order as the customer paid it, for reference on every part.
      parentTotals: { ...t },
    };
    if (partBreakdowns) {
      // This part's share of each tax line; the whole order's breakdown is kept beside it.
      part.taxBreakdown = partBreakdowns[idx];
      part.parentTaxBreakdown = rawOrder.taxBreakdown;
    }
    if (!carriesShipping) {
      // The shipping class belongs to the part it was quoted for.
      part.shippingClassId = null;
      part.shippingClassType = null;
    }
    if (g.key === "APPAREL") part.status = "pending_apparel_fulfillment";
    return part;
  });
}
