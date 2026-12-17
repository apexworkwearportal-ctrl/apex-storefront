// node --test tests/eshipper-shipments.test.mjs   (pure logic; eShipper is stood in for, never called)
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  activeShipment, boxRowsFromPackages, buildShipRequest, cancelShipmentCall, cannotCreate, cleanBoxes, cleanPickup, createShipmentCall,
  createMismatch, defaultPickup, eshipperErrorMessage, isEshipperOrder, labelCall, labelFromAnswer, localTime, markCancelled, newTestShipment, newUnknownShipment,
  parseShipReply, quoteForService, quoteRequestFromShip, serviceIdOf, shippingPartIdOf, shipRequestHash, shipToOf, shipToProblem,
} from "../lib/eshipper-shipments.js";
import { STORE_ADDRESS } from "../lib/store-address.js";

// Wed 2026-12-16, 10:00 in Toronto (15:00 UTC).
const NOW = new Date("2026-12-16T15:00:00Z");

const ORDER = {
  id: "abc123XYZ-APPAREL",
  orderCode: "AWM-3XYZ123",
  shippingClassType: "eshipper",
  shippingClassId: "eshipper-5000123",
  shippingMethod: "Purolator Ground",
  shippingAddress: {
    ShipFName: "Jane", ShipLName: "Doe", ShipAddr: "100 Main St", ShipAddr2: "Suite 4", ShipCity: "Ottawa",
    ShipState: "on", ShipZip: "k1a 0b1", ShipCountry: "CA", ShipPhone: "(613) 555-0100", ShipEmail: "jane@example.com",
  },
};

const PICKUP = { date: "2026-12-17", readyTime: "12:00", closeTime: "17:00", location: "Shipping", instructions: "Unit 15" };

function request() {
  const to = shipToOf(ORDER);
  return buildShipRequest({
    from: STORE_ADDRESS, to, boxes: cleanBoxes([{ count: 2, lengthIn: 12, widthIn: 9, heightIn: 9, weightLb: 9.2 }]).boxes,
    pickup: PICKUP, serviceId: serviceIdOf(ORDER), reference: ORDER.orderCode, storeEmail: "shop@example.com",
  });
}

// ── Which orders ─────────────────────────────────────────────────────────────────────────────
test("only eShipper-rate orders get the card, and the service id comes from the class id", () => {
  assert.equal(isEshipperOrder(ORDER), true);
  assert.equal(isEshipperOrder({ shippingClassId: "eshipper-77" }), true);
  assert.equal(isEshipperOrder({ shippingClassType: "apparel", shippingClassId: "std-apparel" }), false);
  assert.equal(isEshipperOrder({ ...ORDER, isPickup: true }), false);
  assert.equal(serviceIdOf(ORDER), "5000123");
  assert.equal(serviceIdOf({ shippingClassType: "eshipper" }), null);
  assert.equal(serviceIdOf({ shippingClassId: "eshipper-12a" }), null);
});

// ── Boxes ────────────────────────────────────────────────────────────────────────────────────
test("checkout's boxes become grouped rows in inches and pounds (weights rounded up)", () => {
  const p = { lengthCm: 30.5, widthCm: 22.9, heightCm: 22.9, weightKg: 4.536 };
  assert.deepEqual(boxRowsFromPackages([p, p, { lengthCm: 30.5, widthCm: 22.9, heightCm: 7.6, weightKg: 0.8 }]), [
    { count: 2, lengthIn: 12, widthIn: 9, heightIn: 9, weightLb: 10 },
    { count: 1, lengthIn: 12, widthIn: 9, heightIn: 3, weightLb: 1.8 },
  ]);
});

test("box checks: counts, 1–108 in sides, 0.1–150 lb, 1–32 boxes", () => {
  assert.equal(cleanBoxes([{ count: "3", lengthIn: "12", widthIn: 9, heightIn: 9, weightLb: "10" }]).boxes.length, 3);
  assert.match(cleanBoxes([]).error, /at least one box/);
  assert.match(cleanBoxes([{ count: 0, lengthIn: 12, widthIn: 9, heightIn: 9, weightLb: 10 }]).error, /whole number/);
  assert.match(cleanBoxes([{ count: 1.5, lengthIn: 12, widthIn: 9, heightIn: 9, weightLb: 10 }]).error, /whole number/);
  assert.match(cleanBoxes([{ count: 1, lengthIn: 109, widthIn: 9, heightIn: 9, weightLb: 10 }]).error, /length must be from 1 to 108/);
  assert.match(cleanBoxes([{ count: 1, lengthIn: 12, widthIn: 0.5, heightIn: 9, weightLb: 10 }]).error, /width/);
  assert.match(cleanBoxes([{ count: 1, lengthIn: 12, widthIn: 9, heightIn: "", weightLb: 10 }]).error, /height/);
  assert.match(cleanBoxes([{ count: 1, lengthIn: 12, widthIn: 9, heightIn: 9, weightLb: 151 }]).error, /weight/);
  assert.match(cleanBoxes([{ count: 1, lengthIn: 12, widthIn: 9, heightIn: 9, weightLb: 0 }]).error, /weight/);
  assert.match(cleanBoxes([{ count: 20, lengthIn: 12, widthIn: 9, heightIn: 9, weightLb: 5 }, { count: 13, lengthIn: 12, widthIn: 9, heightIn: 9, weightLb: 5 }]).error, /at most 32/);
  assert.equal(cleanBoxes([{ count: 32, lengthIn: 12, widthIn: 9, heightIn: 9, weightLb: 5 }]).boxes.length, 32);
  assert.match(cleanBoxes("nope").error, /at least one box/);
});

// ── Pickup ───────────────────────────────────────────────────────────────────────────────────
test("pickup defaults: next business day in Toronto, 12:00–17:00, Shipping", () => {
  assert.deepEqual(defaultPickup(NOW), { date: "2026-12-17", readyTime: "12:00", closeTime: "17:00", location: "Shipping", instructions: "" });
  // Friday Dec 18 → Monday Dec 21.
  assert.equal(defaultPickup(new Date("2026-12-18T15:00:00Z")).date, "2026-12-21");
  // Thursday Dec 24 → Christmas and Boxing Day (moved to Mon 28) are off → Tue Dec 29.
  assert.equal(defaultPickup(new Date("2026-12-24T15:00:00Z")).date, "2026-12-29");
});

test("pickup checks: date range, business days, times and location", () => {
  assert.deepEqual(cleanPickup(PICKUP, NOW).pickup, PICKUP);
  assert.ok(cleanPickup({ ...PICKUP, date: "2026-12-16" }, NOW).pickup, "today is allowed");
  assert.match(cleanPickup({ ...PICKUP, date: "2026-12-15" }, NOW).error, /past/);
  assert.match(cleanPickup({ ...PICKUP, date: "2027-01-05" }, NOW).error, /14 days/);
  assert.match(cleanPickup({ ...PICKUP, date: "2026-12-19" }, NOW).error, /business day/); // Saturday
  assert.match(cleanPickup({ ...PICKUP, date: "2026-12-25" }, NOW).error, /business day/); // Christmas
  assert.match(cleanPickup({ ...PICKUP, date: "2026-02-30" }, NOW).error, /Choose a pickup date/);
  assert.match(cleanPickup({ ...PICKUP, readyTime: "9:00" }, NOW).error, /ready time/);
  assert.match(cleanPickup({ ...PICKUP, closeTime: "25:00" }, NOW).error, /closing time/);
  assert.match(cleanPickup({ ...PICKUP, readyTime: "17:00" }, NOW).error, /before the closing/);
  assert.match(cleanPickup({ ...PICKUP, location: "Roof" }, NOW).error, /location/);
  assert.match(cleanPickup({ ...PICKUP, instructions: "x".repeat(201) }, NOW).error, /200/);
  assert.equal(cleanPickup({ ...PICKUP, instructions: "  ring\n the   bell " }, NOW).pickup.instructions, "ring the bell");
});

// ── The request ──────────────────────────────────────────────────────────────────────────────
test("ship request: addresses with CA-ON provinces, Imperial boxes, service id, references, pickup", () => {
  const r = request();
  assert.equal(r.scheduledShipDate, "2026-12-17 12:00");
  assert.equal(r.from.province, "CA-ON");
  assert.equal(r.from.zip, STORE_ADDRESS.postalCode);
  assert.equal(r.from.phone, "+16475701249");
  assert.equal(r.to.attention, "Jane Doe");
  assert.equal(r.to.address2, "Suite 4");
  assert.equal(r.to.province, "CA-ON");
  assert.equal(r.to.zip, "K1A 0B1");
  assert.equal(r.to.phone, "+16135550100");
  assert.equal(r.to.email, "jane@example.com");
  assert.equal(r.to.residential, true);
  assert.equal(r.packagingUnit, "Imperial");
  assert.equal(r.packages.type, "PACKAGE");
  assert.equal(r.packages.packages.length, 2);
  assert.deepEqual(r.packages.packages[0], { length: 12, width: 9, height: 9, weight: 10, description: "Box 1 of 2", reference: "AWM-3XYZ123" });
  assert.equal(r.serviceId, 5000123);
  assert.equal(typeof r.serviceId, "number");
  assert.equal(r.reference1, "AWM-3XYZ123");
  assert.equal(r.insidePickup, false);
  assert.equal(r.saturdayPickupRequired, false);
  assert.ok(r.insuranceType);
  assert.deepEqual(r.pickup, {
    contactName: "Apex Workwear", phoneNumber: "+16475701249", pickupDate: "2026-12-17",
    pickupTime: { hour: 12, minute: 0, second: 0, nano: 0 }, closingTime: { hour: 17, minute: 0, second: 0, nano: 0 },
    location: "Shipping", instructions: "Unit 15",
  });
  assert.deepEqual(localTime("09:45"), { hour: 9, minute: 45, second: 0, nano: 0 });
});

test("ship request: a customer without phone or email gets the store's; a company is not residential", () => {
  const to = shipToOf({ ...ORDER, shippingAddress: { ...ORDER.shippingAddress, ShipPhone: "", ShipEmail: "", ShipCompany: "Acme Ltd" } });
  const r = buildShipRequest({ from: STORE_ADDRESS, to, boxes: [{ lengthIn: 12, widthIn: 9, heightIn: 3, weightLb: 0.4 }], pickup: PICKUP, serviceId: "9", reference: "AWM-1", storeEmail: "shop@example.com" });
  assert.equal(r.to.phone, "+16475701249");
  assert.equal(r.to.email, "shop@example.com");
  assert.equal(r.to.company, "Acme Ltd");
  assert.equal(r.to.residential, false);
  assert.equal(r.packages.packages[0].weight, 1, "at least 1 lb, whole pounds");
});

test("ship-to problems are named; the quote body has no pickup or service, but the same insurance", () => {
  assert.equal(shipToProblem(shipToOf(ORDER)), "");
  assert.match(shipToProblem(shipToOf({ shippingAddress: { ShipCity: "Ottawa" } })), /street/);
  assert.match(shipToProblem(shipToOf({ shippingAddress: { ShipAddr: "1 A St", ShipCity: "Ottawa", ShipCountry: "CA" } })), /province/);
  const q = quoteRequestFromShip(request());
  assert.deepEqual(Object.keys(q).sort(), ["from", "insuranceType", "packages", "packagingUnit", "scheduledShipDate", "to"]);
  assert.equal(q.insuranceType, request().insuranceType);
  assert.deepEqual(q.packages, request().packages, "the price is checked for the label's exact boxes");
  assert.deepEqual(quoteForService([{ serviceId: 1, totalCharge: 9 }, { serviceId: 5000123, totalCharge: "21.4", currency: "CAD", carrierName: "Purolator", serviceName: "Ground" }], "5000123"),
    { totalCharge: 21.4, totalChargedAmount: null, currency: "CAD", serviceName: "Ground", carrierName: "Purolator", transitDays: null });
  assert.equal(quoteForService([{ serviceId: 1 }], "2"), null);
});

// ── Replies ──────────────────────────────────────────────────────────────────────────────────
const REPLY = {
  order: { orderId: "987654", trackingId: "TRK-1", message: "ok" },
  carrier: { carrierName: "Purolator", serviceName: "Purolator Ground" },
  packages: [{ trackingNumber: "PUR111" }, { trackingNumber: "PUR222" }],
  trackingUrl: "https://track.example/PUR111",
  trackingNumber: "PUR111",
  labelData: { label: [{ type: "PDF", data: Buffer.from("%PDF-1.4 label").toString("base64") }] },
  pickup: { confirmationNumber: "PU-555" },
  quote: { totalCharge: 23.45, totalChargedAmount: 26.5, currency: "CAD", serviceName: "Ground" },
};

test("reply parser: tracking, packages, pickup confirmation, charge, label", () => {
  const { shipment, labels } = parseShipReply(REPLY, { by: "owner@example.com", now: NOW, request: request() });
  assert.equal(shipment.testMode, false);
  assert.equal(shipment.status, "created");
  assert.equal(shipment.eshipperOrderId, "987654");
  assert.equal(shipment.trackingNumber, "PUR111");
  assert.deepEqual(shipment.packages, ["PUR111", "PUR222"]);
  assert.equal(shipment.trackingUrl, "https://track.example/PUR111");
  assert.equal(shipment.carrierName, "Purolator");
  assert.equal(shipment.pickupConfirmation, "PU-555");
  assert.deepEqual(shipment.charged, { totalCharge: 23.45, totalChargedAmount: 26.5, currency: "CAD" });
  assert.deepEqual(shipment.labelTypes, ["PDF"]);
  assert.equal(shipment.createdBy, "owner@example.com");
  assert.equal(shipment.createdAt, NOW.toISOString());
  assert.equal(shipment.boxes.length, 2);
  assert.deepEqual(shipment.pickupRequested, { date: "2026-12-17", readyTime: "12:00", closeTime: "17:00", location: "Shipping", instructions: "Unit 15" });
  assert.equal(labels.length, 1);
  assert.equal("data" in shipment, false, "label data is not kept on the record");
  // A non-https tracking link is dropped; tracking falls back to the first package.
  const odd = parseShipReply({ order: { orderId: "1" }, trackingUrl: "javascript:alert(1)", packages: [{ trackingNumber: "Z9" }] }).shipment;
  assert.equal(odd.trackingUrl, "");
  assert.equal(odd.trackingNumber, "Z9");
});

test("test mode: a clearly marked record with fake tracking and no label", () => {
  const t = newTestShipment({ request: request(), serviceName: "Purolator Ground", by: "owner", now: NOW });
  assert.equal(t.testMode, true);
  assert.match(t.trackingNumber, /^TEST-/);
  assert.match(t.eshipperOrderId, /^TEST-/);
  assert.match(t.pickupConfirmation, /^TEST-/);
  assert.equal(t.packages.length, 2);
  assert.ok(t.packages.every((p) => p.startsWith("TEST-")));
  assert.deepEqual(t.labelTypes, []);
  assert.equal(t.trackingUrl, "");
  assert.match(t.message, /no shipment was created/);
});

test("one label per order: refused while one is active, allowed after it is cancelled", () => {
  assert.equal(cannotCreate([]), null);
  const real = parseShipReply(REPLY, { now: NOW }).shipment;
  assert.match(cannotCreate([real]), /already has a shipping label \(eShipper order 987654\)/);
  const test1 = newTestShipment({ request: request(), now: NOW });
  assert.match(cannotCreate([test1]), /test shipment/);
  const after = markCancelled([real], { by: "owner", now: NOW, message: "cancelled" });
  assert.equal(after[0].status, "cancelled");
  assert.equal(after[0].cancelledBy, "owner");
  assert.equal(cannotCreate(after), null);
  assert.equal(activeShipment(after), null);
  assert.equal(activeShipment([...after, test1]), test1);
  assert.equal(real.status, "created", "the original record isn't changed");
});

// ── Labels ───────────────────────────────────────────────────────────────────────────────────
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);

test("label answers: raw PDF, base64, JSON string, labelData object, PNG, ZPL, nothing", () => {
  const pdf = Buffer.from("%PDF-1.7 hello");
  assert.equal(labelFromAnswer(pdf).type, "PDF");
  assert.equal(labelFromAnswer(pdf.toString("base64")).type, "PDF");
  assert.equal(labelFromAnswer(JSON.stringify(pdf.toString("base64"))).bytes.toString("latin1"), "%PDF-1.7 hello");
  assert.equal(labelFromAnswer(JSON.stringify({ labelData: { label: [{ type: "PNG", data: PNG.toString("base64") }, { type: "PDF", data: pdf.toString("base64") }] } }), 1).type, "PDF");
  assert.equal(labelFromAnswer(JSON.stringify({ type: "PNG", data: PNG.toString("base64") })).type, "PNG");
  assert.equal(labelFromAnswer(PNG).type, "PNG");
  assert.equal(labelFromAnswer("^XA^FO50,50^FDHello^FS^XZ").type, "ZPL");
  assert.equal(labelFromAnswer(Buffer.from("^XA^XZ").toString("base64")).type, "ZPL");
  assert.equal(labelFromAnswer(""), null);
  assert.equal(labelFromAnswer("{\"message\":\"no\"}"), null);
  assert.equal(labelFromAnswer("not a label at all!"), null);
});

// ── HTTP calls (a stand-in fetch; nothing reaches eShipper) ──────────────────────────────────
function fakeFetch(status, body, seen = []) {
  return async (url, init) => {
    seen.push({ url, init });
    const bytes = Buffer.isBuffer(body) ? body : Buffer.from(typeof body === "string" ? body : JSON.stringify(body));
    return { status, text: async () => bytes.toString("utf8"), arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length) };
  };
}

test("createShipmentCall: PUT /api/v2/ship with the token; 201 and 208 are success", async () => {
  const seen = [];
  const r = await createShipmentCall(fakeFetch(201, REPLY, seen), "tok", request());
  assert.equal(seen[0].url, "https://ww2.eshipper.com/api/v2/ship?sort=PRICE");
  assert.equal(seen[0].init.method, "PUT");
  assert.equal(seen[0].init.headers.Authorization, "Bearer tok");
  assert.equal(JSON.parse(seen[0].init.body).serviceId, 5000123);
  assert.equal(r.alreadyExisted, false);
  assert.equal(r.data.order.orderId, "987654");
  assert.equal((await createShipmentCall(fakeFetch(208, REPLY), "tok", request())).alreadyExisted, true);
});

test("createShipmentCall: 400 field errors become a readable message; 401 keeps its status", async () => {
  const bad = { type: "ValidationError", message: "Invalid request", fieldErrors: [{ objectName: "to", field: "zip", message: "must not be blank" }, { field: "serviceId", message: "unknown service" }], thirdPartyMessage: "Postal code not served" };
  await assert.rejects(createShipmentCall(fakeFetch(400, bad), "tok", request()), (e) => {
    assert.equal(e.status, 400);
    assert.equal(e.message, "eShipper said no (HTTP 400): Invalid request; to.zip: must not be blank; serviceId: unknown service; Carrier: Postal code not served");
    return true;
  });
  await assert.rejects(createShipmentCall(fakeFetch(401, ""), "tok", request()), (e) => e.status === 401 && /HTTP 401/.test(e.message));
  // A 2xx without a shipment number is not taken as a label.
  await assert.rejects(createShipmentCall(fakeFetch(201, { message: "hmm" }), "tok", request()), /without a shipment number/);
});

test("createShipmentCall: a time-out warns that the shipment may exist", async () => {
  const slow = async () => { const e = new Error("t"); e.name = "TimeoutError"; throw e; };
  await assert.rejects(createShipmentCall(slow, "tok", request()), /may still have been created/);
});

test("cancelShipmentCall and labelCall", async () => {
  const seen = [];
  const r = await cancelShipmentCall(fakeFetch(200, { order: [{ orderId: "987654", message: "Cancelled" }] }, seen), "tok", "987654");
  assert.equal(seen[0].init.method, "DELETE");
  assert.equal(seen[0].url, "https://ww2.eshipper.com/api/v2/ship/cancel");
  assert.deepEqual(JSON.parse(seen[0].init.body), { order: { orderId: "987654" } });
  assert.equal(r.message, "Cancelled");
  await assert.rejects(cancelShipmentCall(fakeFetch(400, { message: "Already picked up" }), "tok", "987654"), /Already picked up/);

  const lseen = [];
  const label = await labelCall(fakeFetch(200, JSON.stringify(Buffer.from("%PDF-1.4 x").toString("base64")), lseen), "tok", "987654");
  assert.equal(lseen[0].init.method, "GET");
  assert.equal(lseen[0].url, "https://ww2.eshipper.com/api/v2/ship/987654/label");
  assert.equal(label.type, "PDF");
  await assert.rejects(labelCall(fakeFetch(404, { message: "nope" }), "tok", "987654"), /no label/);
  await assert.rejects(labelCall(fakeFetch(200, "x"), "tok", "../etc"), /isn't an eShipper order number/);
});

test("error messages: status only when eShipper says nothing", () => {
  assert.equal(eshipperErrorMessage(500, null), "eShipper said no (HTTP 500).");
  assert.equal(eshipperErrorMessage(400, { errors: ["bad date"] }), "eShipper said no (HTTP 400): bad date");
});

// ── Review fixes ─────────────────────────────────────────────────────────────────────────────
test("create must match the confirmed preview: same live/test mode, same request, and a preview at all", () => {
  const hash = shipRequestHash(request());
  assert.equal(hash, shipRequestHash(request()), "same request, same fingerprint");
  assert.equal(createMismatch({ expectLive: false, requestHash: hash, liveLabels: false, hash }), null);
  assert.equal(createMismatch({ expectLive: true, requestHash: hash, liveLabels: true, hash }), null);
  // Previewed as a test, then the switch was turned on: refused, never a silent real label.
  assert.match(createMismatch({ expectLive: false, requestHash: hash, liveLabels: true, hash }), /switched ON.*REAL/);
  assert.match(createMismatch({ expectLive: true, requestHash: hash, liveLabels: false, hash }), /switched OFF/);
  // Boxes edited after the price check, or no preview at all.
  const other = buildShipRequest({ from: { ...STORE_ADDRESS, email: "s@x.ca" }, to: shipToOf(ORDER), boxes: [{ lengthIn: 12, widthIn: 9, heightIn: 9, weightLb: 20 }], pickup: PICKUP, serviceId: "5000123", reference: "AWM-3XYZ123", storeEmail: "s@x.ca" });
  assert.match(createMismatch({ expectLive: false, requestHash: hash, liveLabels: false, hash: shipRequestHash(other) }), /changed since the price check/);
  assert.match(createMismatch({ requestHash: hash, liveLabels: false, hash }), /check the price first/);
  assert.match(createMismatch({ expectLive: false, requestHash: "", liveLabels: false, hash }), /check the price first/);
});

test("createShipmentCall: dropped connections, 5xx and answers without a number are 'may exist', not 'no'", async () => {
  const reset = async () => { throw new TypeError("fetch failed"); };
  await assert.rejects(createShipmentCall(reset, "tok", request()), (e) => e.unknownOutcome === true && e.status === 0 && /may still have been created/.test(e.message));
  for (const status of [500, 502, 503, 504]) {
    await assert.rejects(createShipmentCall(fakeFetch(status, ""), "tok", request()), (e) => e.unknownOutcome === true && e.status === status && /may still have been created/.test(e.message));
  }
  const slow = async () => { const e = new Error("t"); e.name = "TimeoutError"; throw e; };
  await assert.rejects(createShipmentCall(slow, "tok", request()), (e) => e.unknownOutcome === true && e.status === -1);
  await assert.rejects(createShipmentCall(fakeFetch(201, { message: "hmm" }), "tok", request()), (e) => e.unknownOutcome === true);
  // A clear "no" (4xx) is not marked unknown: a new try is safe.
  await assert.rejects(createShipmentCall(fakeFetch(400, { message: "bad" }), "tok", request()), (e) => !e.unknownOutcome);
});

test("an unknown-outcome attempt blocks a new label until it is cleared", () => {
  const held = newUnknownShipment({ request: request(), serviceName: "Purolator Ground", reason: "timed out", by: "owner@x", now: NOW });
  assert.equal(held.status, "unknown");
  assert.equal(held.testMode, false);
  assert.equal(held.eshipperOrderId, "");
  assert.equal(activeShipment([held]), held);
  assert.match(cannotCreate([held]), /no clear answer/);
  const cleared = markCancelled([held], { by: "owner@x", now: NOW, message: "checked" });
  assert.equal(cleared[0].status, "cancelled");
  assert.equal(cannotCreate(cleared), null);
});

test("pickup today: the closing time must leave the carrier time to come, and the ready time can't have passed", () => {
  // NOW is 10:00 in Toronto.
  assert.ok(cleanPickup({ ...PICKUP, date: "2026-12-16", readyTime: "10:00", closeTime: "11:30" }, NOW).pickup);
  assert.match(cleanPickup({ ...PICKUP, date: "2026-12-16", readyTime: "10:00", closeTime: "11:00" }, NOW).error, /Too late for a pickup today/);
  assert.match(cleanPickup({ ...PICKUP, date: "2026-12-16", readyTime: "08:00", closeTime: "17:00" }, NOW).error, /already passed/);
  // 18:00 Toronto: a 12:00–17:00 pickup today is refused; tomorrow's is fine.
  const evening = new Date("2026-12-16T23:00:00Z");
  assert.match(cleanPickup({ ...PICKUP, date: "2026-12-16" }, evening).error, /Too late/);
  assert.ok(cleanPickup(PICKUP, evening).pickup);
});

test("split mixed carts: a part whose shipping was paid on another part points at that part", () => {
  const carrier = { ...ORDER, id: "m1-CUSTOM", isSplitOrder: true, shippingPaidOn: null, splitSiblingIds: ["m1-APPAREL"] };
  const apparel = { ...ORDER, id: "m1-APPAREL", isSplitOrder: true, shippingClassId: null, shippingClassType: null, shippingPaidOn: "m1-CUSTOM" };
  assert.equal(shippingPartIdOf(carrier), null, "the part with the class keeps its own label");
  assert.equal(shippingPartIdOf(apparel), "m1-CUSTOM");
  assert.equal(shippingPartIdOf({ ...apparel, isPickup: true }), null);
  assert.equal(shippingPartIdOf({ ...apparel, isSplitOrder: false }), null);
  assert.equal(shippingPartIdOf({ ...apparel, shippingPaidOn: "../x" }), null);
  assert.equal(shippingPartIdOf(ORDER), null);
});
