// node --test tests/ad-conversion.test.mjs   (Google Ads purchase conversion rules, value, ad-click
// details, tracking test mode boot script; pure, no database, nothing sent anywhere)
import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import {
  DEFAULT_GOOGLE_ADS_ID, adsConfig, attributionFromUrl, attributionSummary, buildPurchaseEvents, checkoutIdOf,
  conversionValue, conversionValueCents, decideAdConversion, isLocalHostname, isTestCheckout, sanitizeAttribution, timeOf,
} from "../lib/ad-conversion.js";
import { trackingBootScript } from "../lib/tracking-boot.js";
import { sampleCheckout } from "../lib/tracking-sample.js";
import { splitOrderIfNeeded } from "../lib/order-splitter.js";

const NOW = Date.parse("2026-12-20T15:00:00Z");
const HOUR = 3600 * 1000;
const CFG = adsConfig({ GOOGLE_ADS_PURCHASE_LABEL: "ZRxQCM_WzKodEPflpoFF" });
const order = (over = {}) => ({
  id: "abc123", orderCode: "AWM-abc123", paymentStatus: "paid", paidAt: new Date(NOW - HOUR),
  stripeSessionId: "cs_live_a1", userId: "guest",
  totals: { subtotal: "100.00", discount: "10.00", discountedSubtotal: "90.00", shipping: "15.00", tax: "13.65", grandTotal: "118.65" },
  ...over,
});
const codes = (d) => d.reasons.map((r) => r.code).sort();

// ------------------------------------------------------------------------------------------------
// Report decision

test("a paid live order within 24h is reported with value, currency and the order code", () => {
  const d = decideAdConversion({ orders: [order()], config: CFG, now: NOW });
  assert.equal(d.wouldReport, true);
  assert.equal(d.purchase, true);
  assert.deepEqual(d.reasons, []);
  assert.deepEqual(d.payload, { sendTo: "AW-18524779255/ZRxQCM_WzKodEPflpoFF", value: 90, currency: "CAD", transactionId: "AWM-abc123" });
  assert.equal(d.checkoutId, "abc123");
});

test("unpaid, missing or partly unpaid orders are never reported", () => {
  assert.deepEqual(codes(decideAdConversion({ orders: [order({ paymentStatus: "pending" })], config: CFG, now: NOW })), ["not_paid"]);
  const none = decideAdConversion({ orders: [], config: CFG, now: NOW });
  assert.equal(none.wouldReport, false);
  assert.ok(codes(none).includes("no_orders"));
  assert.equal(none.payload, null);
  const split = decideAdConversion({ orders: [order(), order({ id: "abc123-APPAREL", paymentStatus: "pending" })], config: CFG, now: NOW });
  assert.equal(split.wouldReport, false);
  assert.equal(split.purchase, false);
});

test("24 hour window: just inside reports, just outside does not; no time at all does not", () => {
  assert.equal(decideAdConversion({ orders: [order({ paidAt: new Date(NOW - 24 * HOUR + 1000) })], config: CFG, now: NOW }).wouldReport, true);
  assert.deepEqual(codes(decideAdConversion({ orders: [order({ paidAt: new Date(NOW - 24 * HOUR - 1000) })], config: CFG, now: NOW })), ["too_old"]);
  assert.deepEqual(codes(decideAdConversion({ orders: [order({ paidAt: null, confirmedAt: null, createdAt: null })], config: CFG, now: NOW })), ["no_paid_time"]);
  // Firestore Timestamp (server) and its JSON form both work.
  assert.equal(decideAdConversion({ orders: [order({ paidAt: { toMillis: () => NOW - HOUR } })], config: CFG, now: NOW }).wouldReport, true);
  assert.equal(decideAdConversion({ orders: [order({ paidAt: { _seconds: (NOW - 30 * HOUR) / 1000, _nanoseconds: 0 } })], config: CFG, now: NOW }).wouldReport, false);
});

test("test orders are never reported: Stripe test session, stand-in order, localhost", () => {
  for (const o of [order({ stripeSessionId: "cs_test_a1b2" }), order({ paymentMethod: "mock_stripe", stripeSessionId: null })]) {
    const d = decideAdConversion({ orders: [o], config: CFG, now: NOW });
    assert.deepEqual(codes(d), ["test_order"]);
    assert.equal(d.purchase, false);
  }
  assert.deepEqual(codes(decideAdConversion({ orders: [order()], config: CFG, now: NOW, localRequest: true })), ["test_order"]);
  assert.equal(isTestCheckout([order()]), false);
  for (const h of ["localhost", "127.0.0.1", "[::1]", "::1", "localhost:3000", "shop.localhost", "[::1]:3000"]) assert.equal(isLocalHostname(h), true, h);
  for (const h of ["www.apexworkwear.ca", "apexworkwear.ca", ""]) assert.equal(isLocalHostname(h), false, h);
});

test("staff / admin orders are never reported", () => {
  const d = decideAdConversion({ orders: [order()], config: CFG, now: NOW, staff: true });
  assert.deepEqual(codes(d), ["staff_order"]);
  assert.equal(d.purchase, false);
});

test("missing or malformed label: nothing for Ads (purchase event still allowed), with a clear reason", () => {
  const d = decideAdConversion({ orders: [order()], config: adsConfig({}), now: NOW });
  assert.equal(d.wouldReport, false);
  assert.equal(d.purchase, true);
  assert.deepEqual(codes(d), ["label_missing"]);
  assert.match(d.reasons[0].message, /GOOGLE_ADS_PURCHASE_LABEL is not set/);
  assert.equal(d.payload.sendTo, null);
  const bad = decideAdConversion({ orders: [order()], config: adsConfig({ GOOGLE_ADS_PURCHASE_LABEL: "AW-1/x y" }), now: NOW });
  assert.deepEqual(codes(bad), ["label_invalid"]);
});

test("already reported checkouts are not reported again (dry run knows; live uses create())", () => {
  const d = decideAdConversion({ orders: [order()], config: CFG, now: NOW, alreadyReported: true });
  assert.deepEqual(codes(d), ["already_reported"]);
  assert.equal(d.purchase, false);
  assert.equal(decideAdConversion({ orders: [order()], config: CFG, now: NOW, alreadyReported: false }).wouldReport, true);
});

test("Ads id: GOOGLE_ADS_ID when valid, otherwise the default", () => {
  assert.equal(adsConfig({}).adsId, DEFAULT_GOOGLE_ADS_ID);
  assert.equal(adsConfig({ GOOGLE_ADS_ID: "AW-123456789" }).adsId, "AW-123456789");
  const bad = adsConfig({ GOOGLE_ADS_ID: "G-XYZ" });
  assert.equal(bad.adsId, DEFAULT_GOOGLE_ADS_ID);
  assert.equal(bad.adsIdInvalid, true);
  assert.equal(adsConfig({ GOOGLE_ADS_ID: "AW-123456789", GOOGLE_ADS_PURCHASE_LABEL: " abcDEF_12-x " }).sendTo, "AW-123456789/abcDEF_12-x");
});

// ------------------------------------------------------------------------------------------------
// Value

test("value = products after discounts, without tax and shipping", () => {
  assert.equal(conversionValueCents([order()]), 9000);
  assert.equal(conversionValue([order({ totals: { subtotal: "33.33", discount: "0", shipping: "9.99", tax: "4.33" } })]), 33.33);
  // A discount larger than the products never gives a negative value.
  assert.equal(conversionValue([order({ totals: { subtotal: "20.00", discount: "25.00" } })]), 0);
  assert.equal(conversionValue([]), 0);
});

test("split orders: the whole checkout's value once (parentTotals), not per part", () => {
  const base = {
    id: "MIX1", orderCode: "AWM-MIX1", paymentStatus: "paid", paidAt: new Date(NOW - HOUR), stripeSessionId: "cs_live_x",
    items: [
      { productId: "123", name: "Cards", price: 80, quantity: 1 },
      { productId: "ss-1", name: "Tee", price: 20, quantity: 2, isApparel: true, supplier: "ss" },
    ],
    totals: { subtotal: "120.00", discount: "12.00", discountedSubtotal: "108.00", shipping: "10.00", tax: "15.34", grandTotal: "133.34" },
  };
  const parts = splitOrderIfNeeded(base);
  assert.equal(parts.length, 2);
  assert.equal(checkoutIdOf(parts), "MIX1");
  assert.equal(checkoutIdOf([parts[1]]), "MIX1"); // opening a part's id still marks the checkout
  assert.equal(conversionValue(parts), 108);
  assert.equal(conversionValue([parts[1]]), 108);
  // Old split orders without parentTotals: the parts are summed.
  const old = parts.map(({ parentTotals: _p, ...rest }) => rest);
  assert.equal(conversionValue(old), 108);
  const d = decideAdConversion({ orders: parts, config: CFG, now: NOW });
  assert.equal(d.payload.value, 108);
  assert.equal(d.payload.transactionId, "AWM-MIX1");
});

test("the browser events: Ads conversion + Merchant purchase with the same transaction id", () => {
  const orders = sampleCheckout(new Date(NOW));
  const d = decideAdConversion({ orders, config: CFG, now: NOW });
  assert.equal(d.payload.value, 135);
  const events = buildPurchaseEvents({ adConversion: { ...d.payload, report: true, purchase: true }, orders, itemOf: (i) => ({ item_id: String(i.productId) }) });
  assert.deepEqual(events.map((e) => e[0]), ["conversion", "purchase"]);
  assert.deepEqual(events[0][1], { send_to: "AW-18524779255/ZRxQCM_WzKodEPflpoFF", value: 135, currency: "CAD", transaction_id: "AWM-DRYRUN" });
  const p = events[1][1];
  assert.equal(p.send_to, "GT-578B9MQH");
  assert.equal(p.transaction_id, "AWM-DRYRUN");
  assert.equal(p.value, 135);
  assert.equal(p.tax, 19.11);
  assert.equal(p.shipping, 12);
  assert.equal(p.items.length, 2);
  // Not reported: no conversion event; purchase only when allowed; nothing otherwise.
  assert.deepEqual(buildPurchaseEvents({ adConversion: { ...d.payload, report: false, purchase: true }, orders }).map((e) => e[0]), ["purchase"]);
  assert.deepEqual(buildPurchaseEvents({ adConversion: { report: false, purchase: false }, orders }), []);
  assert.deepEqual(buildPurchaseEvents({}), []);
});

// ------------------------------------------------------------------------------------------------
// Ad-click details

test("attribution sanitizer keeps known, safe, capped values only", () => {
  const a = sanitizeAttribution({
    gclid: "Cj0KCQiA-abc_123.x~y", gbraid: "0AAAAA<script>", wbraid: 42,
    utm_source: "google", utm_medium: "cpc", utm_campaign: "Winter <b>Sale</b> \"2026\"", utm_term: "business   cards",
    utm_content: "x".repeat(500), landingPath: "/print/business-cards?gclid=1", capturedAt: new Date(NOW - HOUR).toISOString(),
    evil: "drop me", __proto__: { polluted: true },
  }, NOW);
  assert.equal(a.gclid, "Cj0KCQiA-abc_123.x~y");
  assert.equal(a.gbraid, undefined);
  assert.equal(a.wbraid, undefined);
  assert.equal(a.utm_campaign, "Winter bSaleb 2026");
  assert.equal(a.utm_term, "business cards");
  assert.equal(a.utm_content.length, 150);
  assert.equal(a.landingPath, "/print/business-cards");
  assert.equal(a.capturedAt, new Date(NOW - HOUR).toISOString());
  assert.equal(a.evil, undefined);
  assert.deepEqual(Object.keys(a).sort(), ["capturedAt", "gclid", "landingPath", "utm_campaign", "utm_content", "utm_medium", "utm_source", "utm_term"]);
  for (const v of Object.values(a)) assert.equal(typeof v, "string");
  assert.deepEqual(JSON.parse(JSON.stringify(a)), a);
});

test("attribution: nothing useful, wrong types, too old or odd paths", () => {
  assert.equal(sanitizeAttribution(null, NOW), null);
  assert.equal(sanitizeAttribution("gclid=1", NOW), null);
  assert.equal(sanitizeAttribution([{ gclid: "a" }], NOW), null);
  assert.equal(sanitizeAttribution({ landingPath: "/x", capturedAt: new Date(NOW).toISOString() }, NOW), null);
  assert.equal(sanitizeAttribution({ gclid: "abc", capturedAt: new Date(NOW - 91 * 24 * HOUR).toISOString() }, NOW), null);
  assert.ok(sanitizeAttribution({ gclid: "abc", capturedAt: new Date(NOW - 89 * 24 * HOUR).toISOString() }, NOW));
  const odd = sanitizeAttribution({ gclid: "abc", landingPath: "//evil.example/x", capturedAt: "not a date" }, NOW);
  assert.deepEqual(odd, { gclid: "abc" });
  assert.equal(sanitizeAttribution({ gclid: "abc", landingPath: "/a b<c>" }, NOW).landingPath, undefined);
  // A time in the future is not kept.
  assert.equal(sanitizeAttribution({ gclid: "abc", capturedAt: new Date(NOW + 24 * HOUR).toISOString() }, NOW).capturedAt, undefined);
});

test("attribution from any landing address (Search, Shopping, PMax, app/iOS braid ids)", () => {
  const a = attributionFromUrl("?gclid=AbC-1&utm_source=google&utm_medium=cpc&utm_campaign=search-brand&utm_term=flyers&q=1", "/print/flyers", NOW);
  assert.deepEqual(a, { gclid: "AbC-1", utm_source: "google", utm_medium: "cpc", utm_campaign: "search-brand", utm_term: "flyers", landingPath: "/print/flyers", capturedAt: new Date(NOW).toISOString() });
  assert.equal(attributionFromUrl("?wbraid=XyZ_1", "/", NOW).wbraid, "XyZ_1");
  assert.equal(attributionFromUrl("?gbraid=0AAA", "/apparel/t-shirts", NOW).gbraid, "0AAA");
  assert.equal(attributionFromUrl("?color=Black", "/apparel/1", NOW), null);
  assert.equal(attributionFromUrl("", "/", NOW), null);
});

test("attribution summary for staff", () => {
  assert.equal(attributionSummary({ gclid: "x", utm_source: "google", utm_medium: "cpc", utm_campaign: "Brand" }), "Came from Google Ads · source google / cpc · campaign Brand");
  assert.equal(attributionSummary({ utm_source: "newsletter", utm_medium: "email" }), "Came from newsletter / email");
  assert.equal(attributionSummary({ wbraid: "w" }), "Came from Google Ads");
  assert.equal(attributionSummary(null), null);
  assert.equal(attributionSummary({ landingPath: "/" }), null);
});

test("timeOf reads Dates, Timestamps, their JSON, ISO strings and numbers", () => {
  assert.equal(timeOf(new Date(NOW)), NOW);
  assert.equal(timeOf({ toMillis: () => NOW }), NOW);
  assert.equal(timeOf({ _seconds: NOW / 1000, _nanoseconds: 0 }), NOW);
  assert.equal(timeOf({ seconds: NOW / 1000 }), NOW);
  assert.equal(timeOf(new Date(NOW).toISOString()), NOW);
  assert.equal(timeOf(NOW), NOW);
  assert.equal(timeOf("nope"), null);
  assert.equal(timeOf(null), null);
});

// ------------------------------------------------------------------------------------------------
// Tracking test mode: the boot script never sets up anything that reaches Google

function runBoot(search, stored = {}) {
  const store = { ...stored };
  const dispatched = [];
  const window = {
    location: { search },
    sessionStorage: {
      getItem: (k) => (k in store ? store[k] : null),
      setItem: (k, v) => { store[k] = String(v); },
      removeItem: (k) => { delete store[k]; },
    },
    dispatchEvent: (e) => dispatched.push(e),
  };
  class CustomEvent { constructor(type, init) { this.type = type; this.detail = init?.detail; } }
  vm.runInNewContext(trackingBootScript(), { window, URLSearchParams, CustomEvent, JSON, Date, Array });
  return { window, store, dispatched };
}

test("test mode: ?tracking_test=1 turns it on for the tab; gtag only logs, no dataLayer", () => {
  const { window, store, dispatched } = runBoot("?tracking_test=1");
  assert.equal(window.__apexTrackingTest, true);
  assert.equal(store.apex_tracking_test, "1");
  assert.equal(window.dataLayer, undefined);
  window.gtag("event", "conversion", { send_to: "AW-1/x", value: 10 });
  assert.equal(window.__apexTrackingLog.length, 1);
  assert.deepEqual(JSON.parse(JSON.stringify(window.__apexTrackingLog[0].args)), ["event", "conversion", { send_to: "AW-1/x", value: 10 }]);
  assert.equal(dispatched.length, 1);
  assert.equal(window.dataLayer, undefined);
  // Stays on for later pages of the same tab, until ?tracking_test=0.
  assert.equal(runBoot("", { apex_tracking_test: "1" }).window.__apexTrackingTest, true);
  const off = runBoot("?tracking_test=0", { apex_tracking_test: "1" });
  assert.equal(off.window.__apexTrackingTest, false);
  assert.equal(off.store.apex_tracking_test, undefined);
});

test("live mode: one gtag queue with config for Google Ads and the Merchant Center tag", () => {
  const { window } = runBoot("?gclid=abc");
  assert.equal(window.__apexTrackingTest, false);
  const cmds = JSON.parse(JSON.stringify(window.dataLayer.map((a) => Array.from(a))));
  assert.equal(cmds[0][0], "js");
  assert.deepEqual(cmds.slice(1), [["config", "AW-18524779255"], ["config", "GT-578B9MQH"]]);
});
