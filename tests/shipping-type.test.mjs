// Which Shipping section an order shows (lib/eshipper-shipments.js shippingTypeFor) and the S&S
// invoice order links for a combined PO (lib/ss-orders.js combinedCodesFor). No network.
import { test } from "node:test";
import assert from "node:assert/strict";
import { labelEligibility, shippingTypeFor, SHIPPING_TYPES } from "../lib/eshipper-shipments.js";
import { combinedCodesFor } from "../lib/ss-orders.js";

const CITIES = ["Toronto", "Mississauga", "Hamilton"];
const addr = (city, zip, state = "ON") => ({ ShipCity: city, ShipState: state, ShipZip: zip, ShipCountry: "CA" });
const APPAREL = { productId: "ss-123", isApparel: true, quantity: 12, price: 20 };
const CUSTOM = { productId: "custom-flyer", isCustom: true, quantity: 500, price: 0.4 };
const SUPPLIER = { productId: "1234", quantity: 250, price: 0.2 };
const type = (o, override) => shippingTypeFor(o, CITIES, override).type;

test("SinaLite print shows manual tracking; marked In-House it ships like apparel", () => {
  const sinalite = { id: "p1", items: [SUPPLIER], shippingClassType: "sinalite", shippingAddress: addr("Ottawa", "K1A 0B1") };
  assert.deepEqual(shippingTypeFor(sinalite, CITIES), { type: "manual", reason: "supplier", auto: true });
  assert.equal(type({ ...sinalite, isInHouse: true }), "eshipper");
  assert.equal(type({ ...sinalite, isInHouse: true, shippingAddress: addr("Mississauga", "L4W 4K1") }), "huuneh");
});

test("apparel and in-house print: eShipper when paid or outside the area, Huuneh inside it", () => {
  const local = { id: "a1", items: [APPAREL], shippingClassType: "apparel", shippingAddress: addr("Mississauga", "L4W 4K1") };
  assert.deepEqual(shippingTypeFor(local, CITIES), { type: "huuneh", reason: "local", auto: true });
  assert.equal(type({ ...local, shippingAddress: addr("Ottawa", "K1A 0B1") }), "eshipper");
  assert.equal(shippingTypeFor({ ...local, shippingClassType: "eshipper" }, CITIES).reason, "eshipper_paid");
  assert.equal(type({ id: "c1", items: [CUSTOM], shippingClassType: "custom_print", shippingAddress: addr("Toronto", "M5V 2T6") }), "huuneh");
});

test("the owner's choice always wins; pickups never ship", () => {
  const local = { id: "a1", items: [APPAREL], shippingClassType: "apparel", shippingAddress: addr("Mississauga", "L4W 4K1") };
  for (const t of SHIPPING_TYPES) assert.deepEqual(shippingTypeFor(local, CITIES, t), { type: t, reason: "override", auto: false });
  assert.equal(type(local, "nonsense"), "huuneh");
  assert.equal(type({ ...local, isPickup: true }, "eshipper"), "none");
  // eShipper chosen by hand: the label can be made even for a SinaLite or local order.
  const sinalite = { id: "p1", items: [SUPPLIER], shippingClassType: "sinalite", shippingAddress: addr("Ottawa", "K1A 0B1") };
  assert.equal(labelEligibility(sinalite, CITIES, "eshipper").eligible, true);
  assert.equal(labelEligibility(local, CITIES, "eshipper").eligible, true);
  assert.equal(labelEligibility({ ...local, shippingAddress: addr("Ottawa", "K1A 0B1") }, CITIES, "manual").eligible, false);
  assert.equal(labelEligibility({ ...local, isPickup: true }, CITIES, "eshipper").eligible, false);
});

test("a combined S&S PO cut short (AWM-a+3) links every order its record names", () => {
  const first = { id: "1", orderCode: "AWM-xYxOfm3", ssOrders: [{ poNumber: "AWM-xYxOfm3+3", orderNumbers: ["13880724"], combinedWith: ["AWM-xYxOfm3", "AWM-b", "AWM-c", "AWM-d"] }] };
  assert.deepEqual(combinedCodesFor({ orderNumber: "13880724", poNumber: "AWM-xYxOfm3+3" }, [first]).sort(), ["AWM-b", "AWM-c", "AWM-d", "AWM-xYxOfm3"]);
  // Matched by the PO alone too; another S&S order on the same customer order is not mixed in.
  assert.equal(combinedCodesFor({ orderNumber: "", poNumber: "AWM-xYxOfm3+3" }, [first]).length, 4);
  assert.deepEqual(combinedCodesFor({ orderNumber: "999", poNumber: "AWM-xYxOfm3" }, [first]), ["AWM-xYxOfm3"]);
  assert.deepEqual(combinedCodesFor({ poNumber: "AWM-a/AWM-b" }, []), ["AWM-a", "AWM-b"]);
});
