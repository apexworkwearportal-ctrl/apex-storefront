// node --test tests/fulfillment-default.test.mjs   (pure logic, no database)
import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_FULFILLMENT, FULFILLMENT_OPTIONS, resolveFulfillment } from "../lib/fulfillment.js";

test("the default is both (delivery or pickup)", () => {
  assert.equal(DEFAULT_FULFILLMENT, "both");
  assert.deepEqual(FULFILLMENT_OPTIONS, ["both", "shipping_only", "pickup_only"]);
});

test("nothing saved, or inherit with nothing from the category, means both", () => {
  assert.equal(resolveFulfillment(), "both");
  assert.equal(resolveFulfillment(undefined), "both");
  assert.equal(resolveFulfillment(null, ""), "both");
  assert.equal(resolveFulfillment("inherit"), "both");
  assert.equal(resolveFulfillment("inherit", undefined), "both");
  assert.equal(resolveFulfillment("something-old"), "both");
});

test("a saved choice wins: the product's own, then its category's", () => {
  assert.equal(resolveFulfillment("shipping_only"), "shipping_only");
  assert.equal(resolveFulfillment("pickup_only", "shipping_only"), "pickup_only");
  assert.equal(resolveFulfillment("inherit", "pickup_only"), "pickup_only");
  assert.equal(resolveFulfillment(undefined, "shipping_only"), "shipping_only");
  assert.equal(resolveFulfillment("both", "pickup_only"), "both");
});
