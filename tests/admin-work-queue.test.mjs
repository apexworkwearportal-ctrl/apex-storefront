// node --test tests/admin-work-queue.test.mjs   (pure logic, no database)
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  workGroupOf, workActionOf, workRows, groupWorkRows, rowMatches, needsCount, itemArtworkWarning, fileIssues,
  proofUrlOf, proofStateOf, buildNotifications, systemStatus, searchOrders, searchNamed, slimWorkItem, orderHref, DAY_MS,
} from "../lib/admin-work-queue.js";
import { summarizeDashboard } from "../lib/admin-dashboard.js";

const NOW = Date.parse("2026-12-14T18:00:00Z");
const ago = (d) => new Date(NOW - d * DAY_MS).toISOString();
const print = (o) => ({ id: "p1", paymentStatus: "paid", status: "pending", orderType: "print", items: [{ name: "Business cards", price: 50, quantity: 1 }], createdAt: ago(1), ...o });
const ss = { name: "Gildan 5000", supplier: "ss", productId: "ss-123", isApparel: true, quantity: 2 };
const apparel = (o) => ({ id: "a1", paymentStatus: "paid", status: "pending_apparel_fulfillment", orderType: "apparel", orderCode: "AWM-abc1234", items: [ss], createdAt: ago(1), ...o });

test("groups follow the Orders tabs", () => {
  assert.equal(workGroupOf(print()), "send");
  assert.equal(workGroupOf(print({ isInHouse: true })), "production");
  assert.equal(workGroupOf(print({ orderType: "custom_print" })), "production");
  assert.equal(workGroupOf(print({ sinaliteOrderId: "123" })), "production");
  assert.equal(workGroupOf(print({ trackingNumber: "1Z" })), "shipped");
  assert.equal(workGroupOf(print({ status: "ready_for_pickup" })), "ready");
  assert.equal(workGroupOf(print({ status: "completed" })), "done");
  assert.equal(workGroupOf(print({ paymentStatus: "pending" })), null);
  assert.equal(workGroupOf(print({ isPendingCollection: true })), null);
  assert.equal(workGroupOf(apparel()), "blanks");
  assert.equal(workGroupOf(apparel({ blanksOrdered: { manual: true } })), "production");
  assert.equal(workGroupOf(apparel({ ssOrders: [{ orderNumbers: ["9"], testOrder: false }] })), "production");
  assert.equal(workGroupOf(apparel({ ssOrders: [{ orderNumbers: ["9"], testOrder: true }] })), "blanks");
  assert.equal(workGroupOf(apparel({ status: "ready_to_pickup" })), "ready");
  assert.equal(workGroupOf(apparel({ status: "shipped" })), "shipped");
  assert.equal(workGroupOf(apparel({ status: "delivered" })), "done");
  assert.equal(workGroupOf(apparel({ items: [{ name: "Own tee", isApparel: true }] })), "production");
});

test("buttons open the existing flows only (never an eShipper label)", () => {
  assert.equal(workActionOf(print()).href, "/admin/orders?type=print&order=p1");
  assert.equal(workActionOf(apparel()).href, "/admin/orders/apparel/a1");
  assert.equal(workActionOf(apparel()).label, "Open order");
  const label = workActionOf(apparel({ blanksOrdered: { manual: true } }));
  assert.equal(label.label, "Print label…");
  assert.equal(label.href, "/print/apparel-orders/a1/label?boxes=1");
  assert.equal(workActionOf(apparel({ status: "ready_to_pickup" })).href, "/admin/orders/apparel/a1");
  assert.equal(workActionOf(apparel({ status: "shipped" })).label, "Open order");
  assert.equal(workActionOf(print({ status: "shipped" })).label, "Mark completed…");
  for (const o of [print(), apparel(), apparel({ status: "shipped" })]) assert.doesNotMatch(workActionOf(o).href, /eshipper/i);
  assert.equal(orderHref({ id: "x/y", orderType: "apparel" }), "/admin/orders/apparel/x%2Fy");
});

test("rows, groups, search and the Needs action count", () => {
  const orders = [print(), apparel(), print({ id: "p2", status: "completed" }), print({ id: "p3", paymentStatus: "pending" })];
  const rows = workRows(orders);
  assert.equal(rows.length, 2);
  assert.equal(needsCount(orders), 2);
  assert.equal(workRows(orders, { done: true }).length, 3);
  const g = groupWorkRows(rows);
  assert.deepEqual(g.map((x) => x.id), ["send", "blanks", "production", "ready", "shipped"]);
  assert.equal(g[1].rows[0].code, "AWM-abc1234");
  assert.equal(g[1].rows[0].summary, "2 pcs · Gildan 5000");
  assert.ok(rowMatches(rows.find((r) => r.id === "a1"), "gildan"));
  assert.ok(!rowMatches(rows.find((r) => r.id === "a1"), "flyer"));
  assert.equal(rows.find((r) => r.id === "p1").total, null);
});

test("work counts agree with the dashboard's Needs you rows", () => {
  const orders = [print(), print({ id: "p2", sinaliteOrderId: "1" }), apparel(), apparel({ id: "a2", blanksOrdered: { manual: true } })];
  const { todo } = summarizeDashboard({ orders, abandoned: [], days: 30, now: NOW });
  const rows = workRows(orders);
  assert.equal(rows.filter((r) => r.group === "send").length, todo.toSinalite);
  assert.equal(rows.filter((r) => r.group === "blanks").length, todo.blanks);
  assert.equal(rows.filter((r) => r.kind === "apparel").length, todo.apparelOpen);
});

test("artwork checks match the print order page", () => {
  assert.equal(itemArtworkWarning({ artworkFiles: [{ preflightIssues: [{ title: "Low resolution" }] }] }), true);
  assert.equal(itemArtworkWarning({ proofDetails: { hasWarnings: true } }), true);
  assert.equal(itemArtworkWarning({ artworkFiles: [{ name: "a.pdf" }] }), false);
  assert.deepEqual(fileIssues({ proofDetails: { preflight: { issues: [{ title: "T", message: "M" }] } } }, {}), [{ title: "T", message: "M" }]);
  assert.equal(proofUrlOf({ items: [{ reviewFILE: "https://x/p.pdf" }] }), "https://x/p.pdf");
  const warned = { items: [{ name: "Cards", hasArtworkWarnings: true }] };
  assert.equal(proofStateOf(print(warned)), "look");
  assert.equal(proofStateOf(print({ ...warned, sinaliteOrderId: "5" })), "accepted");
  assert.equal(proofStateOf(print({ sinaliteOrderId: "5", sinaliteReviewURL: "https://p" })), "look");
  assert.equal(proofStateOf(print({ sinaliteOrderId: "5", sinaliteReviewURL: "https://p", sinaliteProofStatus: "approved" })), "accepted");
  assert.equal(proofStateOf(print()), null);
  assert.equal(proofStateOf(apparel({ items: [{ ...ss, hasArtworkWarnings: true }] })), null);
  assert.equal(slimWorkItem({ name: "x", artworkFiles: [{ hasWarnings: true, url: "u" }] }).hasArtworkWarnings, true);
  assert.equal(slimWorkItem({ name: "x", artworkFiles: [{ url: "u" }] }).artworkFiles, undefined);
});

test("alerts: stable ids, first name only, no amounts or emails", () => {
  const orders = [
    print({ paidAt: ago(1), shippingAddress: { ShipFName: "Emerson Lee", ShipEmail: "e@x.ca" }, totals: { grandTotal: 58.49 }, items: [{ name: "Cards", hasArtworkWarnings: true }] }),
    apparel({ ssOrders: [{ orderNumbers: ["777"], submittedAt: ago(0.5) }] }),
    print({ id: "old", paidAt: ago(30) }),
    print({ id: "unpaid", paymentStatus: "pending", createdAt: ago(0.2) }),
  ];
  const items = buildNotifications({
    orders, abandoned: [NOW - 2 * 3600e3], now: NOW,
    shipments: [{ orderId: "a1", shipments: [{ status: "unknown", createdAt: ago(0.1) }, { status: "created", carrierName: "UPS", createdAt: ago(0.3) }] }],
    syncLogs: [{ id: "s1", status: "failed", startedAt: ago(1) }, { id: "s2", status: "completed", startedAt: ago(1) }],
  });
  const ids = items.map((n) => n.id);
  assert.ok(ids.includes("paid:p1") && ids.includes("art:p1") && ids.includes("sync:s1"));
  assert.ok(!ids.includes("paid:old") && !ids.includes("paid:unpaid") && !ids.includes("sync:s2"));
  assert.ok(ids.some((id) => id.startsWith("ss:a1:")));
  assert.equal(items.filter((n) => n.kind === "shipping").length, 2);
  const abandoned = items.find((n) => n.id.startsWith("abandoned:"));
  assert.equal(abandoned.title, "2 abandoned checkouts");
  assert.deepEqual(buildNotifications({ orders, now: NOW }).map((n) => n.id), buildNotifications({ orders, now: NOW }).map((n) => n.id));
  const text = JSON.stringify(items);
  assert.doesNotMatch(text, /58\.49|e@x\.ca|Lee/);
  assert.match(text, /Emerson/);
  for (const n of items) assert.ok(["orders", "artwork", "shipping", "system"].includes(n.kind));
});

test("status dot reflects what was logged", () => {
  assert.equal(systemStatus({ lastSync: { status: "failed", startedAt: ago(1) }, now: NOW }).state, "bad");
  assert.equal(systemStatus({ lastSync: { status: "completed", startedAt: ago(10) }, now: NOW }).state, "warn");
  assert.equal(systemStatus({ pricesStale: true, now: NOW }).state, "warn");
  assert.deepEqual(systemStatus({ lastSync: { status: "completed", startedAt: ago(1) }, now: NOW }), { state: "ok", label: "All systems running" });
});

test("search: orders by code, name or email; named lists; 2+ characters", () => {
  const orders = [apparel({ shippingAddress: { ShipFName: "Jordan", ShipLName: "Martin", ShipEmail: "jm@x.ca" } }), print({ id: "p9", sinaliteOrderId: "SL-55" })];
  assert.deepEqual(searchOrders(orders, "a"), []);
  assert.equal(searchOrders(orders, "awm-abc")[0].href, "/admin/orders/apparel/a1");
  assert.equal(searchOrders(orders, "jm@x")[0].label, "AWM-abc1234");
  assert.equal(searchOrders(orders, "sl-55")[0].href, "/admin/orders?type=print&order=p9");
  assert.deepEqual(Object.keys(searchOrders(orders, "jordan")[0]).sort(), ["href", "kind", "label", "sub"]);
  assert.doesNotMatch(JSON.stringify(searchOrders(orders, "jordan")), /jm@x/);
  const named = [{ kind: "Print product", label: "Flyers", sub: "", href: "/admin/products/1", terms: ["Flyers", "FLY-1"] }];
  assert.equal(searchNamed(named, "fly-1").length, 1);
  assert.equal(searchNamed(named, "zz").length, 0);
});
