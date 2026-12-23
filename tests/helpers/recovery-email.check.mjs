// Run by tests/recovery-offer.test.mjs in its own node process (module mocks + "@/..." hooks): the
// abandoned-checkout reminder built from a promo record. Nothing is sent; no database is reached.
import { test, mock } from "node:test";
import assert from "node:assert/strict";

const at = (p) => new URL(`../../${p}`, import.meta.url).href;
mock.module(at("lib/firebase-admin.js"), { namedExports: { adminAuth: null, adminDb: null } });
mock.module(at("lib/tax-settings-server.js"), { namedExports: { getTaxRegistration: async () => ({}), getTaxSettings: async () => ({}) } });
const { buildAbandonedCheckoutRecoveryEmail } = await import(at("lib/emails.js"));

const order = { id: "p1", shippingAddress: { ShipFName: "Jane", ShipLName: "Doe", ShipEmail: "jane@example.com" }, items: [] };
const APEX15 = { code: "APEX15", discountType: "percentage", discountValue: 15 };

test("discount email: the picked code and its own value, never 10% / SAVE10", () => {
  const e = buildAbandonedCheckoutRecoveryEmail({ order, templateId: "discount", promo: APEX15 });
  assert.equal(e.subject, "Take 15% Off Your Pending Order - Apex Workwear");
  assert.match(e.html, /APEX15/);
  assert.match(e.html, /15% OFF/);
  assert.doesNotMatch(e.html + e.text + e.subject, /10%|SAVE10/);
  assert.match(e.text, /Use code APEX15 at checkout for 15% OFF your order!/);
  // The older template id still works.
  assert.equal(buildAbandonedCheckoutRecoveryEmail({ order, templateId: "discount_10", promo: APEX15 }).subject, e.subject);
});

test("French discount and free shipping emails", () => {
  const fr = { ...order, locale: "fr-CA" };
  const d = buildAbandonedCheckoutRecoveryEmail({ order: fr, templateId: "discount", promo: { code: "TWENTY", discountType: "flat", discountValue: 20 } });
  assert.equal(d.subject, "20,00\u00a0$ de rabais sur votre commande en attente - Apex Workwear");
  assert.match(d.html, /20,00\u00a0\$ DE RABAIS/);
  const f = buildAbandonedCheckoutRecoveryEmail({ order: fr, templateId: "free_shipping", promo: { code: "APEXFREE", discountType: "free_shipping", freeShippingAppliesTo: "apparel", minOrderSubtotal: 150 } });
  assert.match(f.html, /livraison gratuite sur vos vêtements personnalisés/);
  assert.match(f.html, /Valable sur les commandes de vêtements personnalisés de 150,00\u00a0\$ ou plus\./);
});

test("free shipping email (English) says what it covers and its minimum; no FREESHIP", () => {
  const f = buildAbandonedCheckoutRecoveryEmail({ order, templateId: "free_shipping", promo: { code: "APEXFREE", discountType: "free_shipping", freeShippingAppliesTo: "apparel", minOrderSubtotal: 150, expiryDate: "2027-01-31" } });
  assert.match(f.html, /Enter <strong>APEXFREE<\/strong> at checkout for free shipping on your Custom Apparel items\./);
  assert.match(f.html, /Valid on Custom Apparel orders of \$150\.00 or more\./);
  assert.match(f.html, /Offer ends January 31, 2027\./);
  assert.doesNotMatch(f.html, /FREESHIP|100% Free/);
});

test("without a promo the help email is sent; a typed subject is kept", () => {
  const h = buildAbandonedCheckoutRecoveryEmail({ order, templateId: "discount" });
  assert.equal(h.subject, "Can we help you with your order? - Apex Workwear");
  assert.equal(buildAbandonedCheckoutRecoveryEmail({ order, templateId: "discount", promo: APEX15, customSubject: " Hi " }).subject, "Hi");
});
