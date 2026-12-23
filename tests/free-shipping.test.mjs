// node --test tests/free-shipping.test.mjs   Free Shipping promo codes (lib/free-shipping-rules.js):
// what a code covers, the shipping checkout takes off (and what the order splitter then shares), the
// one-active rule, the site banner text, and validatePromo for free_shipping codes (run in its own node
// process with a stand-in database: tests/helpers/promo-validation.check.mjs). Pure: no database.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import {
  activeFreeShippingConflict, bannerPromoFrom, freeShippingBannerText, freeShippingConflictMessage, freeShippingEligibility,
  freeShippingSummary, freeShippingWaived, headerAnnouncements, itemShipKind, promoMoney,
} from "../lib/free-shipping-rules.js";
import { createT } from "../lib/i18n/index.js";
import { getMessages } from "../lib/i18n/messages/index.js";
import { checkoutTotals } from "../lib/tax.js";
import { splitOrderIfNeeded } from "../lib/order-splitter.js";
import { stripeLineItemsFor, stripeLineItemsTotalCents, stripeLineNames } from "../lib/checkout-stripe-lines.js";

const shirt = (total) => ({ productId: "ss-1001", price: total, quantity: 1, priceKind: "ss", isApparel: true, lineTotal: total });
const cards = (total) => ({ productId: "12", price: total, quantity: 1, priceKind: "print", lineTotal: total });
const custom = (total) => ({ productId: "custom-banner", price: total, quantity: 1, priceKind: "custom", lineTotal: total });

test("item kind: the server's priceKind first, then the cart's apparel flags", () => {
  assert.equal(itemShipKind({ priceKind: "ss" }), "apparel");
  assert.equal(itemShipKind({ priceKind: "apparel" }), "apparel");
  assert.equal(itemShipKind({ priceKind: "custom", isApparel: true }), "print");
  assert.equal(itemShipKind({ priceKind: "roll-label" }), "print");
  assert.equal(itemShipKind({ isApparel: true }), "apparel");
  assert.equal(itemShipKind({ productId: "ss-42" }), "apparel");
  assert.equal(itemShipKind({ productId: "12" }), "print");
  const e = freeShippingEligibility({ items: [shirt(100), cards(50)], appliesTo: "apparel" });
  assert.equal(e.eligibleSubtotal, 100);
  assert.equal(e.allEligible, false);
  assert.equal(e.anyEligible, true);
});

test("waived shipping: all, only covered items, nothing covered", () => {
  const rate = { price: 24.5, classType: "eshipper" };
  assert.deepEqual(freeShippingWaived({ rate, items: [shirt(200), cards(50)], appliesTo: "all" }), { waived: 24.5, apparelSurcharge: 0 });
  assert.deepEqual(freeShippingWaived({ rate, items: [shirt(200)], appliesTo: "apparel" }), { waived: 24.5, apparelSurcharge: 0 });
  assert.deepEqual(freeShippingWaived({ rate, items: [cards(200)], appliesTo: "apparel" }), { waived: 0, apparelSurcharge: 0 });
  assert.deepEqual(freeShippingWaived({ rate: { price: 0 }, items: [shirt(200)], appliesTo: "all" }), { waived: 0, apparelSurcharge: 0 });
});

test("waived shipping, SinaLite print + apparel: apparel → the apparel part, print → the rest", () => {
  const rate = { price: 31.99, classType: "sinalite", apparelSurcharge: 10 };
  const items = [cards(80), shirt(60)];
  assert.deepEqual(freeShippingWaived({ rate, items, appliesTo: "apparel" }), { waived: 10, apparelSurcharge: 0 });
  assert.deepEqual(freeShippingWaived({ rate, items, appliesTo: "print" }), { waived: 21.99, apparelSurcharge: 10 });
  assert.deepEqual(freeShippingWaived({ rate, items, appliesTo: "all" }), { waived: 31.99, apparelSurcharge: 0 });
  // Apparel of $150+ rides free in a SinaLite rate (no add-on): an apparel code takes nothing off.
  assert.deepEqual(freeShippingWaived({ rate: { price: 21.99, classType: "sinalite", apparelSurcharge: 0 }, items: [cards(80), shirt(200)], appliesTo: "apparel" }), { waived: 0, apparelSurcharge: 0 });
});

test("waived shipping, one in-house / eShipper rate for apparel + in-house print: the covered share", () => {
  const rate = { price: 30, classType: "eshipper" };
  assert.deepEqual(freeShippingWaived({ rate, items: [shirt(150), custom(50)], appliesTo: "apparel" }), { waived: 22.5, apparelSurcharge: 0 });
  assert.deepEqual(freeShippingWaived({ rate, items: [shirt(150), custom(50)], appliesTo: "print" }), { waived: 7.5, apparelSurcharge: 0 });
});

test("checkout maths: waived shipping goes before the totals, so tax on shipping goes too; split parts add up", () => {
  const rate = { price: 31.99, classType: "sinalite", apparelSurcharge: 10 };
  const items = [cards(80), shirt(60)];
  const { waived, apparelSurcharge } = freeShippingWaived({ rate, items, appliesTo: "apparel" });
  const shipping = Math.round((rate.price - waived) * 100) / 100;
  const calc = checkoutTotals({ subtotalCents: 14000, shippingCents: Math.round(shipping * 100), country: "CA", province: "ON", postalCode: "M5V 1A1" });
  assert.equal(calc.ok, true);
  const full = checkoutTotals({ subtotalCents: 14000, shippingCents: 3199, country: "CA", province: "ON", postalCode: "M5V 1A1" });
  assert.equal(full.cents.tax - calc.cents.tax, 130); // 13% of the $10 taken off
  const order = {
    id: "o1", items: [{ ...items[0], lineTotal: 80, isApparel: false }, { ...items[1], lineTotal: 60, isApparel: true, supplier: "ss" }],
    totals: calc.totals, taxBreakdown: calc.taxBreakdown, shippingApparelSurcharge: apparelSurcharge, promoCode: { code: "APEXFREE", freeShipping: true, shippingWaived: waived },
  };
  const parts = splitOrderIfNeeded(order);
  assert.equal(parts.length, 2);
  {
    const sum = (k) => Math.round(parts.reduce((a, p) => a + Number(p.totals[k]), 0) * 100) / 100;
    assert.equal(sum("shipping"), Number(calc.totals.shipping));
    assert.equal(sum("grandTotal"), Number(calc.totals.grandTotal));
    const apparel = parts.find((p) => p.splitType === "APPAREL");
    assert.equal(Number(apparel.totals.shipping), 0);
  }
  {
    // With the add-on before the code saved, each part keeps its share of the waiver (cost estimate).
    const parts2 = splitOrderIfNeeded({ ...order, promoCode: { ...order.promoCode, apparelSurchargeBeforeWaiver: 10 } });
    const apparel = parts2.find((p) => p.splitType === "APPAREL");
    const print = parts2.find((p) => p.splitType !== "APPAREL");
    assert.equal(Number(apparel.totals.shippingWaived), waived);
    assert.equal(print.totals.shippingWaived, undefined);
  }
  // Stripe: a $0 shipping line still adds up, and says the code made it free.
  const zero = checkoutTotals({ subtotalCents: 14000, shippingCents: 0, country: "CA", province: "ON", postalCode: "M5V 1A1" });
  const names = stripeLineNames({ serviceName: "UPS Ground", promoCode: "APEXFREE", freeShippingCode: "APEXFREE", items: [] });
  assert.equal(names.shippingName, "Shipping: UPS Ground (Free – APEXFREE)");
  const lines = stripeLineItemsFor({ totals: zero.totals, taxBreakdown: zero.taxBreakdown }, names);
  assert.equal(stripeLineItemsTotalCents(lines), Math.round(zero.totals.grandTotal * 100));
  assert.equal(lines[1].price_data.unit_amount, 0);
  assert.equal(stripeLineNames({ lang: "fr-CA", serviceName: "UPS", freeShippingCode: "X" }).shippingName, "Livraison : UPS (gratuite – X)");
  assert.equal(stripeLineNames({ isPickup: true, freeShippingCode: "X" }).shippingName, "Fulfillment: Store Pickup (Free)");
});

test("only one active free shipping code", () => {
  const saved = [
    { id: "a", code: "APEXFREE", discountType: "free_shipping", isActive: true },
    { id: "b", code: "OLDFREE", discountType: "free_shipping", isActive: false },
    { id: "c", code: "APEX15", discountType: "percentage", isActive: true },
  ];
  assert.equal(activeFreeShippingConflict(saved, { discountType: "free_shipping", isActive: true })?.code, "APEXFREE");
  assert.equal(activeFreeShippingConflict(saved, { id: "a", discountType: "free_shipping", isActive: true }), null); // editing itself
  assert.equal(activeFreeShippingConflict(saved, { id: "b", discountType: "free_shipping", isActive: true })?.code, "APEXFREE");
  assert.equal(activeFreeShippingConflict(saved, { discountType: "free_shipping", isActive: false }), null);
  assert.equal(activeFreeShippingConflict(saved, { discountType: "percentage", isActive: true }), null);
  assert.match(freeShippingConflictMessage({ code: "APEXFREE" }), /Turn off APEXFREE first/);
});

test("banner summary: public fields only, live only within its dates", () => {
  const now = new Date("2026-12-22T15:00:00Z");
  const s = freeShippingSummary({ code: "apexfree", discountType: "free_shipping", isActive: true, freeShippingAppliesTo: "apparel", minOrderSubtotal: "150", usedCount: 9, customerEmail: "x@y.z" }, now);
  assert.deepEqual(Object.keys(s).sort(), ["active", "appliesTo", "code", "expiryDate", "minOrder", "startDate", "updatedAt"]);
  assert.deepEqual(bannerPromoFrom(s, now), { code: "APEXFREE", appliesTo: "apparel", minOrder: 150 });
  assert.equal(bannerPromoFrom({ ...s, expiryDate: "2026-12-01" }, now), null);
  assert.equal(bannerPromoFrom({ ...s, startDate: "2027-01-05" }, now), null);
  assert.equal(bannerPromoFrom(freeShippingSummary(null, now), now), null);
});

test("banner text in English and French, with and without a minimum", () => {
  const en = createT(getMessages("en"), { lang: "en" });
  const fr = createT(getMessages("fr-CA"), { lang: "fr-CA" });
  assert.equal(freeShippingBannerText(en, { code: "APEXFREE", appliesTo: "apparel", minOrder: 150 }, "en"), "🚚 FREE SHIPPING on Custom Apparel orders over $150 | Use code APEXFREE");
  assert.equal(freeShippingBannerText(en, { code: "SHIPIT", appliesTo: "print", minOrder: 99.5 }, "en"), "🚚 FREE SHIPPING on Print Products orders over $99.50 | Use code SHIPIT");
  assert.equal(freeShippingBannerText(en, { code: "FREE", appliesTo: "all", minOrder: null }, "en"), "🚚 FREE SHIPPING on all orders | Use code FREE");
  assert.equal(freeShippingBannerText(fr, { code: "APEXFREE", appliesTo: "apparel", minOrder: 150 }, "fr-CA"), "🚚 LIVRAISON GRATUITE sur les commandes de vêtements personnalisés de plus de 150\u00a0$ | Code APEXFREE");
  assert.equal(freeShippingBannerText(fr, { code: "X", appliesTo: "all", minOrder: 1500 }, "fr-CA"), "🚚 LIVRAISON GRATUITE sur les commandes de tous les produits de plus de 1\u00a0500\u00a0$ | Code X");
  assert.equal(freeShippingBannerText(en, null, "en"), null);
  assert.equal(promoMoney(20, "fr-CA", { cents: true }), "20,00\u00a0$");
  assert.equal(promoMoney(1234.5, "en"), "$1,234.50");
  assert.deepEqual(headerAnnouncements(["freeShipping", "logoPreview"], false), ["logoPreview"]);
  assert.deepEqual(headerAnnouncements(["freeShipping", "logoPreview"], true), ["freeShipping", "logoPreview"]);
});

test("validatePromo with free shipping codes (apparel / print / all, minimum, mixed carts)", () => {
  const helpers = new URL("./helpers/", import.meta.url);
  const r = spawnSync(process.execPath, [
    "--experimental-test-module-mocks", "--no-warnings",
    "--import", new URL("alias-register.mjs", helpers).href,
    "--test", "--test-reporter=tap", fileURLToPath(new URL("promo-validation.check.mjs", helpers)),
  ], { encoding: "utf8", timeout: 60_000, env: Object.fromEntries(Object.entries(process.env).filter(([k]) => k !== "NODE_TEST_CONTEXT")) });
  assert.equal(r.status, 0, `${r.stdout}\n${r.stderr}`);
  assert.match(r.stdout, /# pass 8/);
});
