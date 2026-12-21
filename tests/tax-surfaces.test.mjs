// node --test tests/tax-surfaces.test.mjs   (pure logic: admin tax settings, registration numbers,
// tax lines shown on orders, the tax report; no database)
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_TAX_SETTINGS, PROVINCE_CODES, TAX_RATES_VERSION, checkoutTotals, publicTaxRates, resolveTaxSettings, settingsFromPublicRates, toCents,
} from "../lib/tax.js";
import {
  cleanRegistrationNumber, officialTaxForm, parseRatePercent, readRegistration, registrationNumbersFor, taxSettingsForm, validateTaxSettingsInput,
} from "../lib/tax-admin.js";
import { LEGACY_TAX_LABEL, orderTaxLines, taxPlaceNote } from "../lib/tax-display.js";
import { buildTaxReport, isTestTaxOrder, orderTaxFigures, taxReportCsv, taxReportStatus } from "../lib/tax-report.js";
import { splitOrderIfNeeded } from "../lib/order-splitter.js";
import { stripeCustomTextFor } from "../lib/checkout-stripe-lines.js";

const NOW = new Date("2026-12-20T15:00:00Z");

// ------------------------------------------------------------------------------------------------
// Settings form and validation

test("rates are parsed from the digits, 0 to 20 with at most 3 decimals", () => {
  assert.equal(parseRatePercent("5"), 5000);
  assert.equal(parseRatePercent("9.975"), 9975);
  assert.equal(parseRatePercent("13"), 13000);
  assert.equal(parseRatePercent("7.5"), 7500);
  assert.equal(parseRatePercent("0"), 0);
  assert.equal(parseRatePercent("20"), 20000);
  assert.equal(parseRatePercent(" 14 % "), 14000);
  for (const bad of ["20.001", "21", "-1", "9.9751", "abc", "", "1e1", "5,5", null, undefined, "100"]) {
    assert.equal(parseRatePercent(bad), null, `rejects ${bad}`);
  }
});

test("the form of the default settings is the official table and validates back to the defaults", () => {
  const form = officialTaxForm();
  assert.equal(form.gstRatePercent, "5");
  assert.deepEqual(form.provinces.QC, { ratePercent: "9.975", collect: true });
  assert.deepEqual(form.provinces.ON, { ratePercent: "13" });
  assert.deepEqual(form.provinces.NS, { ratePercent: "14" });
  assert.equal(form.provinces.AB, undefined); // GST only: nothing to edit
  const { doc, error } = validateTaxSettingsInput(form, { now: NOW });
  assert.equal(error, undefined);
  assert.equal(doc.ratesVersion, TAX_RATES_VERSION);
  const back = resolveTaxSettings(doc);
  assert.deepEqual(back.provinces, DEFAULT_TAX_SETTINGS.provinces);
  assert.equal(back.gstRate, DEFAULT_TAX_SETTINGS.gstRate);
  assert.deepEqual(taxSettingsForm(back, doc.registration), form);
});

test("a change is saved exactly, marked as custom, and a collect switch off charges GST only", () => {
  const form = officialTaxForm();
  form.provinces.BC = { ratePercent: "7", collect: false };
  form.provinces.ON = { ratePercent: "13.5" };
  const { doc } = validateTaxSettingsInput(form, { now: NOW });
  assert.equal(doc.ratesVersion, "custom 2026-12-20");
  assert.deepEqual(doc.provinces.BC, { rate: 7000, collect: false });
  assert.deepEqual(doc.provinces.ON, { rate: 13500 });
  const s = resolveTaxSettings(doc);
  const bc = checkoutTotals({ subtotalCents: 10000, isPickup: false, country: "CA", province: "BC", settings: s });
  assert.deepEqual(bc.taxBreakdown.lines.map((l) => [l.code, l.amount]), [["GST", 5]]);
  const on = checkoutTotals({ subtotalCents: 10000, isPickup: false, country: "CA", province: "ON", settings: s });
  assert.equal(on.taxBreakdown.lines[0].amount, 13.5);
});

test("validation refuses bad input instead of guessing", () => {
  const ok = () => officialTaxForm();
  const bad = (mutate, re) => {
    const f = ok();
    mutate(f);
    const r = validateTaxSettingsInput(f, { now: NOW });
    assert.ok(r.error, "should refuse");
    if (re) assert.match(r.error, re);
  };
  assert.ok(validateTaxSettingsInput(null).error);
  assert.ok(validateTaxSettingsInput([]).error);
  bad((f) => { f.gstRatePercent = "0"; }, /GST rate/);
  bad((f) => { f.gstRatePercent = "25"; }, /GST rate/);
  bad((f) => { f.provinces.QC.ratePercent = "9.9755"; }, /Quebec QST/);
  bad((f) => { f.provinces.SK.ratePercent = "21"; }, /Saskatchewan PST/);
  bad((f) => { delete f.provinces.MB; }, /Manitoba RST/);
  bad((f) => { f.provinces.BC.collect = "yes"; }, /British Columbia/);
  bad((f) => { f.provinces.ON.ratePercent = "4"; }, /below the GST/);
  bad((f) => { f.provinces.NB.ratePercent = ""; }, /New Brunswick HST/);
  bad((f) => { f.registration.gstHst = "12345"; }, /GST\/HST number/);
  bad((f) => { f.registration.qst = "123456789 RT0001"; }, /QST number/);
  bad((f) => { f.registration.bcPst = "<script>"; }, /BC PST/);
});

test("registration numbers are tidied, and shown only where they belong", () => {
  assert.deepEqual(cleanRegistrationNumber("gstHst", " 123456789rt0001 "), { value: "123456789 RT0001" });
  assert.deepEqual(cleanRegistrationNumber("gstHst", "123456789 RT 0001"), { value: "123456789 RT0001" });
  assert.deepEqual(cleanRegistrationNumber("qst", "1234567890tq0001"), { value: "1234567890 TQ0001" });
  assert.deepEqual(cleanRegistrationNumber("bcPst", "pst-1234-5678"), { value: "PST-1234-5678" });
  assert.deepEqual(cleanRegistrationNumber("skPst", ""), { value: "" });
  assert.deepEqual(readRegistration({ gstHst: "junk", qst: "1234567890 TQ0001", other: "x" }), { gstHst: "", qst: "1234567890 TQ0001", bcPst: "", skPst: "", mbRst: "" });

  const reg = { gstHst: "123456789 RT0001", qst: "1234567890 TQ0001", bcPst: "PST-1234-5678", skPst: "1234567", mbRst: "123456-7" };
  const orderIn = (province, settings = DEFAULT_TAX_SETTINGS) => ({ taxBreakdown: checkoutTotals({ subtotalCents: 10000, country: "CA", province, settings }).taxBreakdown });
  const keys = (o, r = reg) => registrationNumbersFor(o, r).map((x) => x.key);
  assert.deepEqual(keys(orderIn("ON")), ["gstHst"]);
  assert.deepEqual(keys(orderIn("AB")), ["gstHst"]);
  assert.deepEqual(keys(orderIn("QC")), ["gstHst", "qst"]);
  assert.deepEqual(keys(orderIn("BC")), ["gstHst", "bcPst"]);
  assert.deepEqual(keys(orderIn("SK")), ["gstHst", "skPst"]);
  assert.deepEqual(keys(orderIn("MB")), ["gstHst", "mbRst"]);
  // BC PST switched off: no PST charged, so no BC PST number.
  const off = resolveTaxSettings({ provinces: { BC: { collect: false } } });
  assert.deepEqual(keys(orderIn("BC", off)), ["gstHst"]);
  // Older order (no breakdown): the GST/HST number only. Nothing set: nothing shown.
  assert.deepEqual(keys({ totals: { tax: "13.00" } }), ["gstHst"]);
  assert.deepEqual(keys(orderIn("QC"), {}), []);
});

test("Stripe custom text shows only a well-formed GST/HST number", () => {
  assert.equal(stripeCustomTextFor(null), null);
  assert.equal(stripeCustomTextFor({ gstHst: "" }), null);
  assert.equal(stripeCustomTextFor({ gstHst: "bad" }), null);
  assert.deepEqual(stripeCustomTextFor({ gstHst: "123456789 RT0001" }), { submit: { message: "Apex Workwear GST/HST No. 123456789 RT0001" } });
});

test("the public rates (with the footer's registration number) still give the server's settings", () => {
  const s = resolveTaxSettings({ provinces: { QC: { collect: false }, NS: { rate: 15000 } } });
  const body = { ...publicTaxRates(s), registration: { gstHst: "123456789 RT0001" } };
  const back = settingsFromPublicRates(JSON.parse(JSON.stringify(body)));
  assert.deepEqual(back.provinces, s.provinces);
  // The cart estimate (same function, rates from the public body) = what the checkout charges.
  for (const province of PROVINCE_CODES) {
    const a = checkoutTotals({ subtotalCents: 123457, discountCents: 1111, shippingCents: 1999, country: "CA", province, settings: s });
    const b = checkoutTotals({ subtotalCents: 123457, discountCents: 1111, shippingCents: 1999, country: "CA", province, settings: back });
    assert.deepEqual(b.totals, a.totals);
  }
});

// ------------------------------------------------------------------------------------------------
// Tax lines shown on orders

test("orders show their saved lines; older orders show the flat 13% line", () => {
  const bc = checkoutTotals({ subtotalCents: 10000, shippingCents: 1000, country: "CA", province: "BC" });
  const lines = orderTaxLines({ taxBreakdown: bc.taxBreakdown, totals: bc.totals });
  assert.deepEqual(lines.map((l) => [l.label, l.amount]), [["GST 5%", 5.5], ["PST 7% (British Columbia)", 7.7]]);
  const on = checkoutTotals({ subtotalCents: 10000, isPickup: true, country: "", province: "" });
  const onLines = orderTaxLines({ taxBreakdown: on.taxBreakdown });
  assert.deepEqual(onLines, [{ key: "HST", label: "HST 13% (Ontario)", amount: 13, federalPart: 5, provincialPart: 8 }]);
  assert.equal(taxPlaceNote({ taxBreakdown: on.taxBreakdown }), "Ontario (store pickup)");
  // Older orders: one GST/HST line; the rate only when the amounts show a whole percent.
  assert.deepEqual(orderTaxLines({ totals: { tax: "14.30" } }), [{ key: "LEGACY_HST", label: LEGACY_TAX_LABEL, amount: 14.3 }]);
  assert.equal(LEGACY_TAX_LABEL, "GST/HST");
  assert.equal(orderTaxLines({ totals: { subtotal: "100.00", discount: "0.00", shipping: "10.00", tax: "14.30" } })[0].label, "GST/HST 13%");
  // An Alberta order from before 2026-12-17 paid 5% GST: never labelled "HST 13%".
  assert.equal(orderTaxLines({ totals: { discountedSubtotal: "100.00", shipping: "0.00", tax: "5.00" } })[0].label, "GST/HST 5%");
  assert.equal(orderTaxLines({ totals: { discountedSubtotal: "99.99", shipping: "0.01", tax: "15.00" } })[0].label, "GST/HST 15%");
  assert.equal(orderTaxLines({ totals: { discountedSubtotal: "100.00", shipping: "0.00", tax: "7.77" } })[0].label, "GST/HST");
  assert.deepEqual(orderTaxLines({ totals: {} }), []);
  assert.equal(taxPlaceNote({ totals: { tax: "1" } }), "");
  // A split part can show the whole checkout's lines.
  assert.deepEqual(orderTaxLines({ parentTaxBreakdown: bc.taxBreakdown }, { useParent: true }).length, 2);
});

// ------------------------------------------------------------------------------------------------
// Tax report

const paidAt = (iso) => ({ _seconds: Math.floor(Date.parse(iso) / 1000), _nanoseconds: 0 });

function newOrder(id, { province, subtotalCents, shippingCents = 0, discountCents = 0, isPickup = false, when = "2026-12-21T17:00:00Z", extra = {} }) {
  const calc = checkoutTotals({ subtotalCents, discountCents, shippingCents, isPickup, country: "CA", province });
  assert.equal(calc.ok, true);
  return { id, paymentStatus: "paid", status: "pending_submission", stripeSessionId: `cs_live_${id}`, totals: calc.totals, taxBreakdown: calc.taxBreakdown, paidAt: paidAt(when), ...extra };
}

test("test, unpaid and cancelled orders are classified", () => {
  assert.equal(isTestTaxOrder({ paymentMethod: "mock_stripe" }), true);
  assert.equal(isTestTaxOrder({ stripeSessionId: "cs_test_a1" }), true);
  assert.equal(isTestTaxOrder({ stripeSessionId: "cs_live_a1" }), false);
  assert.equal(taxReportStatus({ paymentStatus: "pending" }), "unpaid");
  assert.equal(taxReportStatus({ status: "payment_pending" }), "unpaid");
  assert.equal(taxReportStatus({ paymentStatus: "refunded", status: "completed" }), "cancelled");
  assert.equal(taxReportStatus({ paymentStatus: "paid", status: "cancelled" }), "cancelled");
  assert.equal(taxReportStatus({ paymentStatus: "paid", status: "shipped" }), "paid");
});

test("an order's figures: HST parts, provincial taxes by province, legacy flat tax", () => {
  const qc = orderTaxFigures(newOrder("q", { province: "QC", subtotalCents: 10000, shippingCents: 1000 }));
  assert.deepEqual([qc.taxable, qc.gst, qc.qst, qc.totalTax, qc.gstHstToCra], [11000, 550, 1097, 1647, 550]);
  const sk = orderTaxFigures(newOrder("s", { province: "SK", subtotalCents: 10000 }));
  assert.deepEqual([sk.gst, sk.skPst, sk.bcPst], [500, 600, 0]);
  const bc = orderTaxFigures(newOrder("b", { province: "BC", subtotalCents: 10000 }));
  assert.deepEqual([bc.gst, bc.bcPst, bc.skPst], [500, 700, 0]);
  const mb = orderTaxFigures(newOrder("m", { province: "MB", subtotalCents: 10000 }));
  assert.deepEqual([mb.gst, mb.mbRst], [500, 700]);
  const ns = orderTaxFigures(newOrder("n", { province: "NS", subtotalCents: 3333 }));
  assert.deepEqual([ns.hst, ns.hstFederal, ns.hstProvincial, ns.gstHstToCra], [467, 167, 300, 467]);
  const legacy = orderTaxFigures({ totals: { subtotal: "100.00", discount: "10.00", discountedSubtotal: "90.00", shipping: "10.00", tax: "13.00", grandTotal: "113.00" } });
  assert.deepEqual([legacy.taxable, legacy.legacyHst, legacy.totalTax, legacy.hst, legacy.gstHstToCra, legacy.grandTotal], [10000, 1300, 1300, 0, 1300, 11300]);
});

test("the report counts each saved part once, keeps tests / unpaid / cancelled out, and adds up", () => {
  // A mixed cart split into print + apparel parts, shipped to BC with a discount.
  const items = [
    { productId: "1234", name: "Business cards", price: 45.5, quantity: 2 },
    { productId: "ss-tee", name: "Tee", price: 12.37, quantity: 7, isApparel: true },
  ];
  const subtotalCents = items.reduce((a, i) => a + Math.round(i.price * i.quantity * 100), 0);
  const calc = checkoutTotals({ subtotalCents, discountCents: 1234, shippingCents: 1899, country: "CA", province: "BC" });
  const parent = { id: "mix1", items, totals: calc.totals, taxBreakdown: calc.taxBreakdown, promoCode: { code: "X", discountAmount: 12.34 }, paymentStatus: "paid", stripeSessionId: "cs_live_mix1", paidAt: paidAt("2026-12-22T15:00:00Z") };
  const parts = splitOrderIfNeeded(parent);
  assert.equal(parts.length, 2);

  const on = newOrder("on1", { province: "ON", subtotalCents: 10000, isPickup: true });
  const qc = newOrder("qc1", { province: "QC", subtotalCents: 25000, shippingCents: 1500, when: "2027-01-03T15:00:00Z" });
  const legacy = { id: "old1", paymentStatus: "paid", status: "completed", isPickup: true, totals: { subtotal: "50.00", discount: "0.00", discountedSubtotal: "50.00", shipping: "0.00", tax: "6.50", grandTotal: "56.50" }, paidAt: paidAt("2026-12-10T15:00:00Z") };
  const refunded = newOrder("ref1", { province: "AB", subtotalCents: 20000, extra: { paymentStatus: "refunded" } });
  const testMock = newOrder("t1", { province: "ON", subtotalCents: 99999, extra: { paymentMethod: "mock_stripe" } });
  const testStripe = newOrder("t2", { province: "ON", subtotalCents: 99999, extra: { stripeSessionId: "cs_test_zzz" } });
  const unpaid = newOrder("u1", { province: "ON", subtotalCents: 99999, extra: { paymentStatus: "pending" } });
  const outside = newOrder("x1", { province: "ON", subtotalCents: 99999, when: "2027-02-01T15:00:00Z" });
  // Toronto month: 2026-12-01 03:00 UTC is still November 30 in Toronto.
  const novInToronto = newOrder("nov", { province: "ON", subtotalCents: 1000, when: "2026-12-01T03:00:00Z" });

  const all = [...parts, on, qc, legacy, refunded, testMock, testStripe, unpaid, outside, novInToronto, null];
  const r = buildTaxReport(all, { from: "2026-12-01", to: "2027-01-31" });

  assert.deepEqual(r.months.map((m) => m.month), ["2026-12", "2027-01"]);
  const dec = r.months[0];
  assert.equal(dec.orders, 3); // split checkout (2 parts) + ON pickup + legacy
  assert.equal(dec.parts, 4);
  // The split parts add up exactly to the whole checkout's lines.
  const gstC = parts.reduce((a, p) => a + toCents(p.taxBreakdown.lines[0].amount), 0);
  assert.equal(gstC, toCents(calc.taxBreakdown.lines[0].amount));
  assert.equal(toCents(dec.gst), toCents(calc.taxBreakdown.lines[0].amount));
  assert.equal(toCents(dec.bcPst), toCents(calc.taxBreakdown.lines[1].amount));
  assert.equal(toCents(dec.hst), 1300);
  assert.equal(toCents(dec.hstFederal), 500);
  assert.equal(toCents(dec.hstProvincial), 800);
  assert.equal(toCents(dec.legacyHst), 650);
  assert.equal(toCents(dec.totalTax), toCents(calc.taxBreakdown.total) + 1300 + 650);
  assert.equal(toCents(dec.grandTotal), toCents(calc.totals.grandTotal) + toCents(on.totals.grandTotal) + 5650);
  assert.equal(toCents(dec.taxable), toCents(calc.taxBreakdown.taxableBase) + 10000 + 5000);
  // Refunded: its own column, not in the totals.
  assert.equal(dec.cancelled.orders, 1);
  assert.equal(toCents(dec.cancelled.totalTax), 1000);
  assert.equal(r.cancelled.list.length, 1);
  assert.equal(r.cancelled.list[0].status, "refunded");

  const jan = r.months[1];
  assert.deepEqual([jan.orders, toCents(jan.gst), toCents(jan.qst)], [1, 1325, toCents(qc.taxBreakdown.lines[1].amount)]);

  // Totals = sum of months, to the cent, for every column.
  for (const c of r.columns) {
    assert.equal(toCents(r.totals[c.key]), r.months.reduce((a, m) => a + toCents(m[c.key]), 0), c.key);
    assert.equal(toCents(r.totals[c.key]), r.provinces.reduce((a, p) => a + toCents(p[c.key]), 0), `${c.key} by province`);
  }
  assert.equal(r.totals.orders, 4);
  assert.deepEqual(r.provinces.map((p) => p.province), ["BC", "ON", "QC"]);
  assert.equal(r.provinces.find((p) => p.province === "ON").orders, 2); // pickup + legacy pickup
  assert.deepEqual(r.excluded, { test: 2, unpaid: 1, noDate: 0 });

  // November in Toronto shows up in a November report only.
  const nov = buildTaxReport(all, { from: "2026-11-01", to: "2026-11-30" });
  assert.deepEqual(nov.months.map((m) => [m.month, m.orders]), [["2026-11", 1]]);

  const csv = taxReportCsv(r);
  assert.match(csv, /^"Apex Workwear sales tax report, paid orders 2026-12-01 to 2027-01-31/);
  assert.match(csv, /\r\n2026-12,3,4,/);
  assert.match(csv, /\r\nBC,British Columbia,1,2,/);
  assert.match(csv, /\r\nref1,,2026-12-21,refunded,10\.00,210\.00\r\n/);
  assert.ok(!csv.includes("t1") && !csv.includes("cs_test"));
});

test("the report refuses a bad date range", () => {
  assert.ok(buildTaxReport([], { from: "2026-12-31", to: "2026-12-01" }).error);
  assert.ok(buildTaxReport([], { from: "2026-12", to: "2026-12-31" }).error);
  assert.ok(buildTaxReport([], {}).error);
  const empty = buildTaxReport([], { from: "2026-12-01", to: "2026-12-31" });
  assert.deepEqual([empty.months, empty.provinces, empty.totals.orders], [[], [], 0]);
});
