// Print Orders tabs (lib/print-order-tabs.js): Pending / Submitted to SinaLite / Shipped / Completed.
import { test } from "node:test";
import assert from "node:assert/strict";
import { inLastDays, printTabOf, printTabParam } from "../lib/print-order-tabs.js";

test("each paid print order is in exactly one tab", () => {
  assert.equal(printTabOf({ status: "pending_submission" }), "pending");
  assert.equal(printTabOf({ status: "submitted", isInHouse: true }), "pending");
  assert.equal(printTabOf({ status: "in_production", productionType: "in_house" }), "pending");
  assert.equal(printTabOf({ status: "submitted", sinaliteOrderId: "S1" }), "sinalite");
  assert.equal(printTabOf({ status: "proof_ready", sinaliteOrderId: "S1" }), "sinalite");
  assert.equal(printTabOf({ status: "submitted", sinaliteOrderId: "S1", sinaliteTrackingNumber: "T" }), "shipped");
  assert.equal(printTabOf({ status: "shipped" }), "shipped");
  assert.equal(printTabOf({ status: "ready_to_pickup" }), "shipped");
  for (const status of ["delivered", "completed", "cancelled", "refunded"]) assert.equal(printTabOf({ status, trackingNumber: "T" }), "completed");
  assert.equal(printTabOf({ status: "processing", paymentStatus: "refunded" }), "completed");
});

test("old tab links land on the new tabs", () => {
  assert.equal(printTabParam(""), "pending");
  assert.equal(printTabParam("all"), "pending");
  assert.equal(printTabParam("unsubmitted"), "pending");
  assert.equal(printTabParam("proofs"), "sinalite");
  assert.equal(printTabParam("shipped"), "shipped");
  assert.equal(printTabParam("completed"), "completed");
});

test("last N days counts whole Toronto days, today included", () => {
  const now = Date.parse("2026-12-22T17:00:00Z");
  assert.equal(inLastDays(now, 7, now), true);
  assert.equal(inLastDays(now - 6 * 86_400_000, 7, now), true);
  assert.equal(inLastDays(now - 8 * 86_400_000, 7, now), false);
  assert.equal(inLastDays(NaN, 7, now), false);
});
