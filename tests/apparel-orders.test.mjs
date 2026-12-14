// node --test tests/   (pure logic, no database)
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  orderCodeCandidates, orderCodeOf, checkoutIdOf, poFor, apparelStatus, isClosedStatus,
  sizeLines, garmentLines, apparelWorkSheet, containsPricingFields, forcedDownloadUrl, buildApparelStatusEmail,
} from "../lib/apparel-orders.js";
import { splitOrderIfNeeded } from "../lib/order-splitter.js";

const fullOrder = () => ({
  id: "7kUcNoTpMbYzcKBTU8fB-APPAREL",
  parentOrderId: "7kUcNoTpMbYzcKBTU8fB",
  status: "pending_apparel_fulfillment",
  createdAt: { _seconds: 1795189006 },
  stripeSessionId: "cs_live_abc123",
  paymentStatus: "paid",
  paymentMethod: "card",
  shippingAddress: { ShipFName: "Sam", ShipLName: "Lee", ShipEmail: "sam@example.com", ShipPhone: "4165550000", ShipAddr: "1 Main St", ShipCity: "Toronto", ShipState: "ON", ShipZip: "M1M 1M1", ShipCountry: "CA", ShipMethod: "UPS Standard" },
  promoCode: { code: "SAVE10", discountAmount: 5 },
  totals: { subtotal: "100.00", discount: "5.00", shipping: "10.00", tax: "13.65", grandTotal: "118.65" },
  parentTotals: { grandTotal: "200.00" },
  shippingApparelSurcharge: 10,
  items: [{
    productId: "ss-B00760", name: "Gildan Tee", isApparel: true, isCustom: true, supplier: "ss",
    price: 12.5, unitPrice: 12.5, totalPrice: 100, originalPrice: 15, embroiderySetupFee: 0, quantity: 8,
    colorName: "Black", sizeBreakdown: { L: 3, S: 2, M: 3, XL: 0 }, printMethod: "dtf", printLocationLabel: "Full front",
    artworkFiles: [{ name: "logo.png", url: "https://res.cloudinary.com/demo/image/upload/v1/apex-artwork/logo.png", side: "front", widthIn: 10, heightIn: 8 }],
    mockupSnapshots: { front: "https://res.cloudinary.com/demo/image/upload/v1/apex-artwork/m.jpg", back: "data:image/png;base64,xx" },
  }],
});

test("order code is AWM- + last 7 of the checkout id, shared by split parts", () => {
  assert.equal(checkoutIdOf({ id: "abcdefghij-APPAREL" }), "abcdefghij");
  assert.equal(orderCodeOf({ id: "7kUcNoTpMbYzcKBTU8fB" }), "AWM-KBTU8fB");
  assert.equal(orderCodeOf({ id: "7kUcNoTpMbYzcKBTU8fB-SINALITE", parentOrderId: "7kUcNoTpMbYzcKBTU8fB" }), "AWM-KBTU8fB");
  assert.deepEqual(orderCodeCandidates("abcdefghi").slice(0, 3), ["AWM-cdefghi", "AWM-bcdefghi", "AWM-abcdefghi"]);
  assert.equal(orderCodeOf({ id: "x", orderCode: "AWM-saved01" }), "AWM-saved01");
});

test("S&S PO repeats get -2, -3", () => {
  assert.equal(poFor("AWM-abc1234", 0), "AWM-abc1234");
  assert.equal(poFor("AWM-abc1234", 1), "AWM-abc1234-2");
  assert.equal(poFor("AWM-abc1234", 2), "AWM-abc1234-3");
});

test("status registry reads old values and unknown ones", () => {
  assert.equal(apparelStatus("pending_apparel_fulfillment").label, "Received");
  assert.equal(apparelStatus("processing").id, "in_production");
  assert.equal(apparelStatus("weird_state").label, "Weird State");
  assert.equal(isClosedStatus("cancelled"), true);
  assert.equal(isClosedStatus("shipped"), false);
});

test("sizes come out in a fixed order without zeroes", () => {
  assert.deepEqual(sizeLines({ XL: 1, S: 2, M: "3", L: 0, "2XL": -1, YM: 4 }), [{ size: "YM", qty: 4 }, { size: "S", qty: 2 }, { size: "M", qty: 3 }, { size: "XL", qty: 1 }]);
});

test("garment lines carry sizes, colour, artwork and https mockups only", () => {
  const [g] = garmentLines(fullOrder());
  assert.equal(g.quantity, 8);
  assert.equal(g.color, "Black");
  assert.equal(g.printMethod, "DTF transfer");
  assert.equal(g.mockups.length, 1);
  assert.match(g.artwork[0].downloadUrl, /\/upload\/fl_attachment\/v1\//);
});

test("the print sheet payload has no pricing or payment fields", () => {
  const sheet = apparelWorkSheet(fullOrder());
  assert.equal(containsPricingFields(sheet), false, JSON.stringify(sheet));
  assert.equal(sheet.code, "AWM-KBTU8fB");
  assert.equal(sheet.rollUp.garmentCount, 8);
  // and the checker itself catches pricing when present
  assert.equal(containsPricingFields(fullOrder()), true);
  assert.equal(containsPricingFields({ a: [{ b: { unitPrice: 1 } }] }), true);
  assert.equal(containsPricingFields({ ref: "pi_live_123" }), true);
});

test("forced downloads: https only, Cloudinary gets fl_attachment once", () => {
  assert.equal(forcedDownloadUrl("javascript:alert(1)"), null);
  assert.equal(forcedDownloadUrl("http://res.cloudinary.com/a/image/upload/x.png"), null);
  const once = forcedDownloadUrl("https://res.cloudinary.com/a/raw/upload/v1/f.svg");
  assert.equal(forcedDownloadUrl(once), once);
});

test("status email: code in subject, escaped name, tracking only when shipped", () => {
  const o = fullOrder();
  o.shippingAddress.ShipFName = "<b>Sam</b>";
  const mail = buildApparelStatusEmail(o, "shipped", { trackingNumber: "1Z999" });
  assert.equal(mail.to, "sam@example.com");
  assert.match(mail.subject, /Shipped: Order AWM-KBTU8fB/);
  assert.ok(!mail.html.includes("<b>Sam</b>"));
  assert.match(mail.text, /1Z999/);
  assert.ok(!buildApparelStatusEmail(o, "in_production", { trackingNumber: "1Z999" }).text.includes("1Z999"));
  assert.equal(containsPricingFields({ html: mail.html }), false);
});

test("mixed cart split still sums to the charge with the apparel surcharge", () => {
  const items = [{ productId: "6", price: 30, quantity: 1 }, { productId: "ss-1", isApparel: true, price: 10, quantity: 5 }];
  const parts = splitOrderIfNeeded({ id: "C1", items, shippingApparelSurcharge: 10, totals: { subtotal: "80.00", discount: "0", shipping: "25.00", tax: "13.65", grandTotal: "118.65" } });
  const cents = (k) => parts.reduce((n, p) => n + Math.round(parseFloat(p.totals[k]) * 100), 0);
  assert.equal(cents("grandTotal"), 11865);
  assert.equal(parts.find((p) => p.splitType === "APPAREL").totals.shipping, "10.00");
});
