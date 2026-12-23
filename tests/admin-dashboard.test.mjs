// node --test tests/admin-dashboard.test.mjs   (pure logic, no database)
import { test } from "node:test";
import assert from "node:assert/strict";
import { summarizeDashboard, groupCheckouts, isPaid, toMs, dayKey, dayKeyBefore, DAY_MS } from "../lib/admin-dashboard.js";

const NOW = Date.parse("2026-12-14T18:00:00Z"); // 1 pm in Toronto
const at = (daysAgo) => new Date(NOW - daysAgo * DAY_MS);
const order = (o) => ({ paymentStatus: "paid", status: "submitted", items: [{ name: "Business cards", price: 50, quantity: 1 }], ...o });

test("toMs reads Firestore timestamps, dates and strings", () => {
  assert.equal(toMs({ _seconds: 10, _nanoseconds: 0 }), 10000);
  assert.equal(toMs({ seconds: 10, nanoseconds: 5e6 }), 10005);
  assert.equal(toMs({ toMillis: () => 42 }), 42);
  assert.equal(toMs(new Date(7)), 7);
  assert.equal(toMs("1970-01-01T00:00:01Z"), 1000);
  assert.ok(Number.isNaN(toMs(null)));
});

test("unpaid, cancelled and test orders are not money", () => {
  assert.equal(isPaid(order({ paymentStatus: "pending" })), false);
  assert.equal(isPaid(order({ status: "payment_pending" })), false);
  assert.equal(isPaid(order({ status: "cancelled" })), false);
  assert.equal(isPaid(order({ paymentMethod: "mock_stripe" })), false);
  assert.equal(isPaid(order({})), true);
});

test("a split checkout counts once, with its parts' shares added up", () => {
  const parentTotals = { grandTotal: "135.60" };
  const orders = [
    order({ id: "abc-SINALITE", parentOrderId: "abc", splitType: "SINALITE", createdAt: at(1), totals: { discountedSubtotal: "60.00", shipping: "10.00", tax: "9.10", grandTotal: "79.10" }, parentTotals }),
    order({ id: "abc-APPAREL", parentOrderId: "abc", splitType: "APPAREL", status: "pending_apparel_fulfillment", createdAt: at(1), totals: { discountedSubtotal: "50.00", shipping: "0.00", tax: "6.50", grandTotal: "56.50" }, parentTotals, items: [{ name: "Tee", isApparel: true, price: 10, quantity: 5 }] }),
  ];
  const g = groupCheckouts(orders);
  assert.equal(g.length, 1);
  const s = summarizeDashboard({ orders, now: NOW, days: 7 });
  assert.equal(s.orders, 1);
  assert.equal(s.revenue, 110);
  assert.equal(s.print, 60);
  assert.equal(s.apparel, 50);
  assert.equal(s.shipping, 10);
  assert.equal(s.tax, 15.6);
  assert.equal(s.aov, 110);
  assert.equal(s.recent[0].total, 135.6);
  assert.equal(s.recent[0].kind, "Print + Apparel");
});

test("period, previous period and change", () => {
  const orders = [
    order({ id: "a", createdAt: at(0), totals: { discountedSubtotal: "100" } }),
    order({ id: "b", paidAt: at(3), createdAt: at(40), totals: { discountedSubtotal: "50" } }), // paidAt wins
    order({ id: "c", createdAt: at(10), totals: { discountedSubtotal: "75" } }), // previous 7 days
    order({ id: "d", createdAt: at(20), totals: { subtotal: "80", discount: "30" } }), // outside both
    order({ id: "e", createdAt: at(1), paymentMethod: "mock_stripe", totals: { discountedSubtotal: "999" } }),
  ];
  const s = summarizeDashboard({ orders, now: NOW, days: 7 });
  assert.equal(s.revenue, 150);
  assert.equal(s.orders, 2);
  assert.equal(s.previous.revenue, 75);
  assert.equal(s.change.revenue, 100);
  assert.equal(s.series.length, 7);
  assert.equal(s.series.at(-1).day, dayKey(NOW));
  assert.equal(s.series.at(-1).print, 100);
  assert.equal(s.testOrdersLeftOut, 1);
  const s30 = summarizeDashboard({ orders, now: NOW, days: 30 });
  assert.equal(s30.revenue, 275); // 100 + 50 + 75 + (80 - 30)
  assert.equal(summarizeDashboard({ orders, now: NOW, days: 12 }).days, 30); // unknown range → 30
});

test("work waiting uses the Orders page tab rules", () => {
  const orders = [
    order({ id: "p1", sinaliteReviewURL: "https://x", createdAt: at(50) }), // proof + not sent
    order({ id: "p2", sinaliteReviewURL: "https://x", sinaliteProofStatus: "approved", sinaliteOrderId: "S1", createdAt: at(2) }),
    order({ id: "p3", status: "shipped", createdAt: at(2) }),
    order({ id: "p4", isInHouse: true, createdAt: at(2) }),
    order({ id: "a1", orderType: "apparel", status: "pending_apparel_fulfillment", items: [{ supplier: "ss", name: "Tee", price: 5, quantity: 2 }], createdAt: at(2) }),
    order({ id: "a2", orderType: "apparel", status: "in_production", items: [{ supplier: "ss", name: "Tee", price: 5, quantity: 2 }], ssOrders: [{ testOrder: false, orderNumbers: ["1"] }], createdAt: at(2) }),
    order({ id: "a3", orderType: "apparel", status: "completed", items: [{ supplier: "ss", name: "Tee", price: 5, quantity: 2 }], createdAt: at(2) }),
    order({ id: "a4", orderType: "apparel", status: "shipped", items: [{ supplier: "ss", name: "Tee", price: 5, quantity: 2 }], createdAt: at(2) }), // shipped apparel is still Active there
    order({ id: "p5", status: "shipped", items: [{ name: "Flyers", artworkFiles: true, price: 1, quantity: 1 }], createdAt: at(2) }),
    order({ id: "p6", items: [{ name: "Flyers", artworkFiles: [{ url: "x" }], price: 1, quantity: 1 }], sinaliteOrderId: "S2", createdAt: at(2) }), // artwork → proofs tab
    order({ id: "m1", paymentMethod: "mock_stripe", createdAt: at(1) }), // test order: shown on the tabs, so counted
    order({ id: "u1", paymentStatus: "pending", sinaliteReviewURL: "https://x", createdAt: at(1) }),
  ];
  const { todo } = summarizeDashboard({ orders, abandoned: 4, now: NOW, days: 30 });
  // Submitted to SinaLite tab: p2, p6 (SinaLite order numbers); Pending tab: p1, p4 (in-house), m1.
  assert.deepEqual(todo, { proofs: 2, toSinalite: 3, blanks: 2, apparelOpen: 3, abandoned: 4 });
});

test("calendar days never skip or repeat over a clock change", () => {
  for (const now of [Date.parse("2026-03-10T04:30:00Z"), Date.parse("2026-11-02T04:30:00Z")]) {
    const s = summarizeDashboard({ orders: [], now, days: 7 });
    assert.equal(s.series.length, 7);
    assert.equal(new Set(s.series.map((d) => d.day)).size, 7);
  }
  assert.equal(dayKeyBefore(Date.parse("2026-03-10T04:30:00Z"), 2), "2026-03-08"); // 00:30 Mar 10 Toronto, the day after the clock change
  assert.equal(dayKeyBefore(Date.parse("2026-03-01T17:00:00Z"), 1), "2026-02-28");
});

test("a mixed test cart counts as one test order", () => {
  const orders = ["SINALITE", "APPAREL"].map((t) => order({ id: `t-${t}`, parentOrderId: "t", splitType: t, paymentMethod: "mock_stripe", createdAt: at(1) }));
  const s = summarizeDashboard({ orders, now: NOW, days: 7 });
  assert.equal(s.testOrdersLeftOut, 1);
  assert.equal(s.orders, 0);
  const old = summarizeDashboard({ orders: orders.map((o) => ({ ...o, createdAt: at(40) })), now: NOW, days: 7 });
  assert.equal(old.testOrdersLeftOut, 0); // outside the period: not mentioned
});

test("recent orders carry their Toronto day for Today/Yesterday", () => {
  const s = summarizeDashboard({ orders: [order({ id: "r", createdAt: new Date(NOW - 20 * 3600e3), totals: { discountedSubtotal: "5" } })], now: NOW, days: 7 });
  assert.equal(s.recent[0].day, s.yesterday);
  assert.equal(s.today, "2026-12-14");
});

test("abandoned checkouts are counted over the chosen range (7, 30 or 90 days)", () => {
  const day = 86_400_000;
  // Unfinished checkouts 1, 10, 40 and 100 days ago, and an unpaid order document 5 days ago.
  const pending = [1, 10, 40, 100].map((n) => NOW - n * day);
  const orders = [{ id: "u", paymentStatus: "pending", createdAt: new Date(NOW - 5 * day).toISOString(), items: [] }];
  const count = (days) => summarizeDashboard({ orders, abandoned: pending, now: NOW, days }).todo.abandoned;
  assert.equal(count(7), 2);
  assert.equal(count(30), 3);
  assert.equal(count(90), 4);
});
