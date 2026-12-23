// node --test tests/mixed-shipping.test.mjs
// SinaLite print + apparel carts: the apparel's shipping priced by delivery address
// (lib/shipping-rules.js, lib/shipping-rates.js). SinaLite's own rates, the shipping method saved
// on the order and the SinaLite order payload must not change. Runs the real computeShippingRates
// and formatSinaliteOrderPayload with fake SinaLite / eShipper / database modules: no network, no
// writes, nothing is sent anywhere.
import { test } from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

const root = new URL("../", import.meta.url);
const zonesUrl = new URL("lib/shipping-zones.js", root).href;
const js = (code) => `data:text/javascript,${encodeURIComponent(code)}`;

// What the fakes do is set per test through globalThis.__mixed.
const fake = globalThis.__mixed = {
  sinaliteBody: [],
  sinaliteDelayMs: 0,
  sinaliteCalls: [],
  eshipperConfigured: true,
  eshipperQuotes: async () => [],
  eshipperCalls: 0,
  packed: { count: 1, packages: [{ lengthCm: 40, widthCm: 30, heightCm: 15, weightKg: 2 }], tooMany: false },
};
const FAKES = {
  "@/lib/sinalite": js(`
    const f = globalThis.__mixed;
    export async function getShippingEstimate(items, info) {
      f.sinaliteCalls.push({ items: JSON.parse(JSON.stringify(items)), info: { ...info }, at: Date.now() });
      if (f.sinaliteDelayMs) await new Promise((r) => setTimeout(r, f.sinaliteDelayMs));
      return { body: f.sinaliteBody };
    }
    export async function placeOrder() { throw new Error("placeOrder must never be called in tests"); }
  `),
  "@/lib/firebase-admin": js("export const adminDb = null; export const adminAuth = null; export default {};"),
  "firebase-admin/firestore": js("export const FieldValue = { serverTimestamp: () => null, increment: (n) => n, arrayUnion: (...a) => a };"),
  "@/lib/eshipper": js(`
    const f = globalThis.__mixed;
    export async function eshipperConfigured() { return f.eshipperConfigured; }
    export async function eshipperQuotes(req) { f.eshipperCalls += 1; f.eshipperStartedAt = Date.now(); return f.eshipperQuotes(req); }
  `),
  "@/lib/shipping-zones-store": js(`
    import { DEFAULT_SHIPPING_ZONES } from ${JSON.stringify(zonesUrl)};
    export async function getShippingZones() {
      if (globalThis.__mixed.zonesThrow) throw new Error("settings read failed");
      return { ...DEFAULT_SHIPPING_ZONES };
    }
  `),
  "@/lib/shipping-weights": js(`
    const f = globalThis.__mixed;
    export async function cartPackages() {
      if (f.packedThrow) throw new Error("products read failed");
      return JSON.parse(JSON.stringify(f.packed));
    }
  `),
  "@/lib/emails": js("export async function sendOrderConfirmationEmail() { throw new Error('no email in tests'); }"),
  "@/lib/stripe": js("export async function getStripeConfig() { throw new Error('no Stripe in tests'); }"),
  "@/lib/upload-promote-server": js("export function schedulePaidOrderUploads() {}"),
  "@/lib/artwork": js("export function printFilesOf(item) { return Array.isArray(item?.files) ? item.files : []; }"),
};
registerHooks({
  resolve(specifier, context, next) {
    if (FAKES[specifier]) return { url: FAKES[specifier], shortCircuit: true };
    if (specifier.startsWith("@/")) {
      const p = specifier.slice(2);
      return next(new URL(/\.[cm]?js$/.test(p) ? p : `${p}.js`, root).href, context);
    }
    return next(specifier, context);
  },
});

process.env.SHIPPING_QUOTE_SECRET = "test-quote-secret-mixed-shipping";
delete process.env.CRON_SECRET;

const rules = await import("../lib/shipping-rules.js");
const zones = await import("../lib/shipping-zones.js");
const { computeShippingRates } = await import("../lib/shipping-rates.js");
const { freeShippingWaived } = await import("../lib/free-shipping-rules.js");
const { splitOrderIfNeeded } = await import("../lib/order-splitter.js");
const { formatSinaliteOrderPayload } = await import("../lib/order-finalize.js");
const { shippingCostFor } = await import("../lib/order-profit.js");
const ship = await import("../lib/eshipper-shipments.js");

const {
  SINALITE_CART_APPAREL_LOCAL_FLAT, SINALITE_CART_APPAREL_FALLBACK_FLAT, cheapestOption, combineSinaliteWithApparel,
  mixedCartApparelSurcharge, apparelShippingAdminNote,
} = rules;

// ── Fixtures ─────────────────────────────────────────────────────────────────────────────────
const SINALITE_BODY = [["UPS", "Standard", "21.99", "3-5"], ["UPS", "Express Saver", 39.5, 2], ["Canpar", "Canpar Ground", "18.7", null]];
const printItem = { productId: "1234", name: "Business Cards", price: 40, quantity: 1, selectedOptionMap: { 1: 2, 5: 9 }, priceKind: "print" };
const apparelItem = { productId: "ss-5678", name: "Tee", price: 20, quantity: 3, isApparel: true, priceKind: "ss" };
const LOCAL = { ShipFName: "Test", ShipLName: "Buyer", ShipAddr: "1 Test St", ShipCity: "Mississauga", ShipState: "ON", ShipZip: "L4W 4K1", ShipCountry: "CA" };
const FAR = { ShipFName: "Test", ShipLName: "Buyer", ShipAddr: "1 Test St", ShipCity: "Vancouver", ShipState: "BC", ShipZip: "V6B 1A1", ShipCountry: "CA" };
// Pre-tax 20 (17 + 2 + 1) → 22.00 with the 10% markup; the other is dearer and slower.
const QUOTES = [
  { carrierName: "Canpar", serviceId: 11, serviceName: "Ground", transitDays: "4", baseCharge: 17, fuelSurcharge: 2, surcharges: [{ name: "Residential", amount: 1 }], totalCharge: 22.6, taxes: [{ name: "GST", amount: 2.6 }], currency: "CAD" },
  { carrierName: "UPS", serviceId: 33, serviceName: "Express Saver", transitDays: "1", totalCharge: 50, taxes: [] },
];
const SINALITE_FIELDS = ["serviceName", "classType", "classId", "deliveryDays"];
const sinaliteView = (rates) => rates.map((r) => Object.fromEntries(SINALITE_FIELDS.filter((k) => k in r).map((k) => [k, r[k]])));

function reset(over = {}) {
  Object.assign(fake, {
    sinaliteBody: SINALITE_BODY, sinaliteDelayMs: 0, sinaliteCalls: [], eshipperConfigured: true,
    eshipperQuotes: async () => QUOTES, eshipperCalls: 0, eshipperStartedAt: 0, zonesThrow: false, packedThrow: false,
    packed: { count: 1, packages: [{ lengthCm: 40, widthCm: 30, heightCm: 15, weightKg: 2 }], tooMany: false },
  }, over);
  // Each test its own eShipper answers (lib/shipping-guard.js caches them per address and parcels).
  globalThis.__apexShippingGuard?.quotes?.clear?.();
}

async function sinaliteOnly(address) {
  reset();
  const r = await computeShippingRates([printItem], address, { priced: true });
  assert.ok(r.rates, JSON.stringify(r));
  return r.rates;
}

// ── Pure rules ───────────────────────────────────────────────────────────────────────────────
test("amounts are named constants: local flat $10, fallback flat $25", () => {
  assert.equal(SINALITE_CART_APPAREL_LOCAL_FLAT, 10);
  assert.equal(SINALITE_CART_APPAREL_FALLBACK_FLAT, 25);
  assert.deepEqual(rules.APPAREL_SHIPPING_SOURCES, ["local_flat", "eshipper", "fallback_flat"]);
});

test("cheapestOption: lowest price, a tie goes to the first, none gives null", () => {
  assert.equal(cheapestOption([]), null);
  assert.equal(cheapestOption(null), null);
  const a = { price: 12 }, b = { price: 9 }, c = { price: 9 };
  assert.equal(cheapestOption([a, b, c]), b);
  assert.equal(cheapestOption([{ price: "x" }, a]), a);
});

test("combineSinaliteWithApparel keeps every SinaLite field and adds the apparel to the cent", () => {
  const sl = [
    { serviceName: "UPS Standard", classType: "sinalite", price: 21.99, deliveryDays: "3-5" },
    { serviceName: "UPS Express Saver", classType: "sinalite", price: 39.5, deliveryDays: "2" },
    { serviceName: "Canpar Ground", classType: "sinalite", price: 18.7, deliveryDays: "3-5" },
  ];
  const before = structuredClone(sl);
  const out = combineSinaliteWithApparel(sl, { source: "eshipper", price: 23.43, serviceName: "Canpar Ground", classId: "eshipper-11", deliveryDays: "4 days", boxes: 1, token: "t" });
  assert.deepEqual(sl, before, "input not changed");
  assert.deepEqual(sinaliteView(out), sinaliteView(before));
  assert.deepEqual(out.map((r) => r.price), [45.42, 62.93, 42.13]);
  assert.ok(out.every((r) => r.apparelSurcharge === 23.43 && r.apparelQuoteToken === "t"));
  assert.deepEqual(out[0].apparelShipping, { source: "eshipper", serviceName: "Canpar Ground", classId: "eshipper-11", deliveryDays: "4 days", boxes: 1 });
  // 21.99 + 18.7 with no float drift.
  assert.equal(combineSinaliteWithApparel([{ price: 21.99 }], { source: "eshipper", price: 18.7 })[0].price, 40.69);
  // Local flat: no token.
  const local = combineSinaliteWithApparel(sl, { source: "local_flat", price: 10 });
  assert.deepEqual(local.map((r) => r.price), [31.99, 49.5, 28.7]);
  assert.ok(local.every((r) => !("apparelQuoteToken" in r)));
  // Nothing to add: unchanged.
  assert.equal(combineSinaliteWithApparel(sl, null), sl);
  assert.equal(combineSinaliteWithApparel(sl, { source: "local_flat", price: 0 }), sl);
});

test("the old $10-under-$150 rule is kept only for local in-house print + apparel carts", () => {
  assert.equal(mixedCartApparelSurcharge([{ price: 5 }], [{ price: 149.99, quantity: 1 }]), 10);
  assert.equal(mixedCartApparelSurcharge([{ price: 5 }], [{ price: 150, quantity: 1 }]), 0);
});

test("admin note says how the apparel was priced (staff only)", () => {
  assert.equal(apparelShippingAdminNote(null), "");
  assert.match(apparelShippingAdminNote({ source: "local_flat" }), /Huuneh/);
  assert.match(apparelShippingAdminNote({ source: "fallback_flat" }), /flat rate/);
  assert.equal(apparelShippingAdminNote({ source: "eshipper", serviceName: "Canpar Ground", deliveryDays: "4 days" }), "eShipper live rate: Canpar Ground, 4 days");
});

// ── Apparel quote tokens ─────────────────────────────────────────────────────────────────────
test("apparel quote token: round trip, and refused when anything differs", () => {
  const secret = "s3cret", now = 1_000_000;
  const where = { zip: "V6B 1A1", country: "CA", province: "BC", fp: "fp1" };
  const token = zones.signApparelQuoteToken({ source: "eshipper", serviceName: "Canpar Ground", classId: "eshipper-11", price: 22, deliveryDays: "4 days", ...where }, secret, now);
  const sel = { classType: "sinalite", apparelSurcharge: 22, apparelQuoteToken: token };
  assert.deepEqual(zones.apparelOptionFromToken(sel, where, secret, now + 1000), { source: "eshipper", serviceName: "Canpar Ground", classId: "eshipper-11", price: 22, deliveryDays: "4 days" });
  assert.equal(zones.apparelOptionFromToken({ ...sel, apparelSurcharge: 21 }, where, secret, now), null);
  for (const k of ["zip", "country", "province", "fp"]) {
    assert.equal(zones.apparelOptionFromToken(sel, { ...where, [k]: "X9X" }, secret, now), null, k);
  }
  assert.equal(zones.apparelOptionFromToken(sel, where, "other", now), null);
  assert.equal(zones.apparelOptionFromToken(sel, where, secret, now + zones.QUOTE_TOKEN_TTL_MS + 1), null);
  // A rate token (apparel-only carts) is not an apparel token, and the other way round.
  const rateToken = zones.signQuoteToken({ serviceName: "Canpar Ground", classId: "eshipper-11", price: 22, deliveryDays: "4 days", ...where }, secret, now);
  assert.equal(zones.apparelOptionFromToken({ ...sel, apparelQuoteToken: rateToken }, where, secret, now), null);
  assert.equal(zones.rateFromQuoteToken({ serviceName: "Canpar Ground", classId: "eshipper-11", price: 22, quoteToken: token }, where, secret, now), null);
  assert.ok(zones.rateFromQuoteToken({ serviceName: "Canpar Ground", classId: "eshipper-11", price: 22, quoteToken: rateToken }, where, secret, now));
  // Only eShipper and fallback amounts are signed; no secret: no token.
  assert.equal(zones.signApparelQuoteToken({ source: "local_flat", price: 10, ...where }, secret, now), null);
  assert.equal(zones.signApparelQuoteToken({ source: "fallback_flat", price: 25, ...where }, "", now), null);
});

// ── computeShippingRates with fake SinaLite / eShipper ───────────────────────────────────────
test("SinaLite-only cart: rates exactly as before (no apparel fields, no eShipper call)", async () => {
  const rates = await sinaliteOnly(FAR);
  assert.deepEqual(rates, [
    { serviceName: "UPS Standard", classType: "sinalite", price: 21.99, deliveryDays: "3-5" },
    { serviceName: "UPS Express Saver", classType: "sinalite", price: 39.5, deliveryDays: "2" },
    { serviceName: "Canpar Ground", classType: "sinalite", price: 18.7, deliveryDays: "3-5" },
  ]);
  assert.equal(fake.eshipperCalls, 0);
});

test("SinaLite + apparel, local address: flat $10 on every SinaLite rate, SinaLite untouched, no eShipper", async () => {
  const base = await sinaliteOnly(LOCAL);
  const baseCall = fake.sinaliteCalls[0];
  reset();
  const r = await computeShippingRates([printItem, apparelItem], LOCAL, { priced: true });
  assert.deepEqual(sinaliteView(r.rates), sinaliteView(base));
  assert.deepEqual(r.rates.map((x) => x.price), base.map((x) => Math.round((x.price + 10) * 100) / 100));
  assert.ok(r.rates.every((x) => x.apparelSurcharge === 10 && x.apparelShipping.source === "local_flat" && !x.apparelQuoteToken));
  assert.equal(fake.eshipperCalls, 0);
  // SinaLite was asked about the print only, exactly as for a print-only cart.
  assert.deepEqual(fake.sinaliteCalls, [{ ...baseCall, at: fake.sinaliteCalls[0].at }]);
});

test("SinaLite + apparel, outside the local area: eShipper's cheapest apparel price + markup, signed", async () => {
  const base = await sinaliteOnly(FAR);
  reset();
  const r = await computeShippingRates([printItem, apparelItem], FAR, { priced: true });
  assert.deepEqual(sinaliteView(r.rates), sinaliteView(base));
  assert.deepEqual(r.rates.map((x) => x.price), [43.99, 61.5, 40.7]);
  for (const x of r.rates) {
    assert.equal(x.apparelSurcharge, 22);
    assert.deepEqual(x.apparelShipping, { source: "eshipper", serviceName: "Canpar Ground", classId: "eshipper-11", deliveryDays: "4 business days", boxes: 1 });
    assert.ok(x.apparelQuoteToken);
  }
  assert.equal(fake.eshipperCalls, 1);
});

test("SinaLite and eShipper are asked at the same time, not one after the other", async () => {
  reset({ sinaliteDelayMs: 200, eshipperQuotes: async () => { await new Promise((res) => setTimeout(res, 200)); return QUOTES; } });
  const t0 = Date.now();
  const r = await computeShippingRates([printItem, apparelItem], FAR, { priced: true });
  const took = Date.now() - t0;
  assert.ok(r.rates?.length === 3);
  assert.ok(took < 380, `took ${took} ms`);
  assert.ok(fake.eshipperStartedAt - fake.sinaliteCalls[0].at < 150, "eShipper started while SinaLite was still answering");
});

test("eShipper can't price the apparel: flat $25 fallback, SinaLite rates still returned, never an error", async () => {
  const cases = {
    "not configured": { eshipperConfigured: false },
    "eShipper error": { eshipperQuotes: async () => { throw new Error("boom"); } },
    "no usable rate": { eshipperQuotes: async () => [] },
    "CAD-less quotes only": { eshipperQuotes: async () => [{ carrierName: "X", serviceId: 1, serviceName: "Y", totalCharge: 10, currency: "USD" }] },
    "too many boxes": { packed: { count: 40, packages: [], tooMany: true } },
  };
  for (const [name, over] of Object.entries(cases)) {
    reset(over);
    const r = await computeShippingRates([printItem, apparelItem], FAR, { priced: true });
    assert.ok(!r.error, `${name}: ${JSON.stringify(r)}`);
    assert.deepEqual(r.rates.map((x) => x.price), [46.99, 64.5, 43.7], name);
    assert.ok(r.rates.every((x) => x.apparelSurcharge === 25 && x.apparelShipping.source === "fallback_flat" && x.classType === "sinalite"), name);
  }
});

test("SinaLite's own no-rates error still wins in a mixed cart", async () => {
  reset({ sinaliteBody: [] });
  const r = await computeShippingRates([printItem, apparelItem], FAR, { priced: true });
  assert.equal(r.code, "shipping_no_rates");
});

test("checkout: the signed apparel price stands without asking eShipper again", async () => {
  reset({ eshipperConfigured: false });
  const cart = await computeShippingRates([printItem, apparelItem], FAR, { priced: true });
  const picked = cart.rates[1];
  assert.equal(picked.apparelSurcharge, 25);
  // eShipper is back (and cheaper) by checkout: the price the customer saw is kept, no new quote.
  reset();
  const atCheckout = await computeShippingRates([printItem, apparelItem], FAR, { priced: true, selectedRate: picked });
  const same = atCheckout.rates.find((x) => x.serviceName === picked.serviceName);
  assert.equal(same.price, picked.price);
  assert.equal(same.apparelShipping.source, "fallback_flat");
  assert.equal(fake.eshipperCalls, 0);

  // An eShipper apparel price: honoured from its token too.
  reset();
  const cart2 = await computeShippingRates([printItem, apparelItem], FAR, { priced: true });
  reset({ eshipperQuotes: async () => { throw new Error("must not be asked"); } });
  const check2 = await computeShippingRates([printItem, apparelItem], FAR, { priced: true, selectedRate: cart2.rates[0] });
  assert.equal(check2.rates[0].price, cart2.rates[0].price);
  assert.equal(check2.rates[0].apparelShipping.serviceName, "Canpar Ground");
  assert.equal(fake.eshipperCalls, 0);

  // A changed amount in the browser is not honoured: worked out again (and checkout's price check stops it).
  reset();
  const tampered = { ...cart2.rates[0], apparelSurcharge: 1, price: 22.99 };
  const check3 = await computeShippingRates([printItem, apparelItem], FAR, { priced: true, selectedRate: tampered });
  assert.equal(check3.rates[0].price, 43.99);
  assert.equal(fake.eshipperCalls, 1);
});

test("local in-house print + apparel (no SinaLite) is unchanged: shipping classes + the old small-apparel surcharge", async () => {
  reset();
  const custom = { productId: "custom-flyer", isCustom: true, price: 30, quantity: 1, priceKind: "custom" };
  const r = await computeShippingRates([custom, apparelItem], LOCAL, { priced: true });
  const expected = zones.classShippingRates({ customClasses: [], apparelClasses: [], hasCustomPrint: true, hasApparel: true, boxes: 1 })
    .map((x) => ({ ...x, price: parseFloat((x.price + 10).toFixed(2)), apparelSurcharge: 10 }));
  assert.deepEqual(r.rates, expected);
  assert.equal(fake.sinaliteCalls.length, 0);
});

// ── Free Shipping code with the by-address amount ────────────────────────────────────────────
test("Free Shipping code: apparel / print / all on a SinaLite rate with a $62.15 apparel part", () => {
  const rate = { serviceName: "UPS Standard", classType: "sinalite", price: 84.14, apparelSurcharge: 62.15 };
  const items = [{ ...printItem, lineTotal: 40 }, { ...apparelItem, lineTotal: 60 }];
  assert.deepEqual(freeShippingWaived({ rate, items, appliesTo: "apparel" }), { waived: 62.15, apparelSurcharge: 0 });
  assert.deepEqual(freeShippingWaived({ rate, items, appliesTo: "print" }), { waived: 21.99, apparelSurcharge: 62.15 });
  assert.deepEqual(freeShippingWaived({ rate, items, appliesTo: "all" }), { waived: 84.14, apparelSurcharge: 0 });
});

// ── The order: split, SinaLite payload, admin suggestion, profit ───────────────────────────────
function checkoutOrder({ withApparel }) {
  // What checkout saves for a SinaLite + apparel cart (app/api/checkout/route.js), shipping parts only.
  const rate = withApparel
    ? { serviceName: "UPS Standard", classType: "sinalite", price: 84.14, deliveryDays: "3-5", apparelSurcharge: 62.15 }
    : { serviceName: "UPS Standard", classType: "sinalite", price: 31.99, deliveryDays: "3-5", apparelSurcharge: 10 };
  return {
    id: "chk_test_1",
    items: [
      { productId: "1234", name: "Business Cards", price: 40, quantity: 1, options: { 1: 2, 5: 9 }, priceKind: "print" },
      { productId: "ss-5678", name: "Tee", price: 20, quantity: 3, isApparel: true, priceKind: "ss" },
    ],
    shippingAddress: { ...FAR, ShipEmail: "buyer@example.test", ShipPhone: "6045550100", ShipMethod: rate.serviceName },
    shippingMethod: rate.serviceName,
    shippingClassId: null,
    shippingClassType: "sinalite",
    shippingApparelSurcharge: rate.apparelSurcharge,
    shippingDeliveryDays: rate.deliveryDays,
    ...(withApparel ? { shippingApparel: { source: "eshipper", amount: 62.15, serviceName: "Canpar Ground", serviceId: "11", classId: "eshipper-11", deliveryDays: "4 days", boxes: 2 } } : {}),
    totals: { subtotal: 100, discount: 0, discountedSubtotal: 100, shipping: rate.price, tax: 0, grandTotal: 100 + rate.price },
  };
}
const partOf = (parts, key) => parts.find((p) => p.splitType === key);

test("split: the apparel part gets the whole by-address amount, the SinaLite part keeps its method", () => {
  const parts = splitOrderIfNeeded(checkoutOrder({ withApparel: true }));
  const sl = parts.find((p) => p.splitType !== "APPAREL");
  const ap = partOf(parts, "APPAREL");
  assert.equal(Number(ap.totals.shipping), 62.15);
  assert.equal(Number(sl.totals.shipping), 21.99);
  assert.equal(sl.shippingMethod, "UPS Standard");
  assert.equal(sl.shippingClassType, "sinalite");
  assert.ok(parts.every((p) => p.shippingApparel?.source === "eshipper"));
  const sum = parts.reduce((a, p) => a + Math.round(Number(p.totals.grandTotal) * 100), 0);
  assert.equal(sum, Math.round(184.14 * 100));
});

test("SinaLite order payload is identical with and without the apparel add-on", () => {
  const payloadOf = (withApparel) => {
    const parts = splitOrderIfNeeded(checkoutOrder({ withApparel }));
    return formatSinaliteOrderPayload(parts.find((p) => p.splitType !== "APPAREL"));
  };
  const before = payloadOf(false);
  const after = payloadOf(true);
  assert.deepEqual(after, before);
  assert.equal(after.shippingInfo.ShipMethod, "UPS Standard");
  assert.deepEqual(after.items.map((i) => i.productId), [1234]);
});

test("admin shipping suggestion and label defaults follow how the apparel was priced", () => {
  const parts = splitOrderIfNeeded(checkoutOrder({ withApparel: true }));
  const ap = partOf(parts, "APPAREL");
  const sl = parts.find((p) => p.splitType !== "APPAREL");
  const cities = zones.DEFAULT_LOCAL_CITIES;
  assert.deepEqual(ship.shippingTypeFor(ap, cities), { type: "eshipper", reason: "apparel_eshipper", auto: true });
  assert.equal(ship.labelEligibility(ap, cities).eligible, true);
  assert.equal(ship.serviceIdOf(ap), "11");
  assert.equal(ship.paidShippingOf(ap).name, "Canpar Ground");
  // Even to a local address (an admin-edited address, say), the paid eShipper service wins.
  const apLocal = { ...ap, shippingAddress: { ...LOCAL } };
  assert.equal(ship.shippingTypeFor(apLocal, cities).type, "eshipper");
  // Local flat → Huuneh, even if the address now looks far away.
  const flat = { ...ap, shippingApparel: { source: "local_flat", amount: 10 } };
  assert.deepEqual(ship.shippingTypeFor(flat, cities), { type: "huuneh", reason: "apparel_local", auto: true });
  assert.equal(ship.labelEligibility(flat, cities).eligible, false);
  assert.equal(ship.serviceIdOf(flat), null);
  // Fallback flat → eShipper.
  assert.equal(ship.shippingTypeFor({ ...ap, shippingApparel: { source: "fallback_flat", amount: 25 } }, cities).type, "eshipper");
  // The SinaLite part: still the supplier's.
  assert.equal(ship.shippingTypeFor(sl, cities).type, "manual");
  // The owner's override still wins.
  assert.equal(ship.shippingTypeFor(ap, cities, "huuneh").type, "huuneh");
  // Older orders (no shippingApparel): the address rule as before.
  const old = partOf(splitOrderIfNeeded(checkoutOrder({ withApparel: false })), "APPAREL");
  assert.equal(ship.shippingTypeFor(old, cities).reason, "outside_local");
  assert.equal(ship.shippingTypeFor({ ...old, shippingAddress: { ...LOCAL } }, cities).type, "huuneh");
  assert.equal(ship.paidShippingOf(old).name, "UPS Standard");
});

test("profit: the apparel's shipping is costed by how it was priced; older orders keep $0", () => {
  assert.deepEqual(shippingCostFor({ classType: "apparel_addon", charged: 22, apparelSource: "eshipper", markupPercent: 10 }).cost, 20);
  assert.equal(shippingCostFor({ classType: "apparel_addon", charged: 10, apparelSource: "local_flat", localCourierCost: 7 }).cost, 7);
  assert.equal(shippingCostFor({ classType: "apparel_addon", charged: 25, apparelSource: "fallback_flat" }).cost, 25);
  assert.equal(shippingCostFor({ classType: "apparel_addon", charged: 10 }).cost, 0);
  // Whole SinaLite order: SinaLite at cost + the apparel's cost.
  assert.equal(shippingCostFor({ classType: "sinalite", charged: 45.42, apparelSurcharge: 23.43, apparelSource: "eshipper", markupPercent: 10 }).cost, 43.29);
  assert.equal(shippingCostFor({ classType: "sinalite", charged: 25, apparelSurcharge: 10 }).cost, 15);
  // A label actually bought still wins.
  assert.equal(shippingCostFor({ classType: "apparel_addon", charged: 22, apparelSource: "eshipper", labelCharges: [18.5] }).cost, 18.5);
});

test("checkout saves the full apparel amount (no $50 cap) and the SinaLite method as before", async () => {
  const fs = await import("node:fs");
  const src = fs.readFileSync(new URL("app/api/checkout/route.js", root), "utf8");
  assert.ok(!/apparelSurcharge\) \|\| 0\), 50\)/.test(src) && !/apparelSurcharge \|\| 0\), 50\)/.test(src), "no $50 cap left");
  assert.match(src, /shippingApparelSurcharge: pickupOrder \? 0 : Math\.max\(0, Math\.min\([^\n]*, ratePrice\)\)/);
  assert.match(src, /apparelSurchargeBeforeWaiver: Math\.max\(0, Math\.min\(parseFloat\(effectiveShippingRate\.apparelSurcharge\) \|\| 0, ratePrice\)\)/);
  assert.match(src, /ShipMethod: effectiveShippingRate\.serviceName,/);
  assert.match(src, /shippingMethod: String\(effectiveShippingRate\.serviceName \|\| ""\)\.slice\(0, 120\) \|\| null,/);
  assert.ok(!/apparelQuoteToken/.test(src), "the token is never saved on the order");
});

test("eShipper too slow: the signed flat fallback after the wait (short wait in the test)", async () => {
  reset({ eshipperQuotes: () => new Promise((res) => setTimeout(() => res(QUOTES), 300)) });
  const t0 = Date.now();
  const r = await computeShippingRates([printItem, apparelItem], FAR, { priced: true, apparelQuoteTimeoutMs: 30 });
  assert.ok(Date.now() - t0 < 250, "did not wait for eShipper");
  assert.deepEqual(r.rates.map((x) => x.price), [46.99, 64.5, 43.7]);
  assert.ok(r.rates.every((x) => x.apparelSurcharge === 25 && x.apparelShipping.source === "fallback_flat" && x.apparelQuoteToken));
  // Checkout honours the signed $25 even though eShipper would now answer quickly.
  const picked = r.rates[0];
  reset();
  const atCheckout = await computeShippingRates([printItem, apparelItem], FAR, { priced: true, selectedRate: picked });
  assert.equal(atCheckout.rates.find((x) => x.serviceName === picked.serviceName).price, picked.price);
  assert.equal(fake.eshipperCalls, 0);
  await new Promise((res) => setTimeout(res, 320));
});

test("a failed settings or products read: a local address still gets the local $10", async () => {
  for (const over of [{ zonesThrow: true }, { packedThrow: true }, { zonesThrow: true, packedThrow: true }]) {
    reset(over);
    const local = await computeShippingRates([printItem, apparelItem], LOCAL, { priced: true });
    assert.ok(local.rates.every((x) => x.apparelSurcharge === 10 && x.apparelShipping.source === "local_flat"), JSON.stringify(over));
    reset(over);
    const far = await computeShippingRates([printItem, apparelItem], FAR, { priced: true });
    assert.ok(!far.error, JSON.stringify(far));
    // Settings unreadable but parcels known: the default settings still get an eShipper price.
    const want = over.packedThrow ? { amount: 25, source: "fallback_flat" } : { amount: 22, source: "eshipper" };
    assert.ok(far.rates.every((x) => x.apparelSurcharge === want.amount && x.apparelShipping.source === want.source), JSON.stringify(over));
  }
});

test("the apparel takes the cheapest eShipper rate even if the list isn't in price order", async () => {
  reset({ eshipperQuotes: async () => [QUOTES[1], QUOTES[0]] });
  const r = await computeShippingRates([printItem, apparelItem], FAR, { priced: true });
  assert.ok(r.rates.every((x) => x.apparelSurcharge === 22 && x.apparelShipping.classId === "eshipper-11"));
});

test("split parts are labelled without the supplier name; only the apparel part takes the apparel eShipper service", () => {
  const parts = splitOrderIfNeeded(checkoutOrder({ withApparel: true }));
  for (const p of parts) assert.ok((p.splitParts || []).every((x) => !/sina/i.test(x.label)), "no supplier name in the part labels");
  const sl = parts.find((p) => p.splitType !== "APPAREL");
  // A non-apparel part (e.g. in-house print holding the cart's label) keeps its own default service.
  assert.equal(ship.serviceIdOf(sl), null);
  assert.notEqual(ship.paidShippingOf(sl).name, "Canpar Ground");
  assert.equal(ship.serviceIdOf(partOf(parts, "APPAREL")), "11");
});

test("checkout never sends the raw error text to the browser", async () => {
  const fs = await import("node:fs");
  const src = fs.readFileSync(new URL("app/api/checkout/route.js", root), "utf8");
  assert.ok(!/error: error\.message/.test(src));
  assert.match(src, /error: "Failed to initialize checkout\.", code: "checkout_failed"/);
});
