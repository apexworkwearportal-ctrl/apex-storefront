// node --test tests/eshipper-shipments.test.mjs   (pure logic; eShipper is stood in for, never called)
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  activeShipment, boxRowsFromPackages, buildShipRequest, cancelShipmentCall, cannotCreate, cleanBoxes, cleanPickup, createShipmentCall,
  cleanInsurance, createMismatch, orderIdOfReply, replyShape, shipReplyOf, defaultPickup, eshipperErrorMessage, insuranceOfRequest, insuredAmounts, isEshipperOrder, labelCall, labelFromAnswer, localTime, markCancelled, newTestShipment, newUnknownShipment,
  parseShipReply, quoteForService, quoteRequestFromShip, serviceIdOf, shippingPartIdOf, shipRequestHash, shipToOf, shipToProblem,
  checkServiceChoice, defaultServiceId, LABEL_QUOTE_TTL_MS, labelEligibility, labelHostOf, liveSwitchMismatch, paidShippingOf, priceMoved, serviceChoices, shipsFromStore, signLabelQuote, verifyLabelQuote,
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
test("pickup defaults: next business day in Toronto, 10:00–16:00, front door, Unit 15 inside Canada Copier", () => {
  assert.deepEqual(defaultPickup(NOW), { date: "2026-12-17", readyTime: "10:00", closeTime: "16:00", location: "FrontDoor", instructions: "Unit 15, Inside Canada Copier" });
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
    pickupTime: "12:00", closingTime: "17:00",
    location: "Shipping", instructions: "Unit 15",
  });
  // eShipper reads LocalTime as a time string (the {hour,minute,...} object made every live create a bare HTTP 400).
  assert.equal(localTime("09:45"), "09:45");
  assert.equal(localTime("9:05"), "09:05");
  // No insurance by default: the same bytes as before the choice existed.
  assert.equal(r.insuranceType, "Carrier");
  assert.ok(r.packages.packages.every((p) => !("insuranceAmount" in p)));
});

test("ship request: a customer without phone or email gets the store's; a company is still residential by default", () => {
  const to = shipToOf({ ...ORDER, shippingAddress: { ...ORDER.shippingAddress, ShipPhone: "", ShipEmail: "", ShipCompany: "Acme Ltd" } });
  const r = buildShipRequest({ from: STORE_ADDRESS, to, boxes: [{ lengthIn: 12, widthIn: 9, heightIn: 3, weightLb: 0.4 }], pickup: PICKUP, serviceId: "9", reference: "AWM-1", storeEmail: "shop@example.com" });
  assert.equal(r.to.phone, "+16475701249");
  assert.equal(r.to.email, "shop@example.com");
  assert.equal(r.to.company, "Acme Ltd");
  // Owner decision 2026-12-18: residential by default, whatever the company name says.
  assert.equal(r.to.residential, true);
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
  assert.equal(eshipperErrorMessage(400, null, "\"\""), "eShipper said no (HTTP 400).");
});

test("error messages: code / type / Spring bodies and raw replies are never hidden", () => {
  assert.equal(eshipperErrorMessage(400, { code: "E123", type: "BAD_REQUEST" }), "eShipper said no (HTTP 400): code E123; BAD_REQUEST");
  assert.equal(eshipperErrorMessage(400, { timestamp: "x", status: 400, error: "Bad Request", path: "/api/v2/ship" }), "eShipper said no (HTTP 400): Bad Request");
  assert.equal(eshipperErrorMessage(400, null, "<html>Bad   request</html>"), "eShipper said no (HTTP 400): eShipper's reply: <html>Bad request</html>");
});

test("createShipmentCall: a 400 with a non-JSON body shows the start of it", async () => {
  const fetchText = async () => ({ status: 400, text: async () => "JSON parse error: Cannot deserialize value of type LocalTime" });
  await assert.rejects(createShipmentCall(fetchText, "tok", request()), (e) => e.status === 400 && /Cannot deserialize value of type LocalTime/.test(e.message));
});

test("insurance: none by default; insured sends the type and splits the value over the boxes", () => {
  assert.deepEqual(cleanInsurance(undefined), { insurance: { type: "none", value: 0 } });
  assert.deepEqual(cleanInsurance({ type: "bogus", value: 50 }), { insurance: { type: "none", value: 0 } });
  assert.match(cleanInsurance({ type: "eShipper", value: "" }).error, /value to insure/);
  assert.match(cleanInsurance({ type: "Carrier", value: -5 }).error, /value to insure/);
  assert.match(cleanInsurance({ type: "Carrier", value: 30000 }).error, /at most/);
  assert.deepEqual(cleanInsurance({ type: "eShipper", value: "500.005" }), { insurance: { type: "eShipper", value: 500.01 } });
  assert.deepEqual(insuredAmounts(100, 3), [33.34, 33.33, 33.33]);
  const base = request();
  const insured = buildShipRequest({
    from: STORE_ADDRESS, to: shipToOf(ORDER), boxes: cleanBoxes([{ count: 2, lengthIn: 12, widthIn: 9, heightIn: 9, weightLb: 9.2 }]).boxes,
    pickup: PICKUP, serviceId: serviceIdOf(ORDER), reference: ORDER.orderCode, storeEmail: "shop@example.com", insurance: { type: "eShipper", value: 501 },
  });
  assert.equal(insured.insuranceType, "eShipper");
  assert.deepEqual(insured.packages.packages.map((p) => p.insuranceAmount), [250.5, 250.5]);
  // The price check carries the same insured boxes, and the request hash differs from the uninsured one.
  assert.deepEqual(quoteRequestFromShip(insured).packages, insured.packages);
  assert.notEqual(shipRequestHash(insured), shipRequestHash(base));
  assert.deepEqual(insuranceOfRequest(insured), { type: "eShipper", value: 501 });
  assert.deepEqual(insuranceOfRequest(base), { type: "none", value: 0 });
  assert.deepEqual(newTestShipment({ request: insured, now: NOW }).insurance, { type: "eShipper", value: 501 });
  assert.deepEqual(newTestShipment({ request: base, now: NOW }).pickupRequested, { date: "2026-12-17", readyTime: "12:00", closeTime: "17:00", location: "Shipping", instructions: "Unit 15" });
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

// ── Every order the shop ships outside the local cities gets the card ─────────────────────────
const CITIES = ["Toronto", "Mississauga", "Hamilton"];
const addr = (city, zip, state = "ON", country = "CA") => ({ ShipFName: "Sam", ShipLName: "Lee", ShipAddr: "1 King St", ShipCity: city, ShipState: state, ShipZip: zip, ShipCountry: country });
const APPAREL_LINE = { productId: "ss-123", isApparel: true, quantity: 12, price: 20 };
const PRINT_LINE = { productId: "custom-flyer", isCustom: true, quantity: 500, price: 0.4 };
const SUPPLIER_LINE = { productId: "1234", quantity: 250, price: 0.2 };

test("card eligibility: outside the local cities, whatever shipping the customer chose", () => {
  const apparel = { id: "o1", items: [APPAREL_LINE], shippingClassType: "apparel", shippingClassId: "std-apparel", shippingAddress: addr("Ottawa", "K1A 0B1") };
  assert.deepEqual(labelEligibility(apparel, CITIES), { eligible: true, reason: "outside_local", note: "" });
  const print = { id: "o2", items: [PRINT_LINE], shippingClassType: "custom", shippingAddress: addr("Vancouver", "V6B 1A1", "BC") };
  assert.equal(labelEligibility(print, CITIES).eligible, true);
  // Paid with an eShipper rate: always (as before), even if the city is on the list.
  assert.equal(labelEligibility({ ...ORDER, items: [APPAREL_LINE], shippingAddress: addr("Toronto", "M5V 2T6") }, CITIES).reason, "eshipper_paid");
});

test("card eligibility: local cities, pickups and print-supplier orders get no card", () => {
  const local = { id: "o3", items: [APPAREL_LINE], shippingClassType: "apparel", shippingAddress: addr("Mississauga", "L4W 4K1") };
  const r = labelEligibility(local, CITIES);
  assert.equal(r.eligible, false);
  assert.equal(r.reason, "local");
  assert.match(r.note, /Local delivery/);
  // A local city name with a far-away postal code is not local.
  assert.equal(labelEligibility({ ...local, shippingAddress: addr("Mississauga", "K1A 0B1") }, CITIES).eligible, true);
  assert.equal(labelEligibility({ ...local, isPickup: true }, CITIES).reason, "pickup");
  assert.equal(labelEligibility({ ...local, fulfillmentMethod: "pickup", shippingAddress: addr("Ottawa", "K1A 0B1") }, CITIES).eligible, false);
  const supplier = { id: "o4", items: [SUPPLIER_LINE], shippingClassType: "sinalite", shippingAddress: addr("Ottawa", "K1A 0B1") };
  assert.equal(labelEligibility(supplier, CITIES).reason, "supplier");
  assert.equal(shipsFromStore(supplier), false);
  // Marked produced in-house: the shop ships it.
  for (const flag of [{ isInHouse: true }, { isProducedInHouse: true }, { productionType: "in_house" }]) {
    assert.equal(labelEligibility({ ...supplier, ...flag }, CITIES).eligible, true);
  }
  assert.equal(labelEligibility({ ...supplier, isInHouse: true, shippingAddress: addr("Hamilton", "L8P 4R5") }, CITIES).reason, "local");
  assert.equal(labelEligibility(null, CITIES).eligible, false);
});

test("card eligibility: split parts by their kind", () => {
  const base = { isSplitOrder: true, shippingAddress: addr("Calgary", "T2P 1J9", "AB") };
  assert.equal(shipsFromStore({ ...base, splitType: "APPAREL", items: [] }), true);
  assert.equal(shipsFromStore({ ...base, splitType: "CUSTOM", items: [] }), true);
  assert.equal(shipsFromStore({ ...base, splitType: "SINALITE", items: [] }), false);
  assert.equal(labelEligibility({ ...base, splitType: "APPAREL", items: [], shippingPaidOn: "m1-SINALITE" }, CITIES).eligible, true);
});

test("what the customer paid for shipping: the whole cart's on a split part", () => {
  assert.deepEqual(paidShippingOf({ ...ORDER, totals: { shipping: "21.40" } }), { serviceId: "5000123", name: "Purolator Ground", amount: 21.4 });
  assert.equal(paidShippingOf({ isSplitOrder: true, totals: { shipping: "0.00" }, parentTotals: { shipping: 30 } }).amount, 30);
  assert.equal(paidShippingOf({ originalShippingCharged: 12.5, totals: { shipping: 15 } }).amount, 12.5);
  assert.deepEqual(paidShippingOf({}), { serviceId: null, name: "", amount: null });
});

// ── Service choice ────────────────────────────────────────────────────────────────────────────
const QUOTES = [
  { serviceId: 5000123, carrierName: "Purolator", serviceName: "Ground", transitDays: 3, totalCharge: "21.40", totalChargedAmount: 24.18, currency: "CAD" },
  { serviceId: 77, carrierName: "UPS", serviceName: "UPS Standard", transitDays: "4", totalCharge: 18.05, currency: "CAD" },
  { serviceId: 9, carrierName: "FedEx", serviceName: "Priority", transitDays: 1, totalCharge: 44 },
  { serviceId: "bad id", totalCharge: 5 },
  { serviceId: 10, totalCharge: null },
  { serviceId: 77, totalCharge: 1 },
];

test("services: every usable quote, cheapest first, eShipper's price without markup", () => {
  const list = serviceChoices(QUOTES);
  assert.deepEqual(list.map((s) => s.serviceId), ["77", "5000123", "9"]);
  assert.deepEqual(list[1], { serviceId: "5000123", carrierName: "Purolator", serviceName: "Ground", name: "Purolator Ground", transitDays: 3, charge: 21.4, chargedWithTax: 24.18, currency: "CAD" });
  assert.equal(list[0].name, "UPS Standard");
  assert.equal(list[0].transitDays, 4);
  assert.deepEqual(serviceChoices(null), []);
});

test("services: the customer's service is pre-selected when offered, else the cheapest", () => {
  const list = serviceChoices(QUOTES);
  assert.equal(defaultServiceId(list, "5000123"), "5000123");
  assert.equal(defaultServiceId(list, "424242"), "77");
  assert.equal(defaultServiceId(list, null), "77");
  assert.equal(defaultServiceId([], "5000123"), "");
});

test("service choice: only a signed price note for this exact request and service", () => {
  const secret = "test-secret";
  const now = Date.parse("2026-12-16T15:00:00Z");
  const hash = shipRequestHash(request());
  const token = signLabelQuote({ hash, serviceId: "5000123", name: "Purolator Ground", charge: 21.4 }, secret, now);
  assert.equal(checkServiceChoice({ token, serviceId: "5000123", hash, secret, now }).choice.charge, 21.4);
  assert.match(checkServiceChoice({ token: "", serviceId: "5000123", hash, secret, now }).error, /Check live prices first/);
  assert.match(checkServiceChoice({ token, serviceId: "77", hash, secret, now }).error, /doesn't match/);
  assert.match(checkServiceChoice({ token, serviceId: "5000123", hash: "other", secret, now }).error, /boxes or pickup changed/);
  assert.match(checkServiceChoice({ token, serviceId: "5000123", hash, secret: "another", now }).error, /run out|isn't valid/);
  assert.match(checkServiceChoice({ token, serviceId: "5000123", hash, secret, now: now + LABEL_QUOTE_TTL_MS + 1 }).error, /run out/);
  // A note edited in the browser (a cheaper price) fails the signature.
  const [body, sig] = token.split(".");
  const forged = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(body, "base64url").toString()), charge: 1 })).toString("base64url");
  assert.equal(verifyLabelQuote(`${forged}.${sig}`, secret, now), null);
  assert.equal(signLabelQuote({ hash }, "", now), null);
  // Changing the service changes the request (and so its fingerprint).
  const other = buildShipRequest({ from: STORE_ADDRESS, to: shipToOf(ORDER), boxes: cleanBoxes([{ count: 2, lengthIn: 12, widthIn: 9, heightIn: 9, weightLb: 9.2 }]).boxes, pickup: PICKUP, serviceId: "77", reference: ORDER.orderCode, storeEmail: "shop@example.com" });
  assert.notEqual(shipRequestHash(other), hash);
});

test("live label: refused when eShipper's price moved more than 1% (or wasn't confirmed)", () => {
  assert.equal(priceMoved(21.4, 21.4), false);
  assert.equal(priceMoved(21.4, 21.61), false, "under 1% is fine");
  assert.equal(priceMoved(21.4, 21.7), true);
  assert.equal(priceMoved(21.4, 20.9), true, "down counts too");
  assert.equal(priceMoved(0.5, 0.51), false, "a cent is always fine");
  assert.equal(priceMoved(null, 21.4), true);
  assert.equal(priceMoved(21.4, undefined), true);
});

// ── Split mixed carts: ONE label for the parts the shop ships ─────────────────────────────────
const LABEL = { status: "created", testMode: true, eshipperOrderId: "" };
const splitCart = ({ sinaliteInHouse = false, labels = {} } = {}) => {
  const ids = ["c1-SINALITE", "c1-CUSTOM", "c1-APPAREL"];
  const splitParts = [
    { id: ids[0], splitType: "SINALITE", label: "Print" },
    { id: ids[1], splitType: "CUSTOM", label: "Custom print" },
    { id: ids[2], splitType: "APPAREL", label: "Apparel" },
  ];
  const shipping = { "c1-SINALITE": "15.00", "c1-CUSTOM": "0.00", "c1-APPAREL": "10.00" };
  return ids.map((id, i) => ({
    id,
    isSplitOrder: true,
    splitType: splitParts[i].splitType,
    splitParts,
    splitSiblingIds: ids.filter((x) => x !== id),
    shippingPaidOn: i === 0 ? null : ids[0],
    shippingAddress: addr("Calgary", "T2P 1J9", "AB"),
    items: [],
    totals: { shipping: shipping[id] },
    parentTotals: { shipping: "25.00" },
    ...(i === 0 && sinaliteInHouse ? { isInHouse: true } : {}),
    eshipperShipments: labels[id] ? [labels[id]] : [],
  }));
};

test("split cart: the first part the shop ships holds the label and covers every shop part", () => {
  const [sl, custom, apparel] = splitCart();
  // The supplier ships the SinaLite part: custom print and apparel share one label, on custom print.
  for (const page of [custom, apparel]) {
    const r = labelHostOf(page, [sl, custom, apparel].filter((o) => o !== page));
    assert.equal(r.host.id, "c1-CUSTOM");
    assert.deepEqual(r.sharing.map((o) => o.id), ["c1-CUSTOM", "c1-APPAREL"]);
  }
  // The SinaLite part keeps its own (no card: the supplier ships it).
  assert.equal(labelHostOf(sl, [custom, apparel]).host.id, "c1-SINALITE");
  assert.equal(labelEligibility(sl, CITIES).reason, "supplier");
  // Produced in-house: the SinaLite part ships with the rest and holds the label.
  const [sl2, , apparel2] = splitCart({ sinaliteInHouse: true });
  const r = labelHostOf(apparel2, [sl2]);
  assert.equal(r.host.id, "c1-SINALITE");
  // A normal order is its own host.
  assert.equal(labelHostOf(ORDER, []).host, ORDER);
});

test("split cart: a label that already exists wins, so no second label and View / Cancel find it", () => {
  // Made on the apparel part, then the SinaLite part was marked produced in-house.
  const [sl, custom, apparel] = splitCart({ sinaliteInHouse: true, labels: { "c1-APPAREL": LABEL } });
  for (const page of [sl, custom, apparel]) {
    const r = labelHostOf(page, [sl, custom, apparel].filter((o) => o !== page));
    assert.equal(r.host.id, "c1-APPAREL", `from ${page.id}`);
    assert.match(cannotCreate(r.host.eshipperShipments), /already has a test shipment/);
  }
  // Made on the SinaLite part under the older rules (eShipper-paid cart): the apparel page finds it.
  const [sl3, , apparel3] = splitCart({ labels: { "c1-SINALITE": LABEL } });
  const r = labelHostOf(apparel3, [sl3]);
  assert.equal(r.host.id, "c1-SINALITE");
  assert.deepEqual(r.sharing.map((o) => o.id), ["c1-SINALITE"]);
  // A cancelled label doesn't count.
  const [sl4, custom4, apparel4] = splitCart({ labels: { "c1-APPAREL": { ...LABEL, status: "cancelled" } } });
  assert.equal(labelHostOf(apparel4, [sl4, custom4]).host.id, "c1-CUSTOM");
});

test("what the customer paid: only the shipping of the parts this label covers", () => {
  const [sl, custom, apparel] = splitCart();
  // The supplier's part of the shipping is not this label's.
  assert.equal(paidShippingOf(custom, [custom, apparel]).amount, 10);
  // Every part shares the label: the whole cart's shipping.
  const parts = splitCart({ sinaliteInHouse: true });
  assert.equal(paidShippingOf(parts[0], parts).amount, 25);
  // A part's edited shipping (originalShippingCharged) is what it was charged.
  assert.equal(paidShippingOf(custom, [custom, { ...apparel, originalShippingCharged: 8 }]).amount, 8);
  assert.equal(paidShippingOf(sl, [sl]).amount, 15);
});

test("eShipper rate on an order the print supplier ships: no card", () => {
  const supplierPaid = { ...ORDER, id: "o9", items: [SUPPLIER_LINE], shippingAddress: addr("Ottawa", "K1A 0B1") };
  assert.equal(isEshipperOrder(supplierPaid), true);
  assert.equal(labelEligibility(supplierPaid, CITIES).reason, "supplier");
  assert.equal(labelEligibility({ ...supplierPaid, isInHouse: true }, CITIES).reason, "eshipper_paid");
});

test("create: the live switch must be as the owner saw it", () => {
  assert.equal(liveSwitchMismatch(false, false), null);
  assert.equal(liveSwitchMismatch(true, true), null);
  assert.match(liveSwitchMismatch(false, true), /switched ON.*REAL/);
  assert.match(liveSwitchMismatch(true, false), /switched OFF/);
  assert.match(liveSwitchMismatch(undefined, false), /check the price first/);
});

test("ship replies: the shipment number wherever eShipper puts it; none means 'may exist', with the reply's shape", async () => {
  assert.equal(orderIdOfReply({ order: { orderId: "123" } }), "123");
  assert.equal(orderIdOfReply({ order: { orderId: 456 } }), "456");
  assert.equal(orderIdOfReply([{ order: { orderId: "789" } }]), "789");
  assert.equal(orderIdOfReply({ data: { order: { orderId: "321" } } }), "321");
  assert.equal(orderIdOfReply({ orderId: "654" }), "654");
  assert.equal(orderIdOfReply({ order: { orderId: "", id: "5000012380459" } }), "5000012380459");
  assert.equal(orderIdOfReply({ order: { orderId: "" }, message: "x" }), "");
  assert.equal(orderIdOfReply(null), "");
  assert.deepEqual(shipReplyOf([{ data: { order: { orderId: "1" }, trackingNumber: "T" } }]), { order: { orderId: "1" }, trackingNumber: "T" });
  assert.equal(replyShape({ carrier: {}, trackingNumber: "T" }), "a reply with: carrier, trackingNumber");
  assert.equal(replyShape(null), "an empty reply");
  // A list-wrapped reply is a success now.
  const ok = await createShipmentCall(fakeFetch(201, [REPLY]), "tok", request());
  assert.equal(parseShipReply(ok.data).shipment.eshipperOrderId, "987654");
  // A 201 without any number: "may exist", with what the reply held (never its values), and the reply kept.
  await assert.rejects(createShipmentCall(fakeFetch(201, { trackingNumber: "1Z999", carrier: { carrierName: "UPS" } }), "tok", request()), (e) => {
    assert.equal(e.unknownOutcome, true);
    assert.match(e.message, /HTTP 201.*a reply with: trackingNumber, carrier/);
    assert.ok(!e.message.includes("1Z999"));
    const held = newUnknownShipment({ request: request(), reason: e.message, reply: e.reply, now: NOW });
    assert.equal(held.status, "unknown");
    assert.equal(held.trackingNumber, "1Z999");
    assert.equal(held.carrierName, "UPS");
    return true;
  });
  // The order number given when linking fills in a reply that lacks it.
  assert.equal(parseShipReply({ trackingNumber: "T" }, { orderId: "555" }).shipment.eshipperOrderId, "555");
});
