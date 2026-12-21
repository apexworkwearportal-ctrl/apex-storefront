// node --test tests/order-profit.test.mjs   (pure logic: staff-only order profit, no database)
import { test } from "node:test";
import assert from "node:assert/strict";
import { dtfPrintAreas, dtfSideCount, orderProfit, shippingCostFor, simpleLineProfit, ssLineProfit, stripeFeeEstimate } from "../lib/order-profit.js";
import { chargedStitches, cleanEmbroidery, decorationCharges } from "../lib/decoration-pricing.js";

// The live S&S print settings (2026-12-17): $0.017 / sq in, 100 sq in included, small orders 1-9.
const pp = { costPerSqIn: 0.017, frontMarkup: 2, backMarkup: 4, smallOrderMaxQty: 9, smallOrderFrontMarkup: 3, smallOrderBackMarkup: 5, includedSqIn: 100, oversizeRatePerSqIn: 0.04 };

test("DTF tee, 5 pieces: garments at cost × 2, print cost = the logo size asked for × $0.017", () => {
  // Garment $3.00 → $6.00; front print 100 × 0.017 × 3 = $5.10; $11.10 × 5 = $55.50.
  // The customer's front logo is 10 × 4 in = 40 sq in: it costs 40 × $0.017 × 5 = $3.40.
  const printAreas = dtfPrintAreas([{ side: "front", widthIn: 10, heightIn: 4 }]);
  assert.deepEqual(printAreas, [{ side: "front", areaSqIn: 40 }]);
  const l = ssLineProfit({ name: "Tee", method: "dtf", sizes: [{ size: "M", qty: 5, cost: 3 }], printSides: 1, printAreas, printPricing: pp, total: 55.5 });
  assert.equal(l.revenue.garments, 30);
  assert.equal(l.revenue.print, 25.5);
  assert.equal(l.cost.garments, 15);
  assert.equal(l.cost.print, 3.4);
  assert.equal(l.cost.total, 18.4);
  assert.equal(l.costKnown, true);
  assert.deepEqual(l.notes, []); // the old "standard 100 sq in" note is gone
});

test("DTF front + back: each side's own area", () => {
  // Front 3.5 × 2 = 7 sq in, back two logos 10 × 10 + 4 × 2.5 = 110 sq in → 117 × 0.017 × 12 = $23.87.
  const printAreas = dtfPrintAreas([
    { side: "front", widthIn: 3.5, heightIn: 2 },
    { side: "back", widthIn: 10, heightIn: 10 },
    { side: "back", widthIn: 4, heightIn: 2.5 },
    { name: "loose file, no side" },
  ]);
  assert.deepEqual(printAreas, [{ side: "front", areaSqIn: 7 }, { side: "back", areaSqIn: 110 }]);
  const l = ssLineProfit({ method: "dtf", sizes: [{ size: "M", qty: 12, cost: 3 }], printSides: 2, printAreas, printPricing: pp, total: 200 });
  // The back is 10 sq in over the standard 100: that part is the oversize cost (10 × 0.017 × 12).
  assert.equal(l.cost.oversize, 2.04);
  assert.equal(Math.round((l.cost.print + l.cost.oversize) * 100) / 100, 23.87);
});

test("DTF old order with no logo size: falls back to the standard 100 sq in per side, with a note", () => {
  const l = ssLineProfit({ name: "Tee", method: "dtf", sizes: [{ size: "M", qty: 5, cost: 3 }], printSides: 1, printPricing: pp, total: 55.5 });
  assert.equal(l.cost.print, 8.5); // 100 sq in × $0.017 × 5
  assert.equal(l.costKnown, true);
  assert.match(l.notes.join(" "), /no logo size recorded for 1 side, so the standard 100 sq in was used/);
  // One side known, one without a size.
  const printAreas = dtfPrintAreas([{ side: "front", widthIn: 5, heightIn: 4 }, { side: "back" }]);
  assert.deepEqual(printAreas, [{ side: "front", areaSqIn: 20 }, { side: "back", areaSqIn: null }]);
  const m = ssLineProfit({ method: "dtf", sizes: [{ size: "M", qty: 10, cost: 3 }], printSides: 2, printAreas, printPricing: pp, total: 150 });
  assert.equal(m.cost.print, 20.4); // (20 + 100) × 0.017 × 10
  assert.match(m.notes.join(" "), /1 side/);
});

test("DTF oversize: the extra square inches are charged; the cost is the whole requested area", () => {
  // 25 pcs, 6% tier, a 12 × 12 front logo: 44 sq in extra × $0.04 = $1.76 per garment (not discounted).
  const unit = Math.round((6 + 3.4) * 0.94 * 100) / 100 + 1.76;
  const total = Math.round(unit * 25 * 100) / 100;
  const oversize = [{ side: "front", areaSqIn: 144, extraSqIn: 44 }];
  const printAreas = dtfPrintAreas([{ side: "front", widthIn: 12, heightIn: 12 }]);
  const l = ssLineProfit({ method: "dtf", sizes: [{ size: "L", qty: 25, cost: 3 }], tierDiscountPercent: 6, surchargePerGarment: 1.76, oversize, printSides: 1, printAreas, printPricing: pp, total });
  assert.equal(l.revenue.oversize, 44);
  assert.equal(l.revenue.garments, 141); // 6 × 0.94 × 25
  // 144 × 0.017 × 25 = 61.2 in all: the standard 100 sq in is print, the 44 extra is oversize.
  assert.equal(l.cost.print, 42.5);
  assert.equal(l.cost.oversize, 18.7);
  assert.equal(l.cost.total, 75 + 42.5 + 18.7);
  // Without the sizes (not passed in), the quote's measured oversize area is used for that side.
  const n = ssLineProfit({ method: "dtf", sizes: [{ size: "L", qty: 25, cost: 3 }], oversize, printSides: 1, printPricing: pp, total });
  assert.equal(Math.round((n.cost.print + n.cost.oversize) * 100) / 100, 61.2);
  assert.deepEqual(n.notes, []);
});

test("embroidered beanie, 2 locations: 9,000-stitch minimum, cost table without markup, setup", () => {
  const cfg = cleanEmbroidery();
  assert.equal(chargedStitches(1200, cfg), 9000);
  assert.equal(chargedStitches(12000, cfg), 12000);
  // Two small logos (1 × 1 in = 1,200 stitches) price as 9,000 stitches each: 12 pcs → 11-50 column $4.05.
  const deco = decorationCharges("embroidery", [{ side: "front", widthIn: 1, heightIn: 1 }, { side: "back", widthIn: 2, heightIn: 2 }], 12, {});
  assert.deepEqual(deco.locations.map((x) => x.chargedStitches), [9000, 9000]);
  assert.deepEqual(deco.locations.map((x) => x.stitchBand), [9000, 9000]);
  assert.equal(deco.perPiece, 16.2); // (4.05 × 2) × 2 locations
  const total = 12 * (8 + deco.perPiece) + 100;
  const l = ssLineProfit({ method: "embroidery", sizes: [{ size: "OSFA", qty: 12, cost: 4 }], decoration: deco.locations, setupFee: 100, total });
  assert.equal(l.revenue.garments, 96);
  assert.equal(l.revenue.setup, 100);
  assert.equal(l.revenue.print, 194.4);
  assert.equal(l.cost.garments, 48);
  assert.equal(l.cost.print, 97.2); // 4.05 × 2 × 12
  assert.equal(l.cost.setup, 0);
});

test("embroidery minimum can be turned off (minStitches 0)", () => {
  const deco = decorationCharges("embroidery", [{ side: "front", widthIn: 1, heightIn: 1 }], 20, { embroidery: { minStitches: 0 } });
  assert.equal(deco.locations[0].chargedStitches, 1200);
  assert.equal(deco.perPiece, 6.6); // 3,000 row, 11-50 column $3.30 × 2
});

test("screen print: cost per colour from the table, no markup", () => {
  const deco = decorationCharges("screen", [{ side: "front", widthIn: 10, heightIn: 10, colors: 2 }], 30, {});
  const l = ssLineProfit({ method: "screen", sizes: [{ size: "M", qty: 30, cost: 3 }], decoration: deco.locations, setupFee: deco.setup, total: 30 * (6 + deco.perPiece) + deco.setup });
  assert.equal(l.cost.print, 67.5); // $2.25 × 30
  assert.equal(l.revenue.print, 135);
  assert.equal(l.revenue.setup, 80);
});

test("sides printed for DTF", () => {
  assert.equal(dtfSideCount([]), 1);
  assert.equal(dtfSideCount([{ side: "front" }, { side: "front" }, { side: "back" }]), 2);
});

test("shipping cost: eShipper before the 10% markup, local courier, pickup, labels bought", () => {
  assert.deepEqual(shippingCostFor({ classType: "eshipper", charged: 22, markupPercent: 10 }).cost, 20);
  assert.equal(shippingCostFor({ classType: "apparel", charged: 9.99, localCourierCost: 7 }).cost, 7);
  assert.equal(shippingCostFor({ classType: "local", charged: 14.99, localCourierCost: 8.5 }).cost, 8.5);
  assert.equal(shippingCostFor({ isPickup: true, charged: 0 }).cost, 0);
  assert.equal(shippingCostFor({ classType: "eshipper", charged: 22, labelCharges: [12.5, 6] }).cost, 18.5);
  assert.equal(shippingCostFor({ classType: "sinalite", charged: 25, apparelSurcharge: 10 }).cost, 15);
  assert.equal(shippingCostFor({ classType: null, charged: 5 }).cost, null);
  // Apparel part of a split print + apparel cart: the add-on, no cost recorded (not "unknown").
  assert.equal(shippingCostFor({ classType: "apparel_addon", charged: 10 }).cost, 0);
});

test("shipping cost: what staff entered in admin, older orders without a saved class", () => {
  // Entered cost wins over the estimate, but bought labels win over both.
  const entered = shippingCostFor({ classType: "sinalite", charged: 16.03, recordedCost: 21.4 });
  assert.equal(entered.cost, 21.4);
  assert.match(entered.source, /entered in admin/);
  assert.equal(shippingCostFor({ classType: "eshipper", charged: 22, recordedCost: 30, labelCharges: [19] }).cost, 19);
  assert.equal(shippingCostFor({ classType: "sinalite", charged: 16, recordedCost: 0 }).cost, 0);
  assert.equal(shippingCostFor({ classType: "sinalite", charged: 16, recordedCost: null }).cost, 16);
  // A class worked out from the method says so; an exact cost (pickup) does not.
  const old = shippingCostFor({ classType: "sinalite", charged: 37.82, inferred: true });
  assert.equal(old.cost, 37.82);
  assert.match(old.source, /older order/);
  assert.doesNotMatch(shippingCostFor({ classType: "pickup", inferred: true }).source, /older order/);
});

test("order profit: revenue ex tax, discount, card fee, net profit %", () => {
  const line = simpleLineProfit({ name: "Cards", kind: "print", quantity: 1, total: 100, cost: 40 });
  const p = orderProfit({ lines: [line], discount: 10, shipping: { charged: 22, cost: 20, source: "eShipper" }, tax: 14.56 });
  assert.equal(p.revenue.exTax, 112);
  assert.equal(p.costs.cardFee, stripeFeeEstimate(126.56)); // 2.9% + $0.30 of what was charged
  assert.equal(p.costs.cardFee, 3.97);
  assert.equal(p.profit, Math.round((112 - 40 - 20 - 3.97) * 100) / 100);
  assert.equal(p.profitPercent, Math.round((p.profit / 112) * 1000) / 10);
  assert.equal(p.complete, true);
});

test("order profit: unknown costs are flagged, never counted as 0 silently", () => {
  const a = simpleLineProfit({ name: "Hoodie", kind: "apparel", quantity: 12, total: 400, setupFee: 50, cost: null, costPart: "garments" });
  const b = simpleLineProfit({ name: "Flyers", kind: "print", quantity: 1, total: 100, cost: 30 });
  assert.equal(a.costKnown, false);
  assert.equal(a.revenue.garments, 350);
  const p = orderProfit({ lines: [a, b], shipping: { charged: 0, cost: 0 }, tax: 0, cardFee: 0 });
  assert.equal(p.complete, false);
  assert.equal(p.costs.garments, null);
  assert.equal(p.costs.total, 30);
  assert.equal(p.profit, 470);
  assert.match(p.unknown[0], /Hoodie/);
});
