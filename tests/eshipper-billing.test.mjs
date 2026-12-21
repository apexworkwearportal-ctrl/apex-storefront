// node --test tests/eshipper-billing.test.mjs   (pure logic; eShipper is stood in for, never called)
// The Residential / Business switch on the label card, and eShipper billing adjustments.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  adjustmentOf, applyBillingCheck, billedFromReply, billingCheckDue, buildShipRequest, checkServiceChoice, cleanBoxes, cleanResidential,
  latestShipmentCost, manualCheckRefusal, MAX_BILLING_FAILURES, newTestShipment, noteBillingFailure, shipmentForPage, newUnknownShipment, parseShipReply, quoteRequestFromShip, shipmentDetailsCall,
  shipRequestHash, shipToOf, signLabelQuote,
} from "../lib/eshipper-shipments.js";
import { shippingCostFor } from "../lib/order-profit.js";
import { STORE_ADDRESS } from "../lib/store-address.js";

const ORDER = {
  id: "o1",
  shippingAddress: { ShipFName: "Jane", ShipLName: "Doe", ShipCompany: "Acme Ltd", ShipAddr: "100 Main St", ShipCity: "Ottawa", ShipState: "ON", ShipZip: "K1A 0B1", ShipCountry: "CA", ShipPhone: "6135550100" },
};
const PICKUP = { date: "2026-12-17", readyTime: "12:00", closeTime: "17:00", location: "Shipping", instructions: "" };
const req = (residential, serviceId = "77") => buildShipRequest({
  from: STORE_ADDRESS, to: shipToOf(ORDER), boxes: cleanBoxes([{ count: 1, lengthIn: 12, widthIn: 9, heightIn: 9, weightLb: 5 }]).boxes,
  pickup: PICKUP, serviceId, reference: "AWM-1", storeEmail: "shop@example.com", ...(residential === undefined ? {} : { residential }),
});

// ── Residential / Business ───────────────────────────────────────────────────────────────────
test("residential switch: residential by default (even with a company), business only when asked", () => {
  assert.equal(cleanResidential(undefined), true);
  assert.equal(cleanResidential(null), true);
  assert.equal(cleanResidential("yes"), true);
  assert.equal(cleanResidential(true), true);
  assert.equal(cleanResidential(false), false);
  assert.equal(cleanResidential("false"), false);
  assert.equal(cleanResidential("business"), false);
  assert.equal(req().to.residential, true, "a company on the order no longer makes it business");
  assert.equal(req(false).to.residential, false);
  assert.equal(req(true).from.residential, false, "the store is a business address");
});

test("residential flows into the price check body and the label body alike", () => {
  for (const r of [true, false]) {
    const ship = req(r);
    assert.equal(quoteRequestFromShip(ship).to.residential, r, "quote uses the same value");
    assert.equal(ship.to.residential, r, "label uses the same value");
  }
  assert.notEqual(shipRequestHash(req(true)), shipRequestHash(req(false)), "the request fingerprint covers it");
});

test("signed price note: a label can't be made with a setting other than the one priced", () => {
  const secret = "s";
  const now = Date.parse("2026-12-16T15:00:00Z");
  const hashRes = shipRequestHash(req(true));
  const token = signLabelQuote({ hash: hashRes, serviceId: "77", residential: true, charge: 20 }, secret, now);
  assert.ok(checkServiceChoice({ token, serviceId: "77", hash: hashRes, secret, residential: true, now }).choice);
  // Switched to Business after the price check: the note says residential → refused.
  assert.match(checkServiceChoice({ token, serviceId: "77", hash: hashRes, secret, residential: false, now }).error, /Residential \/ Business changed/);
  // Even if the note were checked without the flag, the request built as Business has another hash.
  assert.match(checkServiceChoice({ token, serviceId: "77", hash: shipRequestHash(req(false)), secret, now }).error, /changed/);
  // A note without the flag (made before this change) is refused when the flag is sent.
  const old = signLabelQuote({ hash: hashRes, serviceId: "77", charge: 20 }, secret, now);
  assert.match(checkServiceChoice({ token: old, serviceId: "77", hash: hashRes, secret, residential: true, now }).error, /changed/);
  // A business note for a business label is fine.
  const hashBiz = shipRequestHash(req(false));
  const biz = signLabelQuote({ hash: hashBiz, serviceId: "77", residential: false, charge: 18 }, secret, now);
  assert.equal(checkServiceChoice({ token: biz, serviceId: "77", hash: hashBiz, secret, residential: false, now }).choice.charge, 18);
});

test("the choice is kept on every shipment record (real, test, unknown)", () => {
  const ship = req(false);
  assert.equal(parseShipReply({ order: { orderId: "1" }, quote: { totalCharge: 10 } }, { request: ship }).shipment.residential, false);
  assert.equal(newTestShipment({ request: req(true) }).residential, true);
  assert.equal(newUnknownShipment({ request: ship }).residential, false);
});

// ── Billing adjustments ──────────────────────────────────────────────────────────────────────
const NOW = new Date("2026-12-18T12:00:00Z");
const CREATED = parseShipReply({
  order: { orderId: "987654" }, trackingNumber: "PUR1",
  quote: { baseCharge: 18, fuelSurcharge: 2.45, surcharges: [{ name: "Residential", amount: 3 }], taxes: [{ name: "HST", amount: 3.05 }], totalCharge: 23.45, totalChargedAmount: 26.5, currency: "CAD" },
}, { now: new Date("2026-12-01T15:00:00Z"), request: req(true) }).shipment;

test("the quote breakdown at creation is kept (what adjustments are compared with)", () => {
  assert.deepEqual(CREATED.quoted, {
    baseCharge: 18, fuelSurcharge: 2.45, surcharges: [{ name: "Residential", amount: 3 }], taxes: [{ name: "HST", amount: 3.05 }],
    totalCharge: 23.45, totalChargedAmount: 26.5, currency: "CAD",
  });
});

const BILLED_MORE = {
  order: { orderId: "987654" },
  quote: { totalCharge: 23.45, totalChargedAmount: 26.5, currency: "CAD" },
  billing: { invoices: [{ invoiceNumber: "INV-1", total: "35.03", charges: [
    { charge: "Freight", amount: "18.00", adjustmentReasons: "" },
    { charge: "Fuel", amount: "2.45" },
    { charge: "Residential", amount: "3.00" },
    { charge: "Weight correction", amount: "7.50", adjustmentReasons: "Reweigh: 5 lb declared, 9 lb measured" },
    { charge: "HST", amount: "4.08" },
  ] }] },
};

test("billedFromReply: invoices, amounts from strings, tax lines, adjustment reasons", () => {
  const b = billedFromReply(BILLED_MORE);
  assert.equal(b.invoices.length, 1);
  assert.equal(b.invoices[0].charges[3].amount, 7.5);
  assert.equal(b.billedTotal, 35.03);
  assert.equal(b.taxIncluded, true);
  assert.equal(b.billedBeforeTax, 30.95);
  assert.deepEqual(b.adjustments, [{ name: "Weight correction", amount: 7.5, reason: "Reweigh: 5 lb declared, 9 lb measured", invoiceNumber: "INV-1" }]);
  // Nothing invoiced yet.
  const none = billedFromReply({ quote: { totalCharge: 23.45 }, billing: null });
  assert.equal(none.billedTotal, null);
  assert.deepEqual(none.invoices, []);
  // An invoice without a total adds its charges up.
  assert.equal(billedFromReply({ billing: { invoices: [{ charges: [{ charge: "Freight", amount: "10.10" }, { charge: "Fuel", amount: 1.2 }] }] } }).billedTotal, 11.3);
});

test("applyBillingCheck + adjustmentOf: billed more, billed less, no change, before tax", () => {
  const more = applyBillingCheck(CREATED, BILLED_MORE, { now: NOW, by: "owner" });
  assert.equal(more.billing.difference, 7.5, "30.95 billed before tax − 23.45 charged before tax");
  assert.equal(more.billing.hasAdjustment, true);
  assert.equal(more.billingHistory.length, 1);
  const adjMore = adjustmentOf(more);
  assert.deepEqual({ original: adjMore.original, billed: adjMore.billed, difference: adjMore.difference, needsReview: adjMore.needsReview, hasAdjustment: adjMore.hasAdjustment }, { original: 23.45, billed: 30.95, difference: 7.5, needsReview: false, hasAdjustment: true });
  assert.equal(adjMore.basis, "tax lines left out");
  assert.deepEqual(latestShipmentCost(more), { cost: 30.95, billed: true });

  const lessReply = { billing: { invoices: [{ invoiceNumber: "INV-2", total: 21, charges: [{ charge: "Freight", amount: "21.00", adjustmentReasons: "Address correction refund" }] }] } };
  const less = applyBillingCheck(more, lessReply, { now: new Date("2026-12-20T12:00:00Z") });
  assert.equal(less.billing.difference, -2.45);
  assert.equal(less.billingHistory.length, 2, "a change of the billed amount is added to the history");
  assert.equal(less.billing.firstBilledAt, more.billing.firstBilledAt);

  const same = applyBillingCheck(CREATED, { billing: { invoices: [{ total: 23.45, charges: [{ charge: "Freight", amount: "23.45" }] }] } }, { now: NOW });
  assert.equal(same.billing.difference, 0);
  assert.equal(same.billing.hasAdjustment, false);
  assert.deepEqual(latestShipmentCost(same), { cost: 23.45, billed: true });

  // A bare invoice total that equals the with-tax charge exactly: the tax at creation is taken off.
  const withTax = applyBillingCheck(CREATED, { billing: { invoices: [{ total: 26.5, charges: [] }] } }, { now: NOW });
  assert.equal(adjustmentOf(withTax).billed, 23.45);
  assert.equal(adjustmentOf(withTax).needsReview, false);
  assert.equal(withTax.billing.difference, 0);
  assert.deepEqual(latestShipmentCost(withTax), { cost: 23.45, billed: true });

  // Not invoiced yet: no adjustment, the profit keeps the charge at creation.
  const pending = applyBillingCheck(CREATED, { quote: { totalCharge: 23.45 } }, { now: NOW });
  assert.equal(adjustmentOf(pending), null);
  assert.deepEqual(latestShipmentCost(pending), { cost: 23.45, billed: false });
  assert.equal(pending.billingHistory, undefined);

  // eShipper doesn't know the shipment.
  const gone = applyBillingCheck(CREATED, { notFound: true }, { now: NOW });
  assert.equal(gone.billing.notFound, true);
});

const C20 = { ...CREATED, charged: { totalCharge: 20, totalChargedAmount: 22.6, currency: "CAD" } };
const inv = (...invoices) => ({ billing: { invoices } });

test("adjustments: a before-tax invoice that went up is an increase, never read as a with-tax refund", () => {
  // Charged 20.00 before tax (22.60 with tax); invoiced 22.00 = Freight 20 + Reweigh 2, no tax lines.
  const s = applyBillingCheck(C20, inv({ invoiceNumber: "A", total: "22.00", charges: [{ charge: "Freight", amount: "20.00" }, { charge: "Reweigh", amount: "2.00", adjustmentReasons: "Weight corrected" }] }), { now: NOW });
  const adj = adjustmentOf(s);
  assert.equal(adj.billed, 22);
  assert.equal(adj.difference, 2, "+$2.00, not -$0.60");
  assert.equal(adj.needsReview, false);
  assert.deepEqual(latestShipmentCost(s), { cost: 22, billed: true });
  // Lines that add up to less than the total: the tax wasn't listed, the lines are the before-tax amount.
  const taxed = adjustmentOf(applyBillingCheck(C20, inv({ total: "24.86", charges: [{ charge: "Freight", amount: "20.00" }, { charge: "Reweigh", amount: "2.00", adjustmentReasons: "Weight" }] }), { now: NOW }));
  assert.equal(taxed.billed, 22);
  assert.equal(taxed.difference, 2);
  // A bare total that matches neither charge: shown, but marked for review with both readings; the profit keeps the charge.
  const bare = applyBillingCheck(C20, inv({ total: "22.00" }), { now: NOW });
  const b = adjustmentOf(bare);
  assert.equal(b.needsReview, true);
  assert.equal(b.difference, 2);
  assert.equal(b.differenceIfTaxIncluded, -0.6);
  assert.equal(bare.billing.needsReview, true);
  assert.deepEqual(latestShipmentCost(bare), { cost: 20, billed: false, needsReview: true });
});

test("adjustments: an adjustment-only invoice is added on top; a restated or implausible amount needs review", () => {
  // Only a "Reweigh 3.00" invoice: a change of +3.00 on the 20.00 charge, not a 3.00 shipping cost.
  const only = applyBillingCheck(C20, inv({ invoiceNumber: "ADJ", total: 3, charges: [{ charge: "Reweigh", amount: "3.00", adjustmentReasons: "Weight" }] }), { now: NOW });
  assert.equal(adjustmentOf(only).billed, 23);
  assert.equal(adjustmentOf(only).difference, 3);
  assert.deepEqual(latestShipmentCost(only), { cost: 23, billed: true });
  // The first invoice plus a later adjustment invoice.
  const two = adjustmentOf(applyBillingCheck(C20, inv(
    { invoiceNumber: "A", total: 20, charges: [{ charge: "Freight", amount: "20.00" }] },
    { invoiceNumber: "B", total: 1.5, charges: [{ charge: "Address correction", amount: "1.50", adjustmentReasons: "Wrong postal code" }] },
  ), { now: NOW }));
  assert.equal(two.billed, 21.5);
  assert.equal(two.needsReview, false);
  // A second full invoice (the price restated): not doubled into the profit, marked for review.
  const restated = applyBillingCheck(C20, inv(
    { invoiceNumber: "A", total: 20, charges: [{ charge: "Freight", amount: "20.00" }] },
    { invoiceNumber: "B", total: 22, charges: [{ charge: "Freight", amount: "22.00" }] },
  ), { now: NOW });
  assert.equal(adjustmentOf(restated).needsReview, true);
  assert.deepEqual(latestShipmentCost(restated), { cost: 20, billed: false, needsReview: true });
  // Over twice the charge at creation: marked for review.
  const big = applyBillingCheck(C20, inv({ total: 55, charges: [{ charge: "Freight", amount: "55.00" }] }), { now: NOW });
  assert.equal(adjustmentOf(big).needsReview, true);
  assert.equal(latestShipmentCost(big).cost, 20);
});

test("adjustments: invoices missing on a later look keep the earlier billed amount; cancelled labels; failures", () => {
  const first = applyBillingCheck(C20, inv({ total: 22, charges: [{ charge: "Freight", amount: "20" }, { charge: "Reweigh", amount: "2", adjustmentReasons: "W" }] }), { now: NOW });
  const later = applyBillingCheck(first, { billing: { invoices: [] } }, { now: new Date("2026-12-25T00:00:00Z") });
  assert.equal(later.billing.billedTotal, 22);
  assert.equal(later.billing.invoicesMissingAt, "2026-12-25T00:00:00.000Z");
  assert.equal(latestShipmentCost(later).cost, 22);
  assert.equal(later.billingHistory.length, 1, "no history entry for a missing answer");

  // A cancelled label: looked at on days 7 and 30; anything billed counts as extra (and in the profit).
  const cancelled = { ...C20, status: "cancelled", createdAt: "2026-12-01T15:00:00Z" };
  assert.equal(billingCheckDue(cancelled, new Date("2026-12-05T00:00:00Z")), false);
  assert.equal(billingCheckDue(cancelled, new Date("2026-12-08T16:00:00Z")), true);
  assert.equal(latestShipmentCost(cancelled), null, "not billed: nothing to count");
  const fee = applyBillingCheck(cancelled, inv({ total: 4, charges: [{ charge: "Cancellation fee", amount: "4.00" }] }), { now: NOW });
  assert.equal(adjustmentOf(fee).difference, 4);
  assert.deepEqual(latestShipmentCost(fee), { cost: 4, billed: true });

  // A failed look-up counts for the button's limit, and the daily job gives up after a few in a row.
  const made = { ...C20, createdAt: "2026-12-01T15:00:00Z" };
  const failed = noteBillingFailure(made, "eShipper timed out", { now: NOW });
  assert.equal(failed.billing.failures, 1);
  assert.match(manualCheckRefusal(failed, new Date(NOW.getTime() + 60_000)), /moment ago/);
  assert.equal(manualCheckRefusal(failed, new Date(NOW.getTime() + 6 * 60_000)), null);
  let s = made;
  for (let i = 0; i < MAX_BILLING_FAILURES; i++) s = noteBillingFailure(s, "x", { now: NOW });
  assert.equal(billingCheckDue(s, new Date("2026-12-10T00:00:00Z")), false);
  assert.equal(applyBillingCheck(s, inv({ total: 20 }), { now: NOW }).billing.failures, 0, "a success starts again");
});

test("shipmentForPage: with the cost switch off no shop cost reaches the page", () => {
  const s = applyBillingCheck({ ...C20, quoted: { totalCharge: 20 } }, inv({ total: 22, charges: [{ charge: "Freight", amount: "20" }, { charge: "Reweigh", amount: "2", adjustmentReasons: "Weight corrected" }] }), { now: NOW });
  const on = shipmentForPage(s, { showCosts: true });
  assert.equal(on.billingCompare.difference, 2);
  const off = shipmentForPage(s, { showCosts: false });
  const text = JSON.stringify(off);
  assert.equal(off.costsHidden, true);
  for (const k of ["charged", "quoted", "billingHistory", "billingCompare"]) assert.equal(k in off, false, k);
  assert.ok(!/"(billedTotal|billedBeforeTax|difference|totalCharge|amount)"/.test(text), text);
  assert.deepEqual(off.billing, { checkedAt: NOW.toISOString(), notFound: false, invoiced: true, hasAdjustment: true, needsReview: false, reasons: ["Reweigh: Weight corrected"] });
  assert.equal(off.trackingNumber, s.trackingNumber);
});

test("profit: shipping cost uses the latest billed amount when known", () => {
  const r = shippingCostFor({ classType: "eshipper", charged: 25, labelCharges: [30.95], labelsBilled: 1 });
  assert.equal(r.cost, 30.95);
  assert.match(r.source, /billed amount, after adjustments/);
  assert.match(shippingCostFor({ classType: "eshipper", charged: 25, labelCharges: [23.45] }).source, /label charge/);
});

test("when to check: on the check days only, never test / cancelled labels; the button is rate-limited", () => {
  const made = { ...CREATED, createdAt: "2026-12-01T15:00:00Z" };
  assert.equal(billingCheckDue(made, new Date("2026-12-03T15:00:00Z")), false, "day 2: too early");
  assert.equal(billingCheckDue(made, new Date("2026-12-04T15:00:01Z")), true, "day 3");
  const checked = { ...made, billing: { checkedAt: "2026-12-04T16:00:00Z" } };
  assert.equal(billingCheckDue(checked, new Date("2026-12-06T15:00:00Z")), false, "checked since day 3");
  assert.equal(billingCheckDue(checked, new Date("2026-12-08T15:00:01Z")), true, "day 7");
  const late = { ...made, billing: { checkedAt: "2027-02-01T00:00:00Z" } };
  assert.equal(billingCheckDue(late, new Date("2027-06-01T00:00:00Z")), false, "after day 60: stops");
  assert.equal(billingCheckDue({ ...made, testMode: true }, new Date("2026-12-10T00:00:00Z")), false);
  assert.equal(billingCheckDue({ ...made, status: "cancelled" }, new Date("2026-12-05T00:00:00Z")), false, "cancelled: not before day 7");
  assert.equal(manualCheckRefusal(made, NOW), null);
  assert.match(manualCheckRefusal({ ...made, billing: { checkedAt: new Date(NOW.getTime() - 60_000).toISOString() } }, NOW), /moment ago/);
  assert.match(manualCheckRefusal({ ...made, testMode: true }, NOW), /test label/);
  assert.match(manualCheckRefusal(null, NOW), /no eShipper label/);
});

// ── The read-only call ───────────────────────────────────────────────────────────────────────
function fakeFetch(status, body, seen = []) {
  return async (url, init) => {
    seen.push({ url, init });
    const text = typeof body === "string" ? body : JSON.stringify(body);
    return { status, text: async () => text, arrayBuffer: async () => Buffer.from(text) };
  };
}

test("shipmentDetailsCall: a GET only; 400 'not found' codes and 404 mean not found", async () => {
  const seen = [];
  const data = await shipmentDetailsCall(fakeFetch(200, BILLED_MORE, seen), "tok", "987654");
  assert.equal(data.billing.invoices[0].invoiceNumber, "INV-1");
  assert.equal(seen[0].init.method, "GET");
  assert.equal(seen[0].init.body, undefined);
  assert.equal(seen[0].url, "https://ww2.eshipper.com/api/v2/ship/987654");
  assert.equal(seen[0].init.headers.Authorization, "Bearer tok");
  assert.deepEqual(await shipmentDetailsCall(fakeFetch(400, { status: 400, title: "Warn", code: "ERR_SHIPPING_ORDER_NOT_FOUND" }), "tok", "1"), { notFound: true });
  assert.deepEqual(await shipmentDetailsCall(fakeFetch(404, ""), "tok", "1"), { notFound: true });
  await assert.rejects(shipmentDetailsCall(fakeFetch(400, { message: "bad" }), "tok", "1"), /bad/);
  await assert.rejects(shipmentDetailsCall(fakeFetch(500, ""), "tok", "1"), /HTTP 500/);
  await assert.rejects(shipmentDetailsCall(fakeFetch(200, {}), "tok", "../x"), /isn't an eShipper order number/);
});
