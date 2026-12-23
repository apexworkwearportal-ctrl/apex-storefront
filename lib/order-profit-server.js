// Staff-only order profit, server side: the record saved at checkout, and the estimate for an order
// that has none (older orders, or orders placed on this computer). Maths: lib/order-profit.js.
// Admin only: never call this from a route customers can reach.
import { estimateItemCharge, estimateItemProfit } from "@/lib/checkout-pricing";
import { orderChargeBreakdown } from "@/lib/charge-breakdown";
import { orderProfit, shippingCostFor, STRIPE_FEE_NOTE, stripeFeeEstimate } from "@/lib/order-profit";
import { getShippingZones } from "@/lib/shipping-zones-store";
import { latestShipmentCost } from "@/lib/eshipper-shipments";
import { readOrderCosts } from "@/lib/order-costs-store";
import { orderKind } from "@/lib/order-splitter";

const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
const money = (v) => parseFloat(v) || 0;

/** A line key, to find a checkout's line again in one part of a split order. */
export const lineKey = (item, total) => `${String(item?.productId ?? "")}|${parseInt(item?.quantity, 10) || 0}|${round2(total).toFixed(2)}`;

/**
 * What real labels bought for this order cost (test labels left out), before tax: the latest amount
 * eShipper billed when it has invoiced them and the invoice reads clearly (billing adjustments
 * included), else the charge when the label was made. A cancelled label counts only what eShipper
 * billed for it anyway (latestShipmentCost). { amounts, billed (how many are billed amounts) }.
 */
function labelCharges(order) {
  const costs = (Array.isArray(order?.eshipperShipments) ? order.eshipperShipments : [])
    .filter((s) => s && !s.testMode && (s.status === "created" || s.status === "cancelled"))
    .map((s) => latestShipmentCost(s))
    .filter((c) => c && Number.isFinite(c.cost));
  return { amounts: costs.map((c) => c.cost), billed: costs.filter((c) => c.billed).length };
}

/** Card fee for this order: none for test checkouts; a split part pays its share of the checkout's fee. */
function cardFeeFor(order) {
  if (order?.paymentMethod === "mock_stripe") return { cardFee: 0, cardFeeNote: "test checkout: no card payment" };
  return { cardFee: cardFeeAmount(order), cardFeeNote: STRIPE_FEE_NOTE };
}

function cardFeeAmount(order) {
  const part = money(order?.totals?.grandTotal);
  if (order?.isSplitOrder && order.parentTotals) {
    const whole = money(order.parentTotals.grandTotal);
    return whole > 0 ? round2(stripeFeeEstimate(whole) * (part / whole)) : 0;
  }
  return stripeFeeEstimate(part);
}

/**
 * Orders placed before the shipping class was saved (no shippingClassType at all) and not split:
 * work the class out from the method and what was ordered. Pickup by its method; an eShipper class
 * id; otherwise print (SinaLite) orders paid SinaLite's rate, and apparel / in-house print orders
 * paid one of our shipping classes. A split part with the field set to null is left alone.
 */
export function inferShippingClass(order) {
  if (!order || order.shippingClassType !== undefined || order.isSplitOrder) return null;
  const method = String(order.shippingMethod || order.shippingAddress?.ShipMethod || "");
  if (order.fulfillmentMethod === "pickup" || /pick\s*-?\s*up/i.test(method)) return "pickup";
  if (/^eshipper-/.test(String(order.shippingClassId || ""))) return "eshipper";
  const kind = orderKind(order);
  return kind === "print" ? "sinalite" : kind;
}

function shippingFor(order, zones) {
  const t = order?.totals || {};
  // A split part that didn't carry the rate (shippingPaidOn set, no class of its own) but was
  // charged shipping holds the apparel add-on of the print + apparel rate (lib/order-splitter.js).
  const labels = labelCharges(order);
  const apparelAddon = Boolean(order?.isSplitOrder && order.shippingPaidOn && !order.shippingClassType && (money(t.shipping) > 0 || money(t.shippingWaived) > 0));
  const inferred = !order?.shippingClassType && !apparelAddon && !order?.isPickup ? inferShippingClass(order) : null;
  // A Free Shipping code took shipping off what the customer paid, not off what the shipping costs us:
  // the estimate below goes by the rate before the code (whole orders; a split part by its share,
  // totals.shippingWaived, from lib/order-splitter.js).
  const waived = order?.isSplitOrder ? money(t.shippingWaived) : order?.promoCode?.freeShipping ? money(order.promoCode.shippingWaived) : 0;
  const surchargeBefore = order?.promoCode?.freeShipping && order.promoCode.apparelSurchargeBeforeWaiver !== undefined ? money(order.promoCode.apparelSurchargeBeforeWaiver) : money(order?.shippingApparelSurcharge);
  const r = shippingCostFor({
    classType: order?.shippingClassType || (order?.isPickup ? "pickup" : apparelAddon ? "apparel_addon" : inferred),
    inferred: Boolean(inferred),
    // Staff changed the shipping in admin and entered what it really cost (update-shipping route).
    recordedCost: order?.shippingModifiedByAdmin && order.actualShippingCost !== undefined ? money(order.actualShippingCost) : null,
    isPickup: Boolean(order?.isPickup) || order?.fulfillmentMethod === "pickup",
    charged: money(t.shipping) + waived,
    apparelSurcharge: order?.isSplitOrder ? 0 : surchargeBefore,
    // How a SinaLite cart's apparel was priced (checkout, shippingApparel); none on older orders.
    apparelSource: order?.shippingApparel?.source || null,
    markupPercent: zones.markupPercent,
    localCourierCost: zones.localCourierCost,
    labelCharges: labels.amounts,
    labelsBilled: labels.billed,
  });
  return { charged: money(t.shipping), ...r };
}

/**
 * Profit for one order (or one part of a split order):
 *   { source: "checkout" | "estimate", computedAt, profit (orderProfit result) }
 * "checkout": the costs recorded when the order was placed. "estimate": today's costs and settings.
 */
export async function profitForOrder(order) {
  const zones = await getShippingZones();
  const items = Array.isArray(order?.items) ? order.items : [];
  const record = await readOrderCosts(order).catch(() => null);

  let lines = null;
  let source = "estimate";
  if (record && Array.isArray(record.lines) && Array.isArray(record.lineKeys)) {
    // The checkout's lines for this order's items (a split part has only some of them).
    const pool = record.lines.map((l, i) => ({ l, key: record.lineKeys[i], used: false }));
    const found = items.map((it) => {
      const key = lineKey(it, money(it.price) * (parseInt(it.quantity, 10) || 0));
      const hit = pool.find((p) => !p.used && p.key === key);
      if (hit) hit.used = true;
      return hit ? hit.l : null;
    });
    if (found.length && found.every(Boolean)) {
      lines = found;
      source = "checkout";
    }
  }
  if (!lines) lines = await Promise.all(items.map((it) => estimateItemProfit(it)));

  const t = order?.totals || {};
  const shipping = shippingFor(order, source === "checkout" && record?.zones ? { ...zones, ...record.zones } : zones);
  return {
    source,
    computedAt: source === "checkout" ? record.savedAt || null : new Date().toISOString(),
    profit: orderProfit({ lines, discount: money(t.discount), shipping, tax: money(t.tax), ...cardFeeFor(order) }),
  };
}

/**
 * "What the customer was charged" for one order (or one part of a split order), always shown on the
 * admin order page whatever the cost & profit switch says (sell prices only, no costs):
 *   { source: "checkout" | "estimate", breakdown (orderChargeBreakdown result) }
 * "checkout": the split saved when the order was placed. Otherwise each line is worked out again
 * (estimateItemCharge) and marked estimated.
 */
export async function chargesForOrder(order) {
  const items = Array.isArray(order?.items) ? order.items : [];
  const record = await readOrderCosts(order).catch(() => null);
  let lines = null;
  if (record && Array.isArray(record.chargeLines) && Array.isArray(record.lineKeys) && record.chargeLines.length === record.lineKeys.length) {
    const pool = record.chargeLines.map((l, i) => ({ l, key: record.lineKeys[i], used: false }));
    const found = items.map((it) => {
      const key = lineKey(it, money(it.price) * (parseInt(it.quantity, 10) || 0));
      const hit = pool.find((p) => !p.used && p.key === key);
      if (hit) hit.used = true;
      return hit ? hit.l : null;
    });
    if (found.length && found.every(Boolean)) lines = found;
  }
  const source = lines ? "checkout" : "estimate";
  if (!lines) lines = await Promise.all(items.map((it) => estimateItemCharge(it)));
  return { source, breakdown: orderChargeBreakdown({ lines, totals: order?.totals || {} }) };
}

/**
 * The record saved at checkout (lib/order-costs-store.js): the priced lines, their keys, and the
 * shipping settings used, plus the whole checkout's profit for reference.
 */
export async function checkoutProfitRecord({ priced, order, paidByCard }) {
  const zones = await getShippingZones();
  const lines = priced.profitLines || [];
  const lineKeys = priced.items.map((it) => lineKey(it, money(it.price) * (parseInt(it.quantity, 10) || 0)));
  const t = order.totals || {};
  const shipping = shippingFor({ ...order, isSplitOrder: false }, zones);
  return {
    lines,
    lineKeys,
    // What the customer was charged per line, split up (lib/charge-breakdown.js), same order as lines.
    chargeLines: Array.isArray(priced.chargeLines) ? priced.chargeLines : [],
    zones: { markupPercent: zones.markupPercent, localCourierCost: zones.localCourierCost },
    profit: orderProfit({ lines, discount: money(t.discount), shipping, tax: money(t.tax), cardFee: paidByCard ? stripeFeeEstimate(money(t.grandTotal)) : 0, cardFeeNote: paidByCard ? STRIPE_FEE_NOTE : "test checkout: no card payment" }),
  };
}
