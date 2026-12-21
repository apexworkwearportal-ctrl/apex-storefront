// node --test tests/tax.test.mjs   (pure logic: per-province Canadian sales tax, no database)
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_TAX_SETTINGS, PROVINCE_CODES, TAX_MESSAGES, TAX_RATES_VERSION,
  allocateCents, allocateTaxBreakdown, checkoutTotals, normalizeCountry, normalizeProvince,
  publicTaxRates, resolveTaxSettings, settingsFromPublicRates, taxCents, taxForOrder, toCents,
} from "../lib/tax.js";
import { splitOrderIfNeeded } from "../lib/order-splitter.js";
import { stripeLineItemsFor, stripeLineItemsTotalCents } from "../lib/checkout-stripe-lines.js";

const ship = (province, discountedSubtotalCents, shippingCents = 0, extra = {}) =>
  taxForOrder({ country: "CA", province, discountedSubtotalCents, shippingCents, ...extra });

const linesOf = (r) => r.breakdown.lines.map((l) => [l.code, l.label, l.amount]);

// Invariants every breakdown must keep, to the cent.
function checkBreakdown(b) {
  const sum = (xs) => xs.reduce((a, x) => a + x, 0);
  assert.equal(sum(b.lines.map((l) => toCents(l.amount))), toCents(b.total), "lines add up to total");
  assert.equal(toCents(b.federalTotal) + toCents(b.provincialTotal), toCents(b.total), "federal + provincial = total");
  for (const l of b.lines) {
    assert.equal(l.base, b.taxableBase);
    if (l.code === "HST") {
      assert.equal(l.jurisdiction, "combined");
      assert.equal(toCents(l.federalPart) + toCents(l.provincialPart), toCents(l.amount), "HST parts add up");
    }
    for (const k of ["base", "amount", "federalPart", "provincialPart"]) {
      if (l[k] !== undefined) assert.equal(Math.round(l[k] * 100) / 100, l[k], `${k} has at most 2 decimals`);
    }
  }
}

// ---------------------------------------------------------------------------------------------
// All 13 provinces and territories: $100.00 of products + $10.00 shipping = $110.00 taxable.

const EXPECTED_110 = {
  AB: [["GST", "GST 5%", 5.5]],
  BC: [["GST", "GST 5%", 5.5], ["PST", "PST 7%", 7.7]],
  MB: [["GST", "GST 5%", 5.5], ["RST", "RST 7%", 7.7]],
  NB: [["HST", "HST 15%", 16.5]],
  NL: [["HST", "HST 15%", 16.5]],
  NT: [["GST", "GST 5%", 5.5]],
  NS: [["HST", "HST 14%", 15.4]],
  NU: [["GST", "GST 5%", 5.5]],
  ON: [["HST", "HST 13%", 14.3]],
  PE: [["HST", "HST 15%", 16.5]],
  QC: [["GST", "GST 5%", 5.5], ["QST", "QST 9.975%", 10.97]],
  SK: [["GST", "GST 5%", 5.5], ["PST", "PST 6%", 6.6]],
  YT: [["GST", "GST 5%", 5.5]],
};
const EXPECTED_TOTAL_110 = { AB: 5.5, BC: 13.2, MB: 13.2, NB: 16.5, NL: 16.5, NT: 5.5, NS: 15.4, NU: 5.5, ON: 14.3, PE: 16.5, QC: 16.47, SK: 12.1, YT: 5.5 };
const EXPECTED_HST_PARTS_110 = { NB: [5.5, 11], NL: [5.5, 11], NS: [5.5, 9.9], ON: [5.5, 8.8], PE: [5.5, 11] };

test("the table covers all 13 provinces and territories", () => {
  assert.deepEqual([...PROVINCE_CODES].sort(), Object.keys(EXPECTED_110).sort());
});

for (const code of Object.keys(EXPECTED_110)) {
  test(`${code}: $100 + $10 shipping is taxed by the owner's table`, () => {
    const r = ship(code, 10000, 1000);
    assert.equal(r.ok, true);
    assert.equal(r.breakdown.province, code);
    assert.equal(r.breakdown.country, "CA");
    assert.equal(r.breakdown.basis, "shipping");
    assert.equal(r.breakdown.taxableBase, 110);
    assert.equal(r.breakdown.version, 1);
    assert.equal(r.breakdown.ratesVersion, TAX_RATES_VERSION);
    assert.deepEqual(linesOf(r), EXPECTED_110[code]);
    assert.equal(r.breakdown.total, EXPECTED_TOTAL_110[code]);
    assert.equal(r.taxCents, toCents(EXPECTED_TOTAL_110[code]));
    const hst = r.breakdown.lines.find((l) => l.code === "HST");
    if (EXPECTED_HST_PARTS_110[code]) {
      assert.deepEqual([hst.federalPart, hst.provincialPart], EXPECTED_HST_PARTS_110[code]);
      assert.equal(r.breakdown.federalTotal, 5.5);
    } else {
      assert.equal(hst, undefined);
      assert.equal(r.breakdown.federalTotal, 5.5); // GST
    }
    checkBreakdown(r.breakdown);
  });
}

test("rates and jurisdictions are saved on every line", () => {
  const bc = ship("BC", 10000).breakdown;
  assert.deepEqual(bc.lines.map((l) => [l.code, l.rate, l.ratePercent, l.jurisdiction]), [["GST", 5000, 5, "federal"], ["PST", 7000, 7, "provincial"]]);
  const qc = ship("QC", 10000).breakdown;
  assert.deepEqual(qc.lines.map((l) => [l.code, l.rate, l.ratePercent, l.jurisdiction]), [["GST", 5000, 5, "federal"], ["QST", 9975, 9.975, "provincial"]]);
  assert.equal(qc.provinceName, "Quebec");
  const on = ship("ON", 10000).breakdown;
  assert.deepEqual(on.lines.map((l) => [l.code, l.rate, l.ratePercent, l.jurisdiction]), [["HST", 13000, 13, "combined"]]);
  assert.equal(on.federalTotal, 5);
  assert.equal(on.provincialTotal, 8);
  assert.equal(ship("YT", 100).breakdown.provinceName, "Yukon");
});

test("QST is on the pre-tax price, never on the GST", () => {
  const r = ship("QC", 10000); // $100
  const qst = r.breakdown.lines.find((l) => l.code === "QST");
  assert.equal(qst.base, 100);
  assert.equal(qst.amount, 9.98); // 9.975 → 9.98; on $105 it would be 10.47
  assert.equal(r.breakdown.total, 14.98);
  // $1234.57: GST 61.7285 → 61.73, QST 123.1500... → 123.15
  const big = ship("QC", 123457);
  assert.deepEqual(linesOf(big), [["GST", "GST 5%", 61.73], ["QST", "QST 9.975%", 123.15]]);
  assert.equal(big.breakdown.total, 184.88);
});

// ---------------------------------------------------------------------------------------------
// Rounding: integer cents, half up, each line on its own

test("odd cents: $0.01, $33.33, $1234.57", () => {
  // $0.01: every line rounds to 0
  for (const code of PROVINCE_CODES) assert.equal(ship(code, 1).breakdown.total, 0);
  // $0.10 at 5% = 0.5 cent → rounds up to 1 cent
  assert.equal(ship("AB", 10).breakdown.total, 0.01);
  // $33.33 in Ontario: 13% = 4.3329 → 4.33; federal 5% = 1.6665 → 1.67; provincial = 2.66
  const on = ship("ON", 3333).breakdown;
  assert.equal(on.total, 4.33);
  assert.deepEqual([on.lines[0].federalPart, on.lines[0].provincialPart], [1.67, 2.66]);
  checkBreakdown(on);
  // $33.33 in Quebec: GST 1.6665 → 1.67, QST 3.3247 → 3.32
  assert.deepEqual(linesOf(ship("QC", 3333)), [["GST", "GST 5%", 1.67], ["QST", "QST 9.975%", 3.32]]);
  // $1234.57 in Ontario: 160.4941 → 160.49; federal 61.7285 → 61.73; provincial 98.76
  const on2 = ship("ON", 123457).breakdown;
  assert.deepEqual([on2.total, on2.lines[0].federalPart, on2.lines[0].provincialPart], [160.49, 61.73, 98.76]);
  // $1234.57 in BC: GST 61.73, PST 86.4199 → 86.42
  assert.deepEqual(linesOf(ship("BC", 123457)), [["GST", "GST 5%", 61.73], ["PST", "PST 7%", 86.42]]);
  // Nova Scotia $33.33: 14% = 4.6662 → 4.67, federal 1.67, provincial 3.00
  const ns = ship("NS", 3333).breakdown;
  assert.deepEqual([ns.total, ns.lines[0].federalPart, ns.lines[0].provincialPart], [4.67, 1.67, 3]);
});

test("taxCents rounds half up with integers only", () => {
  assert.equal(taxCents(10, 5000), 1); // 0.5 → 1
  assert.equal(taxCents(9, 5000), 0); // 0.45 → 0
  assert.equal(taxCents(30, 5000), 2); // 1.5 → 2
  assert.equal(taxCents(0, 13000), 0);
  assert.equal(taxCents(-100, 13000), 0);
  assert.equal(taxCents(1e12, 13000), 13e10); // no float error on large amounts
});

test("every line matches round-half-up(base × rate / 100000), many random amounts", () => {
  let seed = 7;
  const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  for (let i = 0; i < 3000; i++) {
    const code = PROVINCE_CODES[Math.floor(rnd() * PROVINCE_CODES.length)];
    const products = Math.floor(rnd() * 5000000);
    const shipping = Math.floor(rnd() * 20000);
    const r = ship(code, products, shipping);
    const base = products + shipping;
    for (const l of r.breakdown.lines) {
      assert.equal(toCents(l.amount), Math.floor((base * l.rate + 50000) / 100000), `${code} ${base} ${l.code}`);
      if (l.code === "HST") assert.equal(toCents(l.federalPart), Math.floor((base * 5000 + 50000) / 100000));
    }
    checkBreakdown(r.breakdown);
  }
});

// ---------------------------------------------------------------------------------------------
// Pickup, shipping, discounts, totals

test("store pickup is taxed in Ontario, whatever address was typed", () => {
  const r = taxForOrder({ isPickup: true, country: "US", province: "BC", discountedSubtotalCents: 5000, shippingCents: 0 });
  assert.equal(r.ok, true);
  assert.equal(r.breakdown.province, "ON");
  assert.equal(r.breakdown.basis, "pickup");
  assert.equal(r.breakdown.total, 6.5);
  const t = checkoutTotals({ subtotalCents: 5000, shippingCents: 999, isPickup: true });
  assert.equal(t.totals.shipping, "0.00"); // pickup has no shipping
  assert.equal(t.totals.tax, "6.50");
  assert.equal(t.totals.grandTotal, "56.50");
});

test("shipping is taxed at the same rates; free shipping adds nothing", () => {
  const paid = checkoutTotals({ subtotalCents: 10000, shippingCents: 2000, country: "CA", province: "SK" });
  assert.equal(paid.taxBreakdown.taxableBase, 120);
  assert.equal(paid.totals.tax, "13.20"); // 6.00 + 7.20
  const free = checkoutTotals({ subtotalCents: 10000, shippingCents: 0, country: "CA", province: "SK" });
  assert.equal(free.taxBreakdown.taxableBase, 100);
  assert.equal(free.totals.tax, "11.00");
  assert.equal(free.totals.grandTotal, "111.00");
});

test("the discount comes off before tax; grandTotal = discounted + shipping + tax exactly", () => {
  const t = checkoutTotals({ subtotalCents: 10000, discountCents: 2500, shippingCents: 1500, country: "CA", province: "ON" });
  assert.deepEqual(t.totals, { subtotal: "100.00", discount: "25.00", discountedSubtotal: "75.00", shipping: "15.00", tax: "11.70", grandTotal: "101.70" });
  assert.equal(t.taxBreakdown.taxableBase, 90);
  assert.equal(t.taxBreakdown.total, 11.7);
  // A discount bigger than the products never goes below zero, and shipping is still taxed.
  const all = checkoutTotals({ subtotalCents: 1000, discountCents: 5000, shippingCents: 1000, country: "CA", province: "QC" });
  assert.equal(all.totals.discountedSubtotal, "0.00");
  assert.equal(all.totals.discount, "10.00");
  assert.equal(all.totals.tax, "1.50"); // GST 0.50 + QST 0.9975 → 1.00
  assert.equal(all.totals.grandTotal, "11.50");
  // Odd amounts in every province: totals always add up exactly.
  for (const code of PROVINCE_CODES) {
    for (const [s, d, sh] of [[1, 0, 0], [3333, 333, 1], [123457, 1234, 2599], [999999, 99999, 4999]]) {
      const r = checkoutTotals({ subtotalCents: s, discountCents: d, shippingCents: sh, country: "Canada", province: code });
      const c = (k) => toCents(r.totals[k]);
      assert.equal(c("grandTotal"), c("discountedSubtotal") + c("shipping") + c("tax"));
      assert.equal(c("tax"), toCents(r.taxBreakdown.total));
      assert.equal(c("discountedSubtotal"), c("subtotal") - c("discount"));
    }
  }
});

// ---------------------------------------------------------------------------------------------
// Province names, refusals

test("province codes and names are normalised", () => {
  const cases = {
    Ontario: "ON", on: "ON", " ON ": "ON", "Québec": "QC", QUEBEC: "QC", qc: "QC", PQ: "QC",
    "British Columbia": "BC", "B.C.": "BC", "Yukon Territory": "YT", Yukon: "YT",
    "Newfoundland & Labrador": "NL", "Newfoundland and Labrador": "NL", NF: "NL",
    "P.E.I.": "PE", "Prince Edward Island": "PE", "Île-du-Prince-Édouard": "PE",
    "Northwest Territories": "NT", NWT: "NT", Nunavut: "NU", "Nova Scotia": "NS", "Nouvelle-Écosse": "NS",
    "New Brunswick": "NB", Manitoba: "MB", Saskatchewan: "SK", Alberta: "AB",
  };
  for (const [input, code] of Object.entries(cases)) assert.equal(normalizeProvince(input), code, input);
  for (const bad of ["", null, undefined, "XX", "California", "NY", "Ontar", "Canada"]) assert.equal(normalizeProvince(bad), null, String(bad));
  assert.equal(normalizeCountry("Canada"), "CA");
  assert.equal(normalizeCountry("ca"), "CA");
  assert.equal(normalizeCountry("US"), "US");
  assert.equal(normalizeCountry(""), "");
});

test("unknown or missing province, or outside Canada: refused, never guessed, never 0", () => {
  for (const province of ["", null, "XX", "Ontar", "NY"]) {
    const r = ship(province, 10000, 1000);
    assert.equal(r.ok, false);
    assert.equal(r.code, "tax_province");
    assert.equal(r.message, TAX_MESSAGES.province);
  }
  const us = taxForOrder({ country: "US", province: "NY", discountedSubtotalCents: 10000, shippingCents: 0 });
  assert.equal(us.ok, false);
  assert.equal(us.code, "tax_country");
  assert.equal(us.message, TAX_MESSAGES.country);
  // A province code with a non-Canadian country is still refused.
  assert.equal(taxForOrder({ country: "US", province: "ON", discountedSubtotalCents: 100, shippingCents: 0 }).code, "tax_country");
  // A missing country is not assumed to be Canada.
  assert.equal(taxForOrder({ country: "", province: "ON", discountedSubtotalCents: 100, shippingCents: 0 }).code, "tax_country");
  const t = checkoutTotals({ subtotalCents: 1000, country: "CA", province: "Nowhere" });
  assert.equal(t.ok, false);
  assert.equal(t.totals, undefined);
});

// ---------------------------------------------------------------------------------------------
// Settings: collect switches and overrides

test("a provincial collect switch off charges only the 5% GST there", () => {
  const settings = resolveTaxSettings({ provinces: { BC: { collect: false } } });
  const bc = ship("BC", 10000, 1000, { settings });
  assert.deepEqual(linesOf(bc), [["GST", "GST 5%", 5.5]]);
  assert.equal(bc.breakdown.provincialTotal, 0);
  // Others keep their tax.
  assert.deepEqual(linesOf(ship("MB", 10000, 0, { settings })), [["GST", "GST 5%", 5], ["RST", "RST 7%", 7]]);
  // HST provinces have no switch.
  const s2 = resolveTaxSettings({ provinces: { ON: { collect: false } } });
  assert.deepEqual(linesOf(ship("ON", 10000, 0, { settings: s2 })), [["HST", "HST 13%", 13]]);
});

test("the code default is complete with no settings document; invalid overrides are ignored", () => {
  assert.deepEqual(resolveTaxSettings(null), DEFAULT_TAX_SETTINGS);
  assert.equal(DEFAULT_TAX_SETTINGS.ratesVersion, TAX_RATES_VERSION);
  const bad = resolveTaxSettings({ gstRate: "5", provinces: { QC: { rate: 9.975, collect: "no" }, ON: { rate: 1000 }, BC: { rate: -1 } } });
  assert.equal(bad.gstRate, 5000);
  assert.equal(bad.provinces.QC.provincialRate, 9975);
  assert.equal(bad.provinces.QC.collectProvincial, true);
  assert.equal(bad.provinces.ON.hstRate, 13000); // an HST below the GST is refused
  assert.equal(bad.provinces.BC.provincialRate, 7000);
  const good = resolveTaxSettings({ provinces: { SK: { rate: 7000 } }, ratesVersion: "2027-04-01" });
  assert.equal(good.provinces.SK.provincialRate, 7000);
  assert.equal(good.ratesVersion, "2027-04-01");
  assert.equal(ship("SK", 10000, 0, { settings: good }).breakdown.ratesVersion, "2027-04-01");
});

test("public rates: no secrets, and the cart gets back exactly the same settings", () => {
  const settings = resolveTaxSettings({ provinces: { QC: { collect: false } } });
  const pub = publicTaxRates(settings);
  assert.equal(pub.provinces.length, 13);
  const qc = pub.provinces.find((p) => p.code === "QC");
  assert.equal(qc.collectProvincial, false);
  assert.equal(qc.totalRatePercent, 5);
  assert.equal(pub.provinces.find((p) => p.code === "ON").totalRatePercent, 13);
  assert.equal(publicTaxRates().provinces.find((p) => p.code === "QC").totalRatePercent, 14.975);
  const back = settingsFromPublicRates(JSON.parse(JSON.stringify(pub)));
  assert.deepEqual(back.provinces, settings.provinces);
  assert.equal(back.gstRate, settings.gstRate);
  assert.deepEqual(settingsFromPublicRates(null), DEFAULT_TAX_SETTINGS);
});

// ---------------------------------------------------------------------------------------------
// Split orders (print + apparel): each part's breakdown, parts add up to the parent exactly

test("allocateCents: largest remainder, always adds up", () => {
  assert.deepEqual(allocateCents(100, [1, 1, 1]), [34, 33, 33]);
  assert.deepEqual(allocateCents(1, [1, 1]), [1, 0]);
  assert.deepEqual(allocateCents(10, [0, 0]), [10, 0]);
  assert.deepEqual(allocateCents(7, [2, 5]), [2, 5]);
  assert.deepEqual(allocateCents(0, [3, 4]), [0, 0]);
  let seed = 3;
  const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  for (let i = 0; i < 2000; i++) {
    const total = Math.floor(rnd() * 1e7);
    const w = Array.from({ length: 1 + Math.floor(rnd() * 3) }, () => Math.floor(rnd() * 1e6));
    const out = allocateCents(total, w);
    assert.equal(out.reduce((a, b) => a + b, 0), total);
    assert.ok(out.every((x) => Number.isInteger(x) && x >= 0));
  }
});

function mixedOrder({ province, printPrice, printQty, apparelPrice, apparelQty, discountCents = 0, shippingCents = 0, apparelSurcharge = 0, isPickup = false }) {
  const items = [
    { productId: "1234", name: "Business cards", price: printPrice, quantity: printQty },
    { productId: "ss-tee", name: "Tee", price: apparelPrice, quantity: apparelQty, isApparel: true },
  ];
  const subtotalCents = items.reduce((a, i) => a + Math.round(i.price * i.quantity * 100), 0);
  const calc = checkoutTotals({ subtotalCents, discountCents, shippingCents, isPickup, country: "CA", province });
  assert.equal(calc.ok, true);
  return {
    id: "chk123",
    items,
    totals: calc.totals,
    taxBreakdown: calc.taxBreakdown,
    shippingApparelSurcharge: apparelSurcharge,
    promoCode: discountCents ? { code: "SAVE", discountAmount: discountCents / 100 } : null,
  };
}

function checkSplit(order) {
  const parts = splitOrderIfNeeded(order);
  assert.equal(parts.length, 2);
  const parent = order.taxBreakdown;
  const sumC = (f) => parts.reduce((a, p) => a + f(p), 0);
  assert.equal(sumC((p) => toCents(p.totals.tax)), toCents(order.totals.tax), "part taxes add up");
  assert.equal(sumC((p) => toCents(p.totals.grandTotal)), toCents(order.totals.grandTotal), "part totals add up");
  assert.equal(sumC((p) => toCents(p.taxBreakdown.total)), toCents(parent.total));
  assert.equal(sumC((p) => toCents(p.taxBreakdown.taxableBase)), toCents(parent.taxableBase));
  assert.equal(sumC((p) => toCents(p.taxBreakdown.federalTotal)), toCents(parent.federalTotal));
  assert.equal(sumC((p) => toCents(p.taxBreakdown.provincialTotal)), toCents(parent.provincialTotal));
  parent.lines.forEach((l, j) => {
    assert.equal(sumC((p) => toCents(p.taxBreakdown.lines[j].amount)), toCents(l.amount), `${l.code} adds up`);
    if (l.code === "HST") {
      assert.equal(sumC((p) => toCents(p.taxBreakdown.lines[j].federalPart)), toCents(l.federalPart));
      assert.equal(sumC((p) => toCents(p.taxBreakdown.lines[j].provincialPart)), toCents(l.provincialPart));
    }
  });
  for (const p of parts) {
    assert.equal(p.taxBreakdown.province, parent.province);
    assert.equal(p.taxBreakdown.basis, parent.basis);
    assert.equal(toCents(p.totals.tax), toCents(p.taxBreakdown.total));
    assert.deepEqual(p.parentTaxBreakdown, parent);
    assert.deepEqual(p.parentTotals, order.totals);
    // The part's own taxable amount (its products after discount + its shipping).
    assert.equal(toCents(p.taxBreakdown.taxableBase), toCents(p.totals.discountedSubtotal) + toCents(p.totals.shipping));
    checkBreakdown(p.taxBreakdown);
  }
  return parts;
}

test("split order (print + apparel), Ontario: every part has its own breakdown, adding up to the parent", () => {
  const parts = checkSplit(mixedOrder({ province: "ON", printPrice: 33.33, printQty: 1, apparelPrice: 12.37, apparelQty: 7, shippingCents: 2599, apparelSurcharge: 10 }));
  assert.equal(parts[0].taxBreakdown.lines[0].code, "HST");
  assert.equal(parts[1].splitType, "APPAREL");
});

test("split orders add up exactly in every province, with discounts and odd cents", () => {
  for (const province of PROVINCE_CODES) {
    checkSplit(mixedOrder({ province, printPrice: 1234.57, printQty: 1, apparelPrice: 0.01, apparelQty: 3, discountCents: 1999, shippingCents: 1501, apparelSurcharge: 10 }));
    checkSplit(mixedOrder({ province, printPrice: 33.33, printQty: 3, apparelPrice: 17.77, apparelQty: 11, shippingCents: 0 }));
    checkSplit(mixedOrder({ province, printPrice: 9.99, printQty: 1, apparelPrice: 5.55, apparelQty: 1, discountCents: 333, isPickup: true }));
  }
  // Collect switch off: the parts carry GST only.
  const settings = resolveTaxSettings({ provinces: { BC: { collect: false } } });
  const o = mixedOrder({ province: "BC", printPrice: 50, printQty: 1, apparelPrice: 10, apparelQty: 5 });
  const calc = checkoutTotals({ subtotalCents: 10000, country: "CA", province: "BC", settings });
  const parts = checkSplit({ ...o, totals: calc.totals, taxBreakdown: calc.taxBreakdown });
  assert.ok(parts.every((p) => p.taxBreakdown.lines.length === 1 && p.taxBreakdown.lines[0].code === "GST"));
});

test("allocateTaxBreakdown returns null for old orders (flat tax, no breakdown)", () => {
  assert.equal(allocateTaxBreakdown(null, [1, 2]), null);
  // Old orders still split as before (tax shared by amount), with no breakdown added.
  const parts = splitOrderIfNeeded({
    id: "old1",
    items: [{ productId: "1234", price: 10, quantity: 1 }, { productId: "t", price: 10, quantity: 1, isApparel: true }],
    totals: { subtotal: "20.00", discount: "0.00", discountedSubtotal: "20.00", shipping: "0.00", tax: "2.60", grandTotal: "22.60" },
  });
  assert.deepEqual(parts.map((p) => p.totals.tax), ["1.30", "1.30"]);
  assert.ok(parts.every((p) => p.taxBreakdown === undefined && p.parentTaxBreakdown === undefined));
});

test("single-group orders keep the whole breakdown as it is", () => {
  const calc = checkoutTotals({ subtotalCents: 4999, shippingCents: 1000, country: "CA", province: "MB" });
  const [only] = splitOrderIfNeeded({ id: "one", items: [{ productId: "1234", price: 49.99, quantity: 1 }], totals: calc.totals, taxBreakdown: calc.taxBreakdown });
  assert.deepEqual(only.taxBreakdown, calc.taxBreakdown);
  assert.equal(only.parentTaxBreakdown, undefined);
});

// ---------------------------------------------------------------------------------------------
// Stripe Checkout line items

test("Stripe: one line per tax, names include the province", () => {
  const names = (province) => {
    const c = checkoutTotals({ subtotalCents: 10000, shippingCents: 1000, country: "CA", province });
    return stripeLineItemsFor({ totals: c.totals, taxBreakdown: c.taxBreakdown }, { shippingName: "Shipping: Ground" }).map((l) => l.price_data.product_data.name);
  };
  assert.deepEqual(names("BC"), ["Print Order Subtotal", "Shipping: Ground", "GST 5%", "PST 7% (British Columbia)"]);
  assert.deepEqual(names("QC"), ["Print Order Subtotal", "Shipping: Ground", "GST 5%", "QST 9.975% (Quebec)"]);
  assert.deepEqual(names("ON"), ["Print Order Subtotal", "Shipping: Ground", "HST 13% (Ontario)"]);
  assert.deepEqual(names("MB").slice(2), ["GST 5%", "RST 7% (Manitoba)"]);
  assert.deepEqual(names("AB").slice(2), ["GST 5%"]);
});

test("Stripe line items always add up to grandTotal to the cent", () => {
  let seed = 11;
  const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  for (let i = 0; i < 2000; i++) {
    const province = PROVINCE_CODES[i % PROVINCE_CODES.length];
    const subtotalCents = 1 + Math.floor(rnd() * 3000000);
    const discountCents = rnd() < 0.3 ? Math.floor(rnd() * subtotalCents) : 0;
    const isPickup = rnd() < 0.2;
    const shippingCents = rnd() < 0.3 ? 0 : Math.floor(rnd() * 9000);
    const c = checkoutTotals({ subtotalCents, discountCents, shippingCents, isPickup, country: "CA", province });
    const lines = stripeLineItemsFor({ totals: c.totals, taxBreakdown: c.taxBreakdown });
    assert.equal(stripeLineItemsTotalCents(lines), toCents(c.totals.grandTotal), `${province} ${subtotalCents}`);
    assert.ok(lines.every((l) => Number.isInteger(l.price_data.unit_amount) && l.price_data.unit_amount >= 0 && l.price_data.currency === "cad"));
  }
  // Pending orders from before per-province tax keep their one tax line (resume).
  const old = stripeLineItemsFor({ totals: { discountedSubtotal: "100.00", shipping: "10.00", tax: "14.30", grandTotal: "124.30" } });
  assert.equal(old.length, 3);
  assert.equal(old[2].price_data.product_data.name, "HST/GST Sales Tax");
  assert.equal(stripeLineItemsTotalCents(old), 12430);
});

test("the breakdown is plain JSON (safe for Firestore and client components)", () => {
  const c = checkoutTotals({ subtotalCents: 123457, discountCents: 1000, shippingCents: 1999, country: "CA", province: "QC" });
  assert.deepEqual(JSON.parse(JSON.stringify(c.taxBreakdown)), c.taxBreakdown);
  assert.deepEqual(Object.keys(c.taxBreakdown).sort(), ["basis", "country", "federalTotal", "lines", "province", "provinceName", "provincialTotal", "ratesVersion", "taxableBase", "total", "version"].sort());
});
