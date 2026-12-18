// node --test tests/   (pure logic, no database)
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  orderCodeCandidates, orderCodeOf, checkoutIdOf, poFor, apparelStatus, isClosedStatus,
  sizeLines, garmentLines, apparelWorkSheet, apparelOrderLabel, containsPricingFields, forcedDownloadUrl, buildApparelStatusEmail,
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

test("forced downloads: our own artwork links (absolute or relative) get download=1", () => {
  const rel = "/api/upload/file?f=2026-12%2FabcDEF1234567890abcDEF12%2Flogo.svg&sig=0123456789abcdef0123456789abcdef";
  assert.equal(forcedDownloadUrl(rel), `${rel}&download=1`);
  assert.equal(forcedDownloadUrl(`${rel}&inline=1`), `${rel}&download=1`);
  // a link of ours on any host becomes a path on this site (never sends staff to another host)
  assert.equal(forcedDownloadUrl(`https://www.apexworkwear.ca${rel}`), `${rel}&download=1`);
  assert.equal(forcedDownloadUrl(`https://evil.example${rel}`), `${rel}&download=1`);
  assert.equal(forcedDownloadUrl("http://evil.example/x.png"), null); // anything else: still https only
  assert.equal(forcedDownloadUrl(`javascript:alert(1)//${rel}`), null);
  // the work sheet keeps relative links of ours (and shows a download button for them)
  const order = fullOrder();
  order.items[0].artworkFiles = [{ name: "Logo", url: rel, side: "front" }, { name: "Bad", url: "/somewhere/else.png" }];
  const art = garmentLines(order).flatMap((g) => g.artwork);
  assert.deepEqual(art.map((a) => a.url), [rel]);
  assert.equal(art[0].downloadUrl, `${rel}&download=1`);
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

// ---------------------------------------------------------------------------------------------
// Package label (4 × 6, stuck on parcels): only the label fields, nothing confidential.

const labelOrder = () => {
  const o = fullOrder();
  o.staffNotes = "Customer is a VIP, call before 9am";
  o.ssOrder = { poNumber: "AWM-KBTU8fB", supplier: "S&S Activewear" };
  o.ssOrders = [{ poNumber: "AWM-KBTU8fB-2" }];
  o.userEmail = "owner@example.com";
  o.trackingNumber = "1Z999AA10123456784";
  o.items[0].name = "S&S Gildan Tee";
  o.items[0].customerNotes = "Secret project, do not show";
  o.items[0].decorationDetails = [{ side: "front", colors: 2 }];
  o.items.push({ productId: "ss-B1", name: "Beanie", isApparel: true, supplier: "ss", decorationMethod: "embroidery", price: 9, quantity: 12, sizeBreakdown: { OSFA: 12 }, colorName: "Navy", decorationDetails: [{ side: "front", stitches: 6000 }, { side: "back", stitches: 4000 }] });
  return o;
};

const LABEL_KEYS = ["code", "from", "pickup", "customerName", "destination", "orderedDate", "dueDate", "turnaround", "lines", "pieces"];
const LINE_KEYS = ["name", "color", "sizes", "quantity", "decoration", "locations"];

test("label payload: only the label fields, no prices even when the order has them", () => {
  const label = apparelOrderLabel(labelOrder());
  assert.deepEqual(Object.keys(label).sort(), [...LABEL_KEYS].sort());
  for (const l of label.lines) assert.deepEqual(Object.keys(l).sort(), [...LINE_KEYS].sort());
  assert.deepEqual(Object.keys(label.from).sort(), ["line", "name"]);
  assert.deepEqual(Object.keys(label.destination).sort(), ["city", "province"]);
  assert.equal(containsPricingFields(label), false, JSON.stringify(label));
});

test("label payload: no contact details, street, files, notes, PO numbers or supplier names", () => {
  const json = JSON.stringify(apparelOrderLabel(labelOrder()));
  for (const bad of ["sam@example.com", "owner@example.com", "4165550000", "1 Main St", "M1M", "logo.png", "cloudinary", "https://",
    "VIP", "Secret project", "KBTU8fB-2", "1Z999", "S&S", "SinaLite", "Activewear\"", "SAVE10", "cs_live", "118.65", "UPS"]) {
    assert.ok(!json.includes(bad), `label must not contain ${bad}: ${json}`);
  }
});

test("label payload: name, city + province, code, dates and what is in the box", () => {
  const label = apparelOrderLabel(labelOrder());
  assert.equal(label.code, "AWM-KBTU8fB");
  assert.equal(label.customerName, "Sam Lee");
  assert.deepEqual(label.destination, { city: "Toronto", province: "ON" });
  assert.equal(label.from.line, "1515 Britannia Rd E, Unit 15, Mississauga ON L4W 4K1");
  assert.equal(label.pickup, false);
  assert.match(label.orderedDate, /^\d{4}-\d{2}-\d{2}$/);
  assert.match(label.dueDate, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(label.turnaround, "7–10 business days"); // the embroidered beanie sets the pace
  const [tee, beanie] = label.lines;
  assert.equal(tee.name, "Gildan Tee");
  assert.equal(tee.color, "Black");
  assert.deepEqual(tee.sizes, [{ size: "S", qty: 2 }, { size: "M", qty: 3 }, { size: "L", qty: 3 }]);
  assert.equal(tee.decoration, "DTF print");
  assert.equal(tee.locations, "Full front");
  assert.equal(beanie.decoration, "Embroidery");
  assert.equal(beanie.locations, "Front + Back");
  assert.equal(label.pieces, 20);
});

test("label payload: pickup orders carry no destination; screen print shows ink colours", () => {
  const o = labelOrder();
  o.isPickup = true;
  o.items[0].decorationMethod = "screen";
  o.items[0].inkColors = 3;
  const label = apparelOrderLabel(o);
  assert.equal(label.pickup, true);
  assert.equal(label.destination, null);
  assert.equal(label.lines[0].decoration, "Screen print · 3 colours");
});

test("work sheet carries ordered and due days", () => {
  const sheet = apparelWorkSheet(fullOrder());
  assert.match(sheet.orderedDate, /^\d{4}-\d{2}-\d{2}$/);
  assert.match(sheet.dueDate, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(sheet.turnaround, "3–5 business days");
  assert.equal(containsPricingFields(sheet), false);
});

test("due date counts from payment, not from when checkout started", () => {
  // Checkout started 4:50 pm EST Thu Dec 17 2026, paid 5:10 pm: day 1 is Fri Dec 18.
  const o = fullOrder();
  o.createdAt = "2026-12-17T21:50:00Z";
  o.paidAt = "2026-12-17T22:10:00Z";
  const sheet = apparelWorkSheet(o);
  const label = apparelOrderLabel(o);
  assert.equal(sheet.orderedDate, "2026-12-17");
  assert.equal(sheet.dueDate, "2026-12-24"); // DTF: Fri 18 + 4 business days
  assert.equal(label.dueDate, "2026-12-24");
  delete o.paidAt; // createdAt alone (before 5 pm) would give Wed Dec 23
  assert.equal(apparelOrderLabel(o).dueDate, "2026-12-23");
});

test("label locations follow the artwork sides, not the cart's default location", () => {
  const o = fullOrder();
  o.items[0].printLocationLabel = "Front";
  o.items[0].artworkFiles = [
    { name: "b.png", url: "https://res.cloudinary.com/demo/image/upload/v1/apex-artwork/b.png", side: "back" },
    { name: "f.png", url: "https://res.cloudinary.com/demo/image/upload/v1/apex-artwork/f.png", side: "front" },
  ];
  assert.equal(apparelOrderLabel(o).lines[0].locations, "Front + Back");
  o.items[0].artworkFiles = [];
  assert.equal(apparelOrderLabel(o).lines[0].locations, "Front"); // no side data: cart location
});

test("label never prints an email or phone number typed into a name or city field", () => {
  const o = fullOrder();
  o.shippingAddress.ShipFName = "sam@example.com";
  o.shippingAddress.ShipLName = "";
  o.shippingAddress.ShipCity = "Toronto 416-555-0000";
  let label = apparelOrderLabel(o);
  assert.equal(label.customerName, null);
  assert.equal(label.destination.city, "Toronto");
  o.shippingAddress.ShipFName = "Sam";
  o.shippingAddress.ShipLName = "Lee (416) 555 0000";
  label = apparelOrderLabel(o);
  assert.equal(label.customerName, "Sam Lee");
  assert.doesNotMatch(JSON.stringify(label), /example\.com|555/);
});

test("work sheet method matches the label and due date for in-house lines", () => {
  const o = fullOrder();
  Object.assign(o.items[0], { supplier: undefined, productId: "hoodie-1", printMethod: "screenprint", decorationMethod: undefined });
  const sheet = apparelWorkSheet(o);
  assert.equal(sheet.garments[0].printMethod, "DTF transfer");
  assert.equal(sheet.turnaround, "3–5 business days");
  assert.equal(apparelOrderLabel(o).lines[0].decoration, "DTF print");
  o.items[0].isEmbroidery = true;
  assert.equal(apparelWorkSheet(o).garments[0].printMethod, "Embroidery");
});
