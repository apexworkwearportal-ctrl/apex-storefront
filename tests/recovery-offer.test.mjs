// node --test tests/recovery-offer.test.mjs   The abandoned-checkout reminder's offer (lib/recovery-offer.js):
// worked out from the promo code staff picked (owner: "I sent APEX15 but it said 10% off"), in English
// and French; which promos can be picked for an order. The email itself is built in its own node
// process with stand-ins (tests/helpers/recovery-email.check.mjs). Pure: no database, nothing sent.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { discountValueText, normalizeRecoveryTemplate, recoveryOffer, recoveryPromoChoices, recoveryPromoProblem, recoveryTemplateFor } from "../lib/recovery-offer.js";

test("offer text: percentage and flat, English and French", () => {
  const p15 = { code: "apex15", discountType: "percentage", discountValue: 15 };
  const en = recoveryOffer(p15, "en");
  assert.equal(en.code, "APEX15");
  assert.equal(en.off, "15% OFF");
  assert.equal(en.subject, "Take 15% Off Your Pending Order - Apex Workwear");
  const fr = recoveryOffer(p15, "fr-CA");
  assert.equal(fr.off, "15 % DE RABAIS");
  assert.equal(fr.subject, "15 % de rabais sur votre commande en attente - Apex Workwear");
  const flat = { code: "TWENTY", discountType: "flat", discountValue: 20, minOrderSubtotal: 100 };
  assert.equal(recoveryOffer(flat, "en").off, "$20.00 OFF");
  assert.equal(recoveryOffer(flat, "en").minLine, "Valid on orders of $100.00 or more.");
  assert.equal(recoveryOffer(flat, "fr-CA").off, "20,00\u00a0$ DE RABAIS");
  assert.equal(discountValueText({ discountType: "percentage", discountValue: 12.5 }, "fr-CA"), "12,5 %");
});

test("offer text: free shipping says what it covers, its minimum and expiry", () => {
  const p = { code: "APEXFREE", discountType: "free_shipping", freeShippingAppliesTo: "apparel", minOrderSubtotal: 150, expiryDate: "2027-01-31" };
  const en = recoveryOffer(p, "en");
  assert.equal(en.template, "free_shipping");
  assert.equal(en.scope, "your Custom Apparel items");
  assert.equal(en.minLine, "Valid on Custom Apparel orders of $150.00 or more.");
  assert.equal(en.expiresLine, "Offer ends January 31, 2027.");
  const fr = recoveryOffer(p, "fr-CA");
  assert.equal(fr.scope, "vos vêtements personnalisés");
  assert.equal(fr.expiresLine, "Offre valable jusqu’au 31 janvier 2027.");
  assert.equal(recoveryOffer({ ...p, freeShippingAppliesTo: "all", minOrderSubtotal: null }, "en").minLine, "");
  assert.equal(recoveryTemplateFor(p), "free_shipping");
  assert.equal(normalizeRecoveryTemplate("discount_10"), "discount");
});

test("which promos fit a reminder", () => {
  const now = new Date("2026-12-22T15:00:00Z");
  const order = { userId: "u1", shippingAddress: { ShipEmail: "Jane@Example.com" } };
  const promos = [
    { id: "1", code: "APEX15", discountType: "percentage", discountValue: 15, isActive: true },
    { id: "2", code: "OFF", discountType: "percentage", discountValue: 10, isActive: false },
    { id: "3", code: "OLD", discountType: "flat", discountValue: 5, isActive: true, expiryDate: "2026-12-01" },
    { id: "4", code: "SOON", discountType: "flat", discountValue: 5, isActive: true, startDate: "2027-02-01" },
    { id: "5", code: "JANE", discountType: "flat", discountValue: 25, isActive: true, customerUid: "u9", customerEmail: "jane@example.com" },
    { id: "6", code: "BOB", discountType: "flat", discountValue: 25, isActive: true, customerUid: "u2", customerEmail: "bob@example.com" },
    { id: "7", code: "APEXFREE", discountType: "free_shipping", isActive: true, freeShippingAppliesTo: "apparel", minOrderSubtotal: 150 },
    { id: "8", code: "USED", discountType: "flat", discountValue: 5, isActive: true, maxSiteUses: 3, usedCount: 3 },
  ];
  const list = recoveryPromoChoices(promos, order, now);
  assert.deepEqual(list.map((p) => p.code), ["APEX15", "APEXFREE", "JANE"]);
  assert.deepEqual(list.find((p) => p.code === "APEXFREE"), { id: "7", code: "APEXFREE", discountType: "free_shipping", discountValue: 0, minOrderSubtotal: 150, freeShippingAppliesTo: "apparel", expiryDate: null, customerSpecific: false });
  assert.match(recoveryPromoProblem(promos[0], { order, template: "free_shipping", now }), /not a Free Shipping code/);
  assert.match(recoveryPromoProblem(promos[6], { order, template: "discount", now }), /not a % or \$ discount/);
  assert.equal(recoveryPromoProblem(promos[6], { order, template: "free_shipping", now }), null);
  assert.match(recoveryPromoProblem(promos[5], { order, template: "discount", now }), /another customer/);
  assert.match(recoveryPromoProblem(promos[2], { order, template: "discount", now }), /expired/);
});

test("the reminder email built from the promo (en / fr)", () => {
  const helpers = new URL("./helpers/", import.meta.url);
  const r = spawnSync(process.execPath, [
    "--experimental-test-module-mocks", "--no-warnings",
    "--import", new URL("alias-register.mjs", helpers).href,
    "--test", "--test-reporter=tap", fileURLToPath(new URL("recovery-email.check.mjs", helpers)),
  ], { encoding: "utf8", timeout: 60_000, env: Object.fromEntries(Object.entries(process.env).filter(([k]) => k !== "NODE_TEST_CONTEXT" && k !== "RESEND_API_KEY")) });
  assert.equal(r.status, 0, `${r.stdout}\n${r.stderr}`);
  assert.match(r.stdout, /# pass 4/);
});
