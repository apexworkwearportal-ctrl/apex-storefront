// Staff-only order profit, server side: the record saved at checkout, and the estimate for an order
// that has none (older orders, or orders placed on this computer). Maths: lib/order-profit.js.
// Admin only: never call this from a route customers can reach.
import { estimateItemProfit } from "@/lib/checkout-pricing";
import { orderProfit, shippingCostFor, STRIPE_FEE_NOTE, stripeFeeEstimate } from "@/lib/order-profit";
import { getShippingZones } from "@/lib/shipping-zones-store";
import { readOrderCosts } from "@/lib/order-costs-store";

const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
const money = (v) => parseFloat(v) || 0;

/** A line key, to find a checkout's line again in one part of a split order. */
export const lineKey = (item, total) => `${String(item?.productId ?? "")}|${parseInt(item?.quantity, 10) || 0}|${round2(total).toFixed(2)}`;

/** eShipper's charge for real labels bought for this order (test labels and cancelled ones left out). */
function labelCharges(order) {
  return (Array.isArray(order?.eshipperShipments) ? order.eshipperShipments : [])
    .filter((s) => s && !s.testMode && s.status === "created" && Number.isFinite(Number(s.charged?.totalCharge)))
    .map((s) => Number(s.charged.totalCharge));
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

function shippingFor(order, zones) {
  const t = order?.totals || {};
  // A split part that didn't carry the rate (shippingPaidOn set, no class of its own) but was
  // charged shipping holds the apparel add-on of the print + apparel rate (lib/order-splitter.js).
  const apparelAddon = Boolean(order?.isSplitOrder && order.shippingPaidOn && !order.shippingClassType && money(t.shipping) > 0);
  const r = shippingCostFor({
    classType: order?.shippingClassType || (order?.isPickup ? "pickup" : apparelAddon ? "apparel_addon" : null),
    isPickup: Boolean(order?.isPickup) || order?.fulfillmentMethod === "pickup",
    charged: money(t.shipping),
    apparelSurcharge: order?.isSplitOrder ? 0 : money(order?.shippingApparelSurcharge),
    markupPercent: zones.markupPercent,
    localCourierCost: zones.localCourierCost,
    labelCharges: labelCharges(order),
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
    zones: { markupPercent: zones.markupPercent, localCourierCost: zones.localCourierCost },
    profit: orderProfit({ lines, discount: money(t.discount), shipping, tax: money(t.tax), cardFee: paidByCard ? stripeFeeEstimate(money(t.grandTotal)) : 0, cardFeeNote: paidByCard ? STRIPE_FEE_NOTE : "test checkout: no card payment" }),
  };
}
