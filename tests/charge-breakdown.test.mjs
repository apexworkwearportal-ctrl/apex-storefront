// node --test tests/charge-breakdown.test.mjs   (pure logic: "What the customer was charged")
import { test } from "node:test";
import assert from "node:assert/strict";
import { CHARGE_PARTS, chargedForLine, inHouseApparelChargeLine, itemOptions, orderChargeBreakdown, simpleChargeLine, ssChargeLine } from "../lib/charge-breakdown.js";

const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
const partsSum = (l) => round2(Object.values(l.parts).reduce((a, b) => a + b, 0));

// The quote's own formula (lib/ss-catalog.js quoteSsItem): per size round2((garment + print) × (1 − tier)
// + surcharge + decoration), line = Σ unit × qty + setup.
const quoteTotal = (p) => round2(p.sizes.reduce((n, s) => n + round2((s.garment + p.printPerGarment) * (1 - p.discountPercent / 100) + p.surchargePerGarment + p.decoPerPiece) * s.qty, 0) + p.setupFee);

test("DTF line, small order with an oversize front: apparel, printing, small-order charge, surcharge", () => {
  const p = {
    name: "Tee", method: "dtf",
    sizes: [{ size: "M", qty: 3, garment: 6.06 }, { size: "2XL", qty: 2, garment: 8.5 }],
    discountPercent: 0, printPerGarment: 5.1, smallOrderPerGarment: 1.7, surchargePerGarment: 1.2,
    oversize: [{ side: "front", areaSqIn: 130, extraSqIn: 30, amount: 1.2 }], decoPerPiece: 0, decoBasePerPiece: 0, setupFee: 0,
  };
  const total = quoteTotal(p);
  const l = ssChargeLine({ ...p, total });
  assert.equal(l.total, total);
  assert.equal(partsSum(l), total, "parts add up to the charged line total to the cent");
  assert.equal(l.parts.apparel, round2(6.06 * 3 + 8.5 * 2));
  assert.equal(l.parts.smallOrder, 8.5);
  assert.equal(l.parts.printing, round2(3.4 * 5));
  assert.equal(l.parts.surcharge, 6);
  assert.equal(l.quantity, 5);
  assert.equal(l.sizes.find((s) => s.size === "2XL").sizeUpcharge, 2.44);
  assert.match(l.surchargeNote, /front 130 sq in \(30 over\)/);
  assert.equal(l.unitPrice, Math.round((total / 5) * 10000) / 10000, "price per unit, as the order stores it (4 decimals)");
});

test("DTF with a volume tier: rounding per piece shows as its own part, and the sum is still exact", () => {
  const p = { name: "Hoodie", method: "dtf", sizes: [{ size: "S", qty: 37, garment: 17.33 }, { size: "L", qty: 41, garment: 17.33 }, { size: "3XL", qty: 7, garment: 21.77 }],
    discountPercent: 12.5, printPerGarment: 3.4, smallOrderPerGarment: 0, surchargePerGarment: 0.37, decoPerPiece: 0, decoBasePerPiece: 0, setupFee: 0 };
  const total = quoteTotal(p);
  const l = ssChargeLine({ ...p, total });
  assert.equal(partsSum(l), total);
  assert.equal(round2(l.sizes.reduce((n, s) => n + s.lineTotal, 0)), total, "per-size lines add up too");
});

test("embroidery: stitches above the base count are the printing surcharge; setup is its own part", () => {
  const p = { name: "Cap", method: "embroidery", sizes: [{ size: "OS", qty: 24, garment: 9.4 }], discountPercent: 0, printPerGarment: 0, smallOrderPerGarment: 0, surchargePerGarment: 0,
    decoPerPiece: 13.2, decoBasePerPiece: 10.6, setupFee: 50, setupLabel: "1 location × $50.00" };
  const total = quoteTotal(p);
  const l = ssChargeLine({ ...p, total });
  assert.equal(partsSum(l), total);
  assert.equal(l.parts.printing, round2(10.6 * 24));
  assert.equal(l.parts.surcharge, round2(2.6 * 24));
  assert.equal(l.parts.setup, 50);
  assert.match(l.surchargeNote, /stitch/);
});

test("screen printing: no size surcharge (its base is its full charge)", () => {
  const p = { name: "Tee", method: "screen", sizes: [{ size: "M", qty: 50, garment: 6 }], discountPercent: 0, printPerGarment: 0, smallOrderPerGarment: 0, surchargePerGarment: 0,
    decoPerPiece: 4.1, decoBasePerPiece: 4.1, setupFee: 80 };
  const l = ssChargeLine({ ...p, total: quoteTotal(p) });
  assert.equal(l.parts.surcharge, undefined);
  assert.equal(l.surchargeNote, "");
  assert.equal(partsSum(l), quoteTotal(p));
});

test("in-house apparel and print lines add up; print lines keep their options", () => {
  const a = inHouseApparelChargeLine({ name: "Polo", quantity: 13, basePrice: 28, locationUpcharge: 6, sizeUpcharges: 9, discountPercent: 7, setupFee: 25, total: round2(round2((28 + 6 + 9 / 13) * 0.93) * 13 + 25) });
  assert.equal(partsSum(a), a.total);
  assert.equal(a.parts.setup, 25);
  const p = simpleChargeLine({ name: "Business cards", quantity: 2, total: 59.98, options: itemOptions({ selectedOptions: [{ group: "Stock", value: "16pt" }], selectedOptionMap: { qty: "500" } }) });
  assert.deepEqual(p.parts, { item: 59.98 });
  assert.equal(p.unitPrice, 29.99);
  assert.deepEqual(p.options, [{ label: "Stock", value: "16pt" }]);
  assert.deepEqual(itemOptions({ selectedOptionMap: { Size: "3.5x2" } }), [{ label: "Size", value: "3.5x2" }]);
});

test("order: lines vs subtotal and the totals' own sum, with any difference shown (never hidden)", () => {
  const l1 = simpleChargeLine({ name: "A", quantity: 1, total: 10.005 });
  const l2 = simpleChargeLine({ name: "B", quantity: 3, total: 20 });
  const b = orderChargeBreakdown({ lines: [l1, l2], totals: { subtotal: 30.01, discount: 3, shipping: 12.5, tax: 5.13, grandTotal: 44.64 } });
  assert.equal(b.itemsTotal, 30.01);
  assert.equal(b.subtotalDifference, 0);
  assert.equal(b.totalDifference, 0);
  const off = orderChargeBreakdown({ lines: [l2], totals: { subtotal: 20.01, discount: 0, shipping: 0, tax: 2.6, grandTotal: 22.6 } });
  assert.equal(off.subtotalDifference, 0.01);
  assert.equal(off.totalDifference, -0.01);
  // Every part key used has a label.
  const labels = new Set(CHARGE_PARTS.map(([k]) => k));
  for (const k of Object.keys(b.parts)) assert.ok(labels.has(k), k);
});

test("older orders: the line charge is checkout's serverTotal when kept, else price × quantity", () => {
  // 3 × 1.2345 = 3.7035 → 3.70, but checkout charged 3.71 for the line.
  assert.equal(chargedForLine({ price: 1.2345, quantity: 3, serverTotal: 3.71 }), 3.71);
  assert.equal(chargedForLine({ price: 1.2345, quantity: 3, serverTotal: "3.71" }), 3.71);
  assert.equal(chargedForLine({ price: 1.2345, quantity: 3 }), 3.7);
  assert.equal(chargedForLine({ price: 1.2345, quantity: 3, serverTotal: null }), 3.7);
});
