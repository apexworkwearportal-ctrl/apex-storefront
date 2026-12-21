// node --test tests/checkout-guards.test.mjs   (regression tests for the tax review of 2026-12-20:
// postal code vs province, tax lines the cart showed, resuming old checkouts, split orders adding
// up to the amount charged; pure, no database)
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_TAX_SETTINGS, TAX_MESSAGES, checkoutTotals, normalizePostalCode, provincesForPostalCode, resolveTaxSettings,
  resumeTaxProblem, taxDestination, taxLinesFor, taxLinesSignature, toCents,
} from "../lib/tax.js";
import { splitOrderIfNeeded } from "../lib/order-splitter.js";
import { stripeLineItemsFor, stripeLineItemsTotalCents } from "../lib/checkout-stripe-lines.js";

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

