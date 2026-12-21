// node --test tests/checkout-guards.test.mjs   (regression tests for the tax + tracking review of
// 2026-12-20: postal code vs province, tax lines the cart showed, resuming old checkouts, split
// orders adding up to the amount charged, the thank-you page's waiting, Stripe's payment time and
// the staff check in the Ads decision, tracking_test on redirects; pure, no database)
import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import {
  DEFAULT_TAX_SETTINGS, TAX_MESSAGES, checkoutTotals, normalizePostalCode, provincesForPostalCode, resolveTaxSettings,
  resumeTaxProblem, taxDestination, taxLinesFor, taxLinesSignature, toCents,
} from "../lib/tax.js";
import { splitOrderIfNeeded } from "../lib/order-splitter.js";
import { stripeLineItemsFor, stripeLineItemsTotalCents } from "../lib/checkout-stripe-lines.js";
import { CONFIRM_MAX_WAIT_MS, confirmDelayMs, nextConfirmStep } from "../lib/confirm-polling.js";
import { adsConfig, decideAdConversion } from "../lib/ad-conversion.js";
import { isAdParam, withAdParams } from "../lib/ad-params.js";
import { trackingBootScript } from "../lib/tracking-boot.js";

// ------------------------------------------------------------------------------------------------
// Postal code must belong to the province

test("postal codes: format and the province of each first letter", () => {
  assert.equal(normalizePostalCode("m5v 1a1"), "M5V1A1");
  assert.equal(normalizePostalCode("M5V-1A1"), "M5V1A1");
  for (const bad of ["", "90210", "M5V", "D1A 1A1", "W1A 1A1", "M5V 1A", "M5V1A1X"]) assert.equal(normalizePostalCode(bad), null, bad);
  const want = { A: "NL", B: "NS", C: "PE", E: "NB", G: "QC", H: "QC", J: "QC", K: "ON", L: "ON", M: "ON", N: "ON", P: "ON", R: "MB", S: "SK", T: "AB", V: "BC", Y: "YT" };
  for (const [letter, prov] of Object.entries(want)) assert.deepEqual(provincesForPostalCode(`${letter}1A 1A1`), [prov], letter);
  assert.deepEqual(provincesForPostalCode("X1A 2B3"), ["NT", "NU"]);
});

test("a Toronto postal code with Alberta picked is refused, never taxed as Alberta", () => {
  const r = taxDestination({ country: "CA", province: "AB", postalCode: "M5V 1A1" });
  assert.equal(r.ok, false);
  assert.equal(r.code, "tax_postal_province");
  assert.equal(r.message, TAX_MESSAGES.postalProvince);
  const t = checkoutTotals({ subtotalCents: 10000, country: "CA", province: "AB", postalCode: "M5V 1A1" });
  assert.equal(t.ok, false);
  // BC customer who left the list on Ontario: refused, not charged HST 13%.
  assert.equal(checkoutTotals({ subtotalCents: 10000, country: "CA", province: "ON", postalCode: "V6B 1A1" }).ok, false);
  // Matching: fine.
  const bc = checkoutTotals({ subtotalCents: 10000, country: "CA", province: "BC", postalCode: "v6b1a1" });
  assert.equal(bc.ok, true);
  assert.deepEqual(bc.taxBreakdown.lines.map((l) => [l.code, l.amount]), [["GST", 5], ["PST", 7]]);
  assert.equal(taxDestination({ country: "CA", province: "NU", postalCode: "X0A 0H0" }).ok, true);
  assert.equal(taxDestination({ country: "CA", province: "NT", postalCode: "X1A 2B3" }).ok, true);
});

test("a missing or malformed postal code is refused for delivery; pickup needs none", () => {
  assert.equal(taxDestination({ country: "CA", province: "ON", postalCode: "" }).code, "tax_postal");
  assert.equal(taxDestination({ country: "CA", province: "ON", postalCode: "12345" }).code, "tax_postal");
  assert.equal(taxDestination({ isPickup: true, country: "", province: "", postalCode: "" }).province, "ON");
  // The country check still comes first.
  assert.equal(taxDestination({ country: "US", province: "NY", postalCode: "10001" }).code, "tax_country");
});

// ------------------------------------------------------------------------------------------------
// The cart's tax lines vs the checkout's

test("tax line signature changes when a rate or a collect switch changes", () => {
  const on = checkoutTotals({ subtotalCents: 10000, isPickup: true });
  assert.equal(taxLinesSignature(on.taxBreakdown), "ON:HST@13000");
  const bcOn = checkoutTotals({ subtotalCents: 10000, country: "CA", province: "BC", postalCode: "V6B 1A1" });
  const off = resolveTaxSettings({ provinces: { BC: { collect: false } } });
  const bcOff = checkoutTotals({ subtotalCents: 10000, country: "CA", province: "BC", postalCode: "V6B 1A1", settings: off });
  assert.equal(taxLinesSignature(bcOn.taxBreakdown), "BC:GST@5000,PST@7000");
  assert.equal(taxLinesSignature(bcOff.taxBreakdown), "BC:GST@5000");
  assert.notEqual(taxLinesSignature(bcOn.taxBreakdown), taxLinesSignature(bcOff.taxBreakdown));
  assert.equal(taxLinesSignature(null), "");
});

// ------------------------------------------------------------------------------------------------
// Resuming a saved checkout

test("resume: an old flat-13% pending order (no breakdown) is refused", () => {
  const old = { totals: { subtotal: "100.00", discountedSubtotal: "100.00", shipping: "0.00", tax: "13.00", grandTotal: "113.00" } };
  assert.ok(resumeTaxProblem(old));
});

test("resume: today's breakdown is fine; changed rates or switches are refused", () => {
  const calc = checkoutTotals({ subtotalCents: 10000, shippingCents: 1500, country: "CA", province: "BC", postalCode: "V6B 1A1" });
  const pending = { totals: calc.totals, taxBreakdown: calc.taxBreakdown };
  assert.equal(resumeTaxProblem(pending, DEFAULT_TAX_SETTINGS), null);
  assert.ok(resumeTaxProblem(pending, resolveTaxSettings({ provinces: { BC: { collect: false } } })));
  assert.ok(resumeTaxProblem(pending, resolveTaxSettings({ provinces: { BC: { rate: 8000 } } })));
  // A breakdown that does not add up to the saved tax is refused too.
  assert.ok(resumeTaxProblem({ ...pending, totals: { ...calc.totals, tax: "1.00" } }));
  // And Stripe would be charged exactly the saved total.
  assert.equal(stripeLineItemsTotalCents(stripeLineItemsFor(pending)), toCents(calc.totals.grandTotal));
  assert.equal(taxLinesFor("BC").length, 2);
});

// ------------------------------------------------------------------------------------------------
// Split orders add up to the amount charged

const sumCents = (parts, key) => parts.reduce((a, p) => a + toCents(p.totals[key]), 0);

function checkSplit(parent, parts) {
  for (const key of ["subtotal", "discount", "discountedSubtotal", "shipping", "tax", "grandTotal"]) {
    assert.equal(sumCents(parts, key), toCents(parent.totals[key]), `parts add up: ${key}`);
  }
  for (const p of parts) {
    const t = p.totals;
    assert.equal(toCents(p.taxBreakdown.taxableBase), toCents(t.discountedSubtotal) + toCents(t.shipping), "part taxableBase = its products + shipping");
    assert.equal(toCents(t.grandTotal), toCents(t.discountedSubtotal) + toCents(t.shipping) + toCents(t.tax));
    assert.equal(toCents(p.taxBreakdown.total), toCents(t.tax));
  }
}

test("split order: 4-decimal price × big quantity, the parts still add up to the parent (lineTotal)", () => {
  // The reviewer's case: print $50 + apparel 1000 × $1.2346 where $1,234.56 was charged, + $20 shipping.
  const calc = checkoutTotals({ subtotalCents: 128456, shippingCents: 2000, country: "CA", province: "ON", postalCode: "M5V 1A1" });
  const parent = {
    id: "p1",
    items: [
      { productId: "123", name: "Cards", price: 50, quantity: 1, lineTotal: 50 },
      { productId: "tee", name: "Tees", isApparel: true, price: 1.2346, quantity: 1000, lineTotal: 1234.56 },
    ],
    totals: calc.totals,
    taxBreakdown: calc.taxBreakdown,
  };
  const parts = splitOrderIfNeeded(parent);
  assert.equal(parts.length, 2);
  checkSplit(parent, parts);
  assert.equal(parts[1].totals.subtotal, "1234.56");
});

test("split order: older orders without lineTotal are shared from the charged subtotal", () => {
  const calc = checkoutTotals({ subtotalCents: 128456, shippingCents: 2000, country: "CA", province: "QC", postalCode: "H2X 1Y4" });
  const parent = {
    id: "p2",
    items: [
      { productId: "123", name: "Cards", price: 50, quantity: 1 },
      { productId: "tee", name: "Tees", isApparel: true, price: 1.2346, quantity: 1000 },
    ],
    totals: calc.totals,
    taxBreakdown: calc.taxBreakdown,
  };
  checkSplit(parent, splitOrderIfNeeded(parent));
});

test("split order: random carts with discounts add up exactly in every province", () => {
  let seed = 7;
  const rnd = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
  const provinces = [["ON", "M5V 1A1"], ["BC", "V6B 1A1"], ["QC", "H2X 1Y4"], ["NS", "B3H 1A1"], ["AB", "T2P 1A1"], ["SK", "S4P 1A1"], ["MB", "R3C 1A1"]];
  for (let k = 0; k < 300; k++) {
    const items = [
      { productId: "123", name: "A", price: (1 + rnd(90000)) / 10000, quantity: 1 + rnd(500) },
      { productId: "custom-x", name: "B", isCustom: true, price: (1 + rnd(90000)) / 10000, quantity: 1 + rnd(500) },
      { productId: "tee", name: "C", isApparel: true, price: (1 + rnd(90000)) / 10000, quantity: 1 + rnd(500) },
    ].map((i) => ({ ...i, lineTotal: Math.round(i.price * i.quantity * 100 + (rnd(3) - 1)) / 100 }))
      .map((i) => ({ ...i, lineTotal: Math.max(0, i.lineTotal) }));
    const subtotalCents = items.reduce((a, i) => a + toCents(i.lineTotal), 0);
    const [province, postalCode] = provinces[k % provinces.length];
    const calc = checkoutTotals({ subtotalCents, discountCents: rnd(subtotalCents + 1), shippingCents: rnd(5000), country: "CA", province, postalCode });
    const parent = { id: `r${k}`, items, totals: calc.totals, taxBreakdown: calc.taxBreakdown, shippingApparelSurcharge: 10 };
    checkSplit(parent, splitOrderIfNeeded(parent));
  }
});

// ------------------------------------------------------------------------------------------------
// The thank-you page keeps waiting for a paid order

test("confirm polling: confirmed, not found, and a paid order is never 'not found'", () => {
  assert.equal(nextConfirmStep({ status: 200, body: { success: true, orders: [{}] } }).action, "confirmed");
  assert.equal(nextConfirmStep({ status: 404, body: {} }).action, "notfound");
  // Paid, the webhook still saving: keep waiting, past the old 15 seconds.
  const w = nextConfirmStep({ status: 202, body: { pending: true, paid: true }, attempt: 6, elapsedMs: 20000 });
  assert.deepEqual([w.action, w.paid], ["wait", true]);
  // After the wait: "received", never "not found".
  assert.equal(nextConfirmStep({ status: 202, body: { paid: true }, elapsedMs: CONFIRM_MAX_WAIT_MS }).action, "received");
  assert.equal(nextConfirmStep({ status: 500, body: {}, elapsedMs: CONFIRM_MAX_WAIT_MS, sawPaid: true }).action, "received");
  assert.equal(nextConfirmStep({ status: 404, body: {}, sawPaid: true }).action, "wait");
  // Unpaid or errors: keep asking, then "not found".
  assert.equal(nextConfirmStep({ status: 202, body: { pending: true }, elapsedMs: 60000 }).action, "wait");
  assert.equal(nextConfirmStep({ status: 0, body: {}, elapsedMs: 1000 }).action, "wait");
  assert.equal(nextConfirmStep({ status: 202, body: { pending: true }, elapsedMs: CONFIRM_MAX_WAIT_MS }).action, "notfound");
  assert.deepEqual([0, 1, 5, 8, 50].map(confirmDelayMs), [2000, 3000, 7000, 10000, 10000]);
});

// ------------------------------------------------------------------------------------------------
// Ads decision: Stripe's payment time and the staff check

const NOW = Date.parse("2026-12-20T15:00:00Z");
const HOUR = 3600 * 1000;
const CFG = adsConfig({ GOOGLE_ADS_PURCHASE_LABEL: "ZRxQCM_WzKodEPflpoFF" });
const paidOrder = (over = {}) => ({
  id: "abc123", orderCode: "AWM-abc123", paymentStatus: "paid", paidAt: new Date(NOW - HOUR),
  stripeSessionId: "cs_live_a1", userId: "guest",
  totals: { subtotal: "100.00", discount: "0.00", discountedSubtotal: "100.00", shipping: "0.00", tax: "13.00", grandTotal: "113.00" },
  ...over,
});
const codes = (d) => d.reasons.map((r) => r.code).sort();

test("ads: the 24h limit uses Stripe's payment time, not the time the order was saved", () => {
  // Saved just now (paidAt = now) but paid 3 days ago: not reported.
  const late = decideAdConversion({ orders: [paidOrder({ paidAt: new Date(NOW) })], config: CFG, now: NOW, paymentTimeMs: NOW - 72 * HOUR });
  assert.deepEqual(codes(late), ["too_old"]);
  assert.equal(late.purchase, false);
  assert.equal(decideAdConversion({ orders: [paidOrder()], config: CFG, now: NOW, paymentTimeMs: NOW - 2 * HOUR }).wouldReport, true);
  // Stripe's time could not be read: nothing reported.
  assert.deepEqual(codes(decideAdConversion({ orders: [paidOrder()], config: CFG, now: NOW, paymentTimeMs: null })), ["payment_time_unknown"]);
});

test("ads: a staff check that could not be done blocks the report (fails closed)", () => {
  assert.deepEqual(codes(decideAdConversion({ orders: [paidOrder()], config: CFG, now: NOW, staff: null })), ["staff_unknown"]);
  assert.equal(decideAdConversion({ orders: [paidOrder()], config: CFG, now: NOW, staff: null }).purchase, false);
  assert.deepEqual(codes(decideAdConversion({ orders: [paidOrder()], config: CFG, now: NOW, staff: true })), ["staff_order"]);
  assert.equal(decideAdConversion({ orders: [paidOrder()], config: CFG, now: NOW, staff: false }).wouldReport, true);
});

// ------------------------------------------------------------------------------------------------
// Tracking test mode survives redirects and blocked storage

test("tracking_test goes along on redirects with the ad tags", () => {
  assert.equal(isAdParam("tracking_test"), true);
  assert.equal(withAdParams("/print/cards", new URLSearchParams("category=x&tracking_test=1&gclid=abc")), "/print/cards?tracking_test=1&gclid=abc");
});

test("boot script: ?tracking_test=1 is test mode even when storage is blocked (no reload loop, no Google)", () => {
  const blocked = () => { throw new Error("SecurityError"); };
  const window = {
    location: { search: "?tracking_test=1" },
    sessionStorage: { getItem: blocked, setItem: blocked, removeItem: blocked },
    dispatchEvent: () => {},
  };
  class CustomEvent { constructor(type, init) { this.type = type; this.detail = init?.detail; } }
  vm.runInNewContext(trackingBootScript(), { window, URLSearchParams, CustomEvent, JSON, Date, Array });
  assert.equal(window.__apexTrackingTest, true);
  assert.equal(window.dataLayer, undefined);
  // Without the address and with storage blocked: live mode, as before.
  const live = { location: { search: "" }, sessionStorage: { getItem: blocked, setItem: blocked, removeItem: blocked }, dispatchEvent: () => {} };
  vm.runInNewContext(trackingBootScript(), { window: live, URLSearchParams, CustomEvent, JSON, Date, Array });
  assert.equal(live.__apexTrackingTest, false);
  // ?tracking_test=0 turns a stored test session off.
  const store = { apex_tracking_test: "1" };
  const off = {
    location: { search: "?tracking_test=0" },
    sessionStorage: { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v; }, removeItem: (k) => { delete store[k]; } },
    dispatchEvent: () => {},
  };
  vm.runInNewContext(trackingBootScript(), { window: off, URLSearchParams, CustomEvent, JSON, Date, Array });
  assert.equal(off.__apexTrackingTest, false);
  assert.equal(store.apex_tracking_test, undefined);
});
