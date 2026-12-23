// Delivery tracking and the order status a label sets (lib/eshipper-shipments.js). No network.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  applyTrackingCheck, manualTrackingRefusal, nextOrderStatus, noteTrackingFailure, parseTrackingReply, trackableShipment, trackCall, trackingCheckDue,
} from "../lib/eshipper-shipments.js";
import { isClosedStatus, apparelStatus, isApparelStatus, buildApparelStatusEmail } from "../lib/apparel-orders.js";

const NOW = new Date("2026-12-23T15:00:00Z");
const LABEL = { status: "created", testMode: false, eshipperOrderId: "5000012380459", trackingNumber: "T1", createdAt: "2026-12-22T23:00:00Z" };
// eShipper's reply as seen live on 2026-12-22 (zone-less times are UTC).
const MADE = { status: { cancelled: false, delivered: false, exception: false, inTransit: false, labelGenerated: true, pickup: false, predispatched: false, returned: false, undelivered: false },
  trackingDetails: [{ dateTime: "2026-12-23T00:53:56", description: "Shipment created", eShipperOrderStatus: "READY FOR SHIPPING" }], trackingUrl: "https://track.example/T1" };
const DELIVERED = { status: { ...MADE.status, inTransit: true, delivered: true },
  trackingDetails: [{ dateTime: "2026-12-23T14:10:00", description: "In transit" }, { dateTime: "2026-12-24T18:30:00", description: "Delivered, front door" }] };

function fakeFetch(status, body, seen = []) {
  return async (url, init) => { seen.push({ url, init }); const t = typeof body === "string" ? body : JSON.stringify(body); return { status, text: async () => t }; };
}

test("parseTrackingReply: the latest stage eShipper marks, the newest event, UTC times", () => {
  const p = parseTrackingReply(MADE);
  assert.equal(p.stage, "labelGenerated");
  assert.equal(p.stageLabel, "Label made");
  assert.equal(p.delivered, false);
  assert.deepEqual(p.lastEvent, { at: "2026-12-23T00:53:56.000Z", text: "Shipment created" });
  assert.equal(p.trackingUrl, "https://track.example/T1");
  const d = parseTrackingReply(DELIVERED);
  assert.equal(d.stage, "delivered");
  assert.equal(d.delivered, true);
  assert.equal(d.deliveredAt, "2026-12-24T18:30:00.000Z");
  // Only an event's text says delivered.
  assert.equal(parseTrackingReply({ status: {}, trackingDetails: [{ dateTime: "2026-12-24T10:00:00Z", description: "Delivered" }] }).delivered, true);
  assert.equal(parseTrackingReply({ status: {}, trackingDetails: [{ dateTime: "2026-12-24T10:00:00Z", description: "Delivery attempted, not delivered" }] }).delivered, false);
  assert.equal(parseTrackingReply({ status: {}, trackingDetails: [{ dateTime: "2026-12-24T10:00:00Z", description: "Expected to be delivered Dec 26" }] }).delivered, false);
  // A carrier that only says it in the text, while eShipper still flags in transit.
  assert.equal(parseTrackingReply({ status: { labelGenerated: true, inTransit: true }, trackingDetails: [{ dateTime: "2026-12-24T10:00:00", description: "Delivered to front porch" }] }).delivered, true);
  // Returned to the shop is not delivered, even when also flagged delivered.
  assert.equal(parseTrackingReply({ status: { delivered: true, returned: true }, trackingDetails: [] }).stage, "returned");
  // Space-separated zone-less time is UTC too.
  assert.equal(parseTrackingReply({ status: {}, trackingDetails: [{ dateTime: "2026-12-23 00:53:56", description: "x" }] }).lastEvent.at, "2026-12-23T00:53:56.000Z");
  assert.equal(parseTrackingReply(null).stage, "");
  assert.equal(parseTrackingReply({ trackingUrl: "http://insecure" }).trackingUrl, "");
});

test("trackCall: GET /api/v2/track/{id} with the token; 404 → notFound; errors throw; bad ids refused", async () => {
  const seen = [];
  const r = await trackCall(fakeFetch(200, MADE, seen), "tok", "5000012380459");
  assert.equal(r.status.labelGenerated, true);
  assert.match(seen[0].url, /\/api\/v2\/track\/5000012380459$/);
  assert.equal(seen[0].init.method, "GET");
  assert.equal(seen[0].init.headers.Authorization, "Bearer tok");
  assert.deepEqual(await trackCall(fakeFetch(404, { message: "no" }), "tok", "1"), { notFound: true });
  await assert.rejects(trackCall(fakeFetch(500, { message: "down" }), "tok", "1"));
  await assert.rejects(trackCall(fakeFetch(200, MADE), "tok", "12/../x"), /isn't an eShipper order number/);
});

test("trackingCheckDue: real labels on their way, every 2 hours; stops when final, old, not found or failing", () => {
  assert.equal(trackingCheckDue(LABEL, NOW), true);
  assert.equal(trackingCheckDue({ ...LABEL, createdAt: "2026-12-23T14:00:00Z" }, NOW), false, "a label made an hour ago waits");
  assert.equal(trackingCheckDue({ ...LABEL, tracking: { lastAttemptAt: "2026-12-23T14:00:00Z" } }, NOW), false);
  assert.equal(trackingCheckDue({ ...LABEL, tracking: { lastAttemptAt: "2026-12-23T12:59:00Z" } }, NOW), true);
  assert.equal(trackableShipment({ ...LABEL, testMode: true }, NOW), false);
  assert.equal(trackableShipment({ ...LABEL, status: "cancelled" }, NOW), false);
  assert.equal(trackableShipment({ ...LABEL, status: "unknown", eshipperOrderId: "" }, NOW), false);
  assert.equal(trackableShipment({ ...LABEL, tracking: { stage: "delivered" } }, NOW), false);
  assert.equal(trackableShipment({ ...LABEL, tracking: { stage: "returned" } }, NOW), false);
  assert.equal(trackableShipment({ ...LABEL, tracking: { notFoundCount: 3 } }, NOW), false);
  assert.equal(trackableShipment({ ...LABEL, tracking: { failures: 5 } }, NOW), false);
  assert.equal(trackableShipment({ ...LABEL, createdAt: "2026-11-01T00:00:00Z" }, NOW), false);
});

test("applyTrackingCheck / noteTrackingFailure: what is kept on the shipment", () => {
  const a = applyTrackingCheck(LABEL, MADE, { now: NOW, by: "admin" });
  assert.equal(a.tracking.stage, "labelGenerated");
  assert.equal(a.tracking.delivered, false);
  assert.equal(a.tracking.checks, 1);
  assert.equal(a.tracking.lastAttemptAt, NOW.toISOString());
  const b = applyTrackingCheck(a, DELIVERED, { now: NOW });
  assert.equal(b.tracking.delivered, true);
  assert.equal(b.tracking.deliveredAt, "2026-12-24T18:30:00.000Z");
  assert.equal(b.tracking.checks, 2);
  const nf = applyTrackingCheck(LABEL, { notFound: true }, { now: NOW });
  assert.equal(nf.tracking.notFoundCount, 1);
  const f = noteTrackingFailure(LABEL, "eShipper down", { now: NOW });
  assert.equal(f.tracking.failures, 1);
  assert.equal(f.tracking.lastError, "eShipper down");
  // The label's own fields are untouched.
  assert.equal(b.eshipperOrderId, LABEL.eshipperOrderId);
  assert.equal(b.status, "created");
});

test("manualTrackingRefusal: test labels, no number, and once a minute", () => {
  assert.match(manualTrackingRefusal({ ...LABEL, testMode: true }, NOW), /Test labels/);
  assert.match(manualTrackingRefusal({ ...LABEL, eshipperOrderId: "" }, NOW), /no eShipper order number/);
  assert.match(manualTrackingRefusal({ ...LABEL, tracking: { lastAttemptAt: "2026-12-23T14:59:30Z" } }, NOW), /moment ago/);
  assert.equal(manualTrackingRefusal(LABEL, NOW), "");
});

test("nextOrderStatus: a label never moves an order backwards", () => {
  for (const s of ["pending", "processing", "submitted", "in_production", "pending_apparel_fulfillment", "ready_to_pickup", ""]) assert.equal(nextOrderStatus(s, "shipped"), "shipped", s);
  for (const s of ["shipped", "delivered", "completed", "cancelled", "Cancelled", "refunded"]) assert.equal(nextOrderStatus(s, "shipped"), "", s);
  for (const s of ["shipped", "processing", "in_production"]) assert.equal(nextOrderStatus(s, "delivered"), "delivered", s);
  for (const s of ["delivered", "completed", "cancelled", "refunded"]) assert.equal(nextOrderStatus(s, "delivered"), "", s);
  assert.equal(nextOrderStatus("pending", "completed"), "");
});

test("apparel: Delivered is a status of its own and counts as completed", () => {
  assert.equal(isApparelStatus("delivered"), true);
  assert.equal(apparelStatus("delivered").label, "Delivered");
  assert.equal(isClosedStatus("delivered"), true);
  assert.equal(isClosedStatus("shipped"), false);
  const order = { id: "abc1234567", shippingAddress: { ShipEmail: "c@example.com", ShipFName: "A" }, items: [] };
  const en = buildApparelStatusEmail(order, "delivered", { trackingNumber: "T1" });
  assert.match(en.subject, /Delivered/);
  assert.doesNotMatch(en.subject, /shipped/i);
  const fr = buildApparelStatusEmail({ ...order, locale: "fr-CA" }, "delivered");
  assert.match(fr.html, /Livrée/);
});
