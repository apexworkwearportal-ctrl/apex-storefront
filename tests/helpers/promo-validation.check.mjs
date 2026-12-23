// Run by tests/free-shipping.test.mjs in its own node process (module mocks need
// --experimental-test-module-mocks and the "@/..." hooks). validatePromo with a stand-in database:
// nothing real is reached.
import { test, mock } from "node:test";
import assert from "node:assert/strict";

const at = (p) => new URL(`../../${p}`, import.meta.url).href;
mock.module(at("lib/firebase-admin.js"), { namedExports: { adminAuth: null, adminDb: null } });
const { validatePromo } = await import(at("lib/promo-validation.js"));

/** A database holding one promo code (no earlier uses). */
function dbWith(promo) {
  const query = (name) => {
    const q = {
      where: () => q,
      limit: () => q,
      get: async () => (name === "promoCodes"
        ? { empty: false, docs: [{ id: "p1", data: () => promo }], size: 1 }
        : { empty: true, docs: [], size: 0 }),
    };
    return q;
  };
  return { collection: (name) => query(name) };
}
const FS = (over = {}) => ({ code: "APEXFREE", discountType: "free_shipping", discountValue: 0, scope: "site", isActive: true,
  usageType: "multiple_per_customer", freeShippingAppliesTo: "apparel", minOrderSubtotal: 150, ...over });
const shirt = (price, qty = 1) => ({ productId: "ss-1001", price, quantity: qty, isApparel: true, priceKind: "ss" });
const cards = (price) => ({ productId: "12", price, quantity: 1, priceKind: "print" });

test("apparel free shipping: valid on apparel over the minimum, $0 discount, never 'zero discount'", async () => {
  const r = await validatePromo({ db: dbWith(FS()), code: "apexfree", items: [shirt(20, 10)] });
  assert.equal(r.valid, true);
  assert.equal(r.discountAmount, 0);
  assert.equal(r.freeShipping, true);
  assert.equal(r.freeShippingAppliesTo, "apparel");
  assert.equal(r.promo.discountType, "free_shipping");
  assert.equal(r.promo.freeShipping, true);
  assert.equal(r.promo.discountAmount, 0);
});

test("apparel free shipping: below the minimum (counting the apparel only) fails", async () => {
  const r = await validatePromo({ db: dbWith(FS()), code: "APEXFREE", items: [shirt(100), cards(500)] });
  assert.equal(r.valid, false);
  assert.equal(r.code, "promo_free_shipping_minimum");
  const low = await validatePromo({ db: dbWith(FS()), code: "APEXFREE", items: [shirt(149)] });
  assert.equal(low.code, "promo_free_shipping_minimum");
});

test("apparel free shipping on a print-only cart: no eligible items", async () => {
  const r = await validatePromo({ db: dbWith(FS()), code: "APEXFREE", items: [cards(400)] });
  assert.equal(r.valid, false);
  assert.equal(r.code, "promo_free_shipping_scope");
});

test("print free shipping: print items count, apparel doesn't", async () => {
  const db = dbWith(FS({ freeShippingAppliesTo: "print", minOrderSubtotal: 100 }));
  assert.equal((await validatePromo({ db, code: "APEXFREE", items: [cards(120), shirt(10)] })).valid, true);
  assert.equal((await validatePromo({ db, code: "APEXFREE", items: [shirt(500)] })).code, "promo_free_shipping_scope");
  assert.equal((await validatePromo({ db, code: "APEXFREE", items: [cards(50), shirt(500)] })).code, "promo_free_shipping_minimum");
});

test("all products: the whole cart counts for the minimum; no minimum works too", async () => {
  const db = dbWith(FS({ freeShippingAppliesTo: "all", minOrderSubtotal: 150 }));
  assert.equal((await validatePromo({ db, code: "APEXFREE", items: [cards(100), shirt(60)] })).valid, true);
  assert.equal((await validatePromo({ db, code: "APEXFREE", items: [cards(100)] })).code, "promo_minimum");
  const none = dbWith(FS({ freeShippingAppliesTo: "all", minOrderSubtotal: null }));
  assert.equal((await validatePromo({ db: none, code: "APEXFREE", items: [cards(5)] })).valid, true);
});

test("the usual rules still apply to free shipping codes (switched off, expired)", async () => {
  assert.equal((await validatePromo({ db: dbWith(FS({ isActive: false })), code: "APEXFREE", items: [shirt(200)] })).code, "promo_inactive");
  assert.equal((await validatePromo({ db: dbWith(FS({ expiryDate: "2020-01-01" })), code: "APEXFREE", items: [shirt(200)] })).code, "promo_expired");
});

test("in the cart (no priceKind) apparel is told by the item's flags", async () => {
  const r = await validatePromo({ db: dbWith(FS()), code: "APEXFREE", items: [{ productId: "abc", price: 200, quantity: 1, isApparel: true }] });
  assert.equal(r.valid, true);
});

test("percentage codes are unchanged", async () => {
  const r = await validatePromo({ db: dbWith({ code: "APEX15", discountType: "percentage", discountValue: 15, scope: "site", isActive: true, usageType: "multiple_per_customer" }), code: "APEX15", items: [cards(100)] });
  assert.equal(r.valid, true);
  assert.equal(r.discountAmount, 15);
  assert.equal(r.freeShipping, undefined);
});
