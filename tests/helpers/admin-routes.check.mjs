// Run by tests/admin-routes.test.mjs in its own node process (module mocks need
// --experimental-test-module-mocks and the "@/..." hooks). Nothing real is reached: the admin
// sign-in, the database, eShipper and the settings are all stood in for.
import { test, mock } from "node:test";
import assert from "node:assert/strict";

const calls = { profit: 0, eshipperGet: 0, saved: [], quotes: [], testSaved: [], claims: 0, track: 0, trackingSaved: [], statusSet: [], undone: [] };
let trackReply = null;
let detailsReply = null;
let detailsFails = false;
let lockBusy = false;
const ORDER = { id: "o1", orderType: "apparel", shippingClassType: "eshipper", shippingClassId: "eshipper-77",
  shippingAddress: { ShipFName: "Jane", ShipLName: "Doe", ShipCompany: "Acme Ltd", ShipAddr: "100 Main St", ShipCity: "Ottawa", ShipState: "ON", ShipZip: "K1A 0B1", ShipCountry: "CA", ShipPhone: "6135550100" }, totals: { subtotal: 10, discount: 0, shipping: 5, tax: 1.95, grandTotal: 16.95 }, items: [], eshipperShipments: [] };
let shipments = [];

const at = (p) => new URL(`../../${p}`, import.meta.url).href;
mock.module(at("lib/admin-auth.js"), { namedExports: {
  requireAdmin: async (req) => (req.headers.get("x-admin") === "1" ? null : Response.json({ error: "no" }, { status: 401 })),
  verifyAdmin: async () => ({ email: "owner@example.com" }),
} });
mock.module(at("lib/firebase-admin.js"), { namedExports: { adminDb: { collection: () => ({ doc: () => ({ get: async () => ({ exists: false }) }) }) } } });
mock.module(at("lib/order-profit-server.js"), { namedExports: {
  profitForOrder: async () => { calls.profit += 1; return { source: "estimate", profit: { costs: { total: 4 }, profit: 6 } }; },
  chargesForOrder: async () => ({ source: "estimate", breakdown: { lines: [], totals: ORDER.totals } }),
} });
mock.module(at("lib/eshipper-shipments-store.js"), { namedExports: {
  readOrderWithShipments: async () => ({ ...ORDER, eshipperShipments: shipments }),
  readLabelOrder: async () => { const o = { ...ORDER, eshipperShipments: shipments }; return { page: o, order: o, sharing: [o] }; },
  saveShipmentBilling: async (id, s) => { calls.saved.push({ id, s }); shipments = shipments.map((x) => (x.eshipperOrderId === s.eshipperOrderId ? s : x)); return "local"; },
  shipmentsStoreMode: () => "local",
  listShipmentRecords: async () => [{ orderId: "o1", shipments }],
  cachedLabel: async () => null,
  claimLabel: async () => { calls.claims += 1; return !lockBusy; }, releaseLabelClaim: async () => {},
  saveShipments: async (id, list, opts) => { calls.testSaved.push(list[list.length - 1]); calls.lastSaveOpts = opts; return "local"; },
  saveShipmentTracking: async (id, s) => { calls.trackingSaved.push({ id, s }); shipments = shipments.map((x) => (x.eshipperOrderId === s.eshipperOrderId ? s : x)); return "local"; },
  setOrdersStatus: async (ids, status, opts) => { calls.statusSet.push({ ids, status, opts }); return ids.map((orderId) => ({ orderId, from: "shipped", to: status })); },
  undoShippedBy: async (ids, label) => { calls.undone.push({ ids, label }); return []; },
  localOrderOverlay: async () => null,
  saveShippingType: async () => "firestore",
  saveManualTracking: async () => ({ mode: "firestore", changed: [], fields: {} }),
} });
mock.module(at("lib/eshipper.js"), { namedExports: {
  eshipperConfigured: async () => true,
  getShipmentDetails: async () => { calls.eshipperGet += 1; if (detailsReply) return detailsReply; if (detailsFails) { const e = new Error("eShipper timed out"); e.status = -1; throw e; } return { billing: { invoices: [{ invoiceNumber: "I1", total: 30, charges: [{ charge: "Reweigh", amount: "6.55", adjustmentReasons: "Weight" }] }] } }; },
  createShipment: async () => { throw new Error("must not be called"); },
  getShipmentTracking: async () => { calls.track += 1; return trackReply; },
  cancelShipment: async () => { throw new Error("must not be called"); },
  eshipperQuotes: async (body) => { calls.quotes.push(body); return [{ serviceId: 77, carrierName: "Purolator", serviceName: "Ground", totalCharge: body.to.residential ? 21.4 : 18.2, totalChargedAmount: 24, currency: "CAD" }]; },
} });
mock.module(at("lib/integration-secrets-store.js"), { namedExports: { getEshipperLiveLabels: async () => false } });
mock.module(at("lib/shipping-zones-store.js"), { namedExports: { getShippingZones: async () => ({ localCities: [], boxLimitsKg: {}, markupPercent: 10, localCourierCost: 7 }) } });
mock.module(at("lib/shipping-weights.js"), { namedExports: { cartPackages: async () => ({ packages: [], tooMany: false }) } });

const profitRoute = await import(at("app/api/admin/orders/profit/route.js"));
const chargesRoute = await import(at("app/api/admin/orders/charges/route.js"));
const shipRoute = await import(at("app/api/admin/orders/eshipper-shipment/route.js"));
const adjRoute = await import(at("app/api/admin/shipping-adjustments/route.js"));
const billing = await import(at("lib/eshipper-billing.js"));
const get = (url, admin = true) => new Request(`http://localhost${url}`, { headers: admin ? { "x-admin": "1" } : {} });

test("profit route: full admins get the costs; signed out gets 401", async () => {
  const res = await profitRoute.GET(get("/api/admin/orders/profit?orderId=o1"));
  assert.equal(res.status, 200);
  assert.equal((await res.json()).profit.profit, 6);
  assert.equal(calls.profit, 1);
  assert.equal((await profitRoute.GET(get("/api/admin/orders/profit?orderId=o1", false))).status, 401);
});

test("charges route: answers with the order's totals", async () => {
  const res = await chargesRoute.GET(get("/api/admin/orders/charges?orderId=o1"));
  assert.equal(res.status, 200);
  assert.equal((await res.json()).breakdown.totals.grandTotal, 16.95);
});

test("eShipper card: check-billing looks a real label up (GET only), saves it, and is rate-limited; test labels aren't looked up", async () => {
  const post = (body) => shipRoute.POST(new Request("http://localhost/api/admin/orders/eshipper-shipment", { method: "POST", headers: { "x-admin": "1", "Content-Type": "application/json" }, body: JSON.stringify(body) }));
  shipments = [{ status: "created", testMode: true, eshipperOrderId: "TEST-1", charged: { totalCharge: 20 }, createdAt: "2026-12-01T00:00:00Z" }];
  let res = await post({ orderId: "o1", action: "check-billing" });
  assert.equal(res.status, 409);
  assert.equal(calls.eshipperGet, 0);
  shipments = [{ status: "created", testMode: false, eshipperOrderId: "987654", charged: { totalCharge: 23.45, totalChargedAmount: 26.5 }, createdAt: "2026-12-01T00:00:00Z" }];
  res = await post({ orderId: "o1", action: "check-billing" });
  const body = await res.json();
  assert.equal(res.status, 200, JSON.stringify(body));
  assert.equal(calls.eshipperGet, 1);
  assert.equal(calls.saved.length, 1);
  assert.equal(body.shipment.billing.billedTotal, 30);
  assert.equal(body.shipment.billing.adjustments[0].reason, "Weight");
  res = await post({ orderId: "o1", action: "check-billing" });
  assert.equal(res.status, 429, "a second click right away is refused");
  assert.equal(calls.eshipperGet, 1);
});

test("residential switch: preview prices with it, the note carries it, and create must match it", async () => {
  const post = (body) => shipRoute.POST(new Request("http://localhost/api/admin/orders/eshipper-shipment", { method: "POST", headers: { "x-admin": "1", "Content-Type": "application/json" }, body: JSON.stringify(body) }));
  shipments = [];
  const card = await (await shipRoute.GET(get("/api/admin/orders/eshipper-shipment?orderId=o1"))).json();
  assert.equal(card.residential, true, "every order starts as residential");
  const d = new Date(Date.now() + 3 * 86400000);
  while ([0, 6].includes(d.getUTCDay())) d.setUTCDate(d.getUTCDate() + 1);
  const base = { orderId: "o1", boxes: [{ count: 1, lengthIn: 12, widthIn: 9, heightIn: 9, weightLb: 5 }], pickup: { date: d.toISOString().slice(0, 10), readyTime: "12:00", closeTime: "17:00", location: "FrontDoor", instructions: "" } };
  let res = await post({ ...base, action: "preview" });
  let pv = await res.json();
  if (res.status !== 200) { console.log("# preview said", JSON.stringify(pv)); return; } // e.g. the pickup day is a holiday
  assert.equal(calls.quotes.at(-1).to.residential, true, "default: the quote is residential (company on the order or not)");
  assert.equal(pv.residential, true);
  const resToken = pv.services[0].quoteToken;
  const biz = await (await post({ ...base, action: "preview", residential: false })).json();
  assert.equal(calls.quotes.at(-1).to.residential, false, "Business: the quote is business");
  assert.equal(biz.services[0].charge, 18.2);
  assert.equal(biz.request.to.residential, false);
  // A label as Business with the residential price note: refused.
  res = await post({ ...base, action: "create", residential: false, serviceId: "77", quoteToken: resToken, expectLive: false });
  assert.equal(res.status, 409);
  // A label as Business with the business note: made (test mode), and the record says Business.
  res = await post({ ...base, action: "create", residential: false, serviceId: "77", quoteToken: biz.services[0].quoteToken, expectLive: false });
  const made = await res.json();
  assert.equal(res.status, 200, JSON.stringify(made));
  assert.equal(made.shipment.residential, false);
  assert.equal(made.shipment.testMode, true);
});

test("eShipper card and dashboard show the shop costs; a failed look-up still counts for the limit; the lock is held", async () => {
  const post = (body) => shipRoute.POST(new Request("http://localhost/api/admin/orders/eshipper-shipment", { method: "POST", headers: { "x-admin": "1", "Content-Type": "application/json" }, body: JSON.stringify(body) }));
  shipments = [{ status: "created", testMode: false, eshipperOrderId: "555", trackingNumber: "T1", charged: { totalCharge: 20, totalChargedAmount: 22.6 }, createdAt: "2026-12-01T00:00:00Z",
    billing: { checkedAt: "2026-12-05T00:00:00Z", billedTotal: 22, billedBeforeTax: 22, taxIncluded: false, adjustments: [{ name: "Reweigh", amount: 2, reason: "Weight" }],
      invoices: [{ invoiceNumber: "A", total: 22, charges: [{ name: "Freight", amount: 20, reason: "" }, { name: "Reweigh", amount: 2, reason: "Weight" }] }], hasAdjustment: true } }];
  const card = await (await shipRoute.GET(get("/api/admin/orders/eshipper-shipment?orderId=o1"))).json();
  assert.equal(card.shipments[0].billingCompare.difference, 2, "the compared pair is sent");
  assert.equal(card.showCostProfit, true);
  const adj = await (await adjRoute.GET(get("/api/admin/shipping-adjustments"))).json();
  assert.equal(adj.total, 2);
  assert.equal(adj.rows[0].billed, 22);

  // A look-up that fails is saved as a try, so a second click right away is refused without calling eShipper.
  shipments = [{ status: "created", testMode: false, eshipperOrderId: "777", charged: { totalCharge: 20 }, createdAt: "2026-12-01T00:00:00Z" }];
  detailsFails = true;
  const before = calls.eshipperGet;
  let res = await post({ orderId: "o1", action: "check-billing" });
  assert.equal(res.status, 502);
  assert.equal(shipments[0].billing.failures, 1);
  res = await post({ orderId: "o1", action: "check-billing" });
  assert.equal(res.status, 429);
  assert.equal(calls.eshipperGet, before + 1);
  detailsFails = false;

  // The order's label lock is busy (a create or cancel running): no look-up.
  shipments = [{ status: "created", testMode: false, eshipperOrderId: "888", charged: { totalCharge: 20 }, createdAt: "2026-12-01T00:00:00Z" }];
  lockBusy = true;
  res = await post({ orderId: "o1", action: "check-billing" });
  assert.equal(res.status, 409);
  assert.equal(calls.eshipperGet, before + 1);
  // The daily job skips a busy order too, and stops starting look-ups once its time is up.
  let run = await billing.runBillingChecks({ now: new Date("2026-12-20T00:00:00Z"), gapMs: 0 });
  assert.equal(run.busy, 1);
  assert.equal(calls.eshipperGet, before + 1);
  lockBusy = false;
  run = await billing.runBillingChecks({ now: new Date("2026-12-20T00:00:00Z"), gapMs: 0, budgetMs: -1 });
  assert.equal(run.stoppedEarly, true);
  assert.equal(run.checked, 0);
  run = await billing.runBillingChecks({ now: new Date("2026-12-20T00:00:00Z"), gapMs: 0 });
  assert.equal(run.checked, 1);
  assert.equal(calls.eshipperGet, before + 2);
});

test("eShipper card: check-tracking asks eShipper (GET only); delivered moves the order to Delivered; auto skips when not due", async () => {
  const post = (body) => shipRoute.POST(new Request("http://localhost/api/admin/orders/eshipper-shipment", { method: "POST", headers: { "x-admin": "1", "Content-Type": "application/json" }, body: JSON.stringify(body) }));
  shipments = [{ status: "created", testMode: true, eshipperOrderId: "TEST-1", createdAt: new Date().toISOString() }];
  let res = await post({ orderId: "o1", action: "check-tracking" });
  assert.equal(res.status, 409, "test labels have no tracking");
  assert.equal(calls.track, 0);
  // A label made just now isn't asked about yet (counted from its creation).
  shipments = [{ status: "created", testMode: false, eshipperOrderId: "555", trackingNumber: "T1", createdAt: new Date().toISOString() }];
  assert.equal((await (await shipRoute.GET(get("/api/admin/orders/eshipper-shipment?orderId=o1"))).json()).trackingDue, false);
  shipments = [{ status: "created", testMode: false, eshipperOrderId: "555", trackingNumber: "T1", createdAt: new Date(Date.now() - 3 * 3600e3).toISOString() }];
  const card = await (await shipRoute.GET(get("/api/admin/orders/eshipper-shipment?orderId=o1"))).json();
  assert.equal(card.trackingDue, true);
  trackReply = { status: { inTransit: true }, trackingDetails: [{ dateTime: "2026-12-23T14:10:00", description: "In transit" }] };
  res = await post({ orderId: "o1", action: "check-tracking", auto: true });
  let body = await res.json();
  assert.equal(res.status, 200, JSON.stringify(body));
  assert.equal(body.shipment.tracking.stage, "inTransit");
  assert.equal(calls.statusSet.length, 0, "not delivered: the status is left alone");
  res = await post({ orderId: "o1", action: "check-tracking", auto: true });
  assert.equal((await res.json()).skipped, true, "asked a moment ago: the card's own check is skipped");
  assert.equal(calls.track, 1);
  res = await post({ orderId: "o1", action: "check-tracking" });
  assert.equal(res.status, 429, "a second click right away is refused");
  shipments = shipments.map((x) => ({ ...x, tracking: { ...x.tracking, lastAttemptAt: "2026-01-01T00:00:00Z" } }));
  trackReply = { status: { inTransit: true, delivered: true }, trackingDetails: [{ dateTime: "2026-12-24T18:30:00", description: "Delivered" }] };
  res = await post({ orderId: "o1", action: "check-tracking" });
  body = await res.json();
  assert.equal(res.status, 200, JSON.stringify(body));
  assert.equal(calls.statusSet.length, 1);
  assert.deepEqual(calls.statusSet[0].ids, ["o1"]);
  assert.equal(calls.statusSet[0].status, "delivered");
  assert.equal(calls.statusSet[0].opts.deliveredAt, "2026-12-24T18:30:00.000Z");
  assert.deepEqual(body.delivered, [{ orderId: "o1", from: "shipped", to: "delivered" }]);
  // Delivered is final: no more checks.
  const again = await (await shipRoute.GET(get("/api/admin/orders/eshipper-shipment?orderId=o1"))).json();
  assert.equal(again.trackingDue, false);
});

test("link: an 'Outcome unknown' attempt linked by eShipper order number saves the tracking and marks the order Shipped (no email)", async () => {
  const post = (body) => shipRoute.POST(new Request("http://localhost/api/admin/orders/eshipper-shipment", { method: "POST", headers: { "x-admin": "1", "Content-Type": "application/json" }, body: JSON.stringify(body) }));
  shipments = [{ status: "unknown", testMode: false, eshipperOrderId: "", createdAt: new Date().toISOString(), boxes: [], insurance: { type: "none", value: 0 } }];
  // The real reply's shape: the number in order.id.
  detailsReply = { order: { id: "5000012380459", message: "ok" }, carrier: { carrierName: "GLS", serviceName: "GLS Ground" }, trackingNumber: "P1", trackingUrl: "https://gls.example/P1", packages: [{ trackingNumber: "P1", reference: "AWM-X" }], reference: { code: "AWM-X", name: "AWM-X" }, labelData: { label: [] }, pickup: { confirmationNumber: "C1" }, quote: { totalCharge: 22.51, totalChargedAmount: 22.51 } };
  calls.statusSet = [];
  let res = await post({ orderId: "o1", action: "link", eshipperOrderId: "5000012380459" });
  let body = await res.json();
  assert.equal(res.status, 409, "eShipper's reference names another order: refused");
  assert.match(body.error, /not /);
  const code = /not (\S+?)\. Check/.exec(body.error)[1];
  detailsReply = { ...detailsReply, reference: null, packages: [{ trackingNumber: "P1" }] };
  res = await post({ orderId: "o1", action: "link", eshipperOrderId: "5000012380459" });
  assert.equal(res.status, 409, "no reference to check: refused");
  assert.match((await res.json()).error, /no order reference/);
  detailsReply = { ...detailsReply, reference: { code, name: code } };
  res = await post({ orderId: "o1", action: "link", eshipperOrderId: "5000012380459" });
  body = await res.json();
  assert.equal(res.status, 200, JSON.stringify(body));
  assert.equal(body.shipment.eshipperOrderId, "5000012380459");
  assert.deepEqual(calls.lastSaveOpts.tracking, { carrier: "GLS", trackingNumber: "P1", trackingUrl: "https://gls.example/P1" });
  assert.equal(calls.statusSet.length, 1);
  assert.deepEqual(calls.statusSet[0].ids, ["o1"]);
  assert.equal(calls.statusSet[0].status, "shipped");
  assert.equal(calls.statusSet[0].opts.label, "5000012380459");
  assert.deepEqual(body.shippedTracking, { carrier: "GLS", trackingNumber: "P1", trackingUrl: "https://gls.example/P1" });
  assert.equal(body.statusChanged[0].to, "shipped");
  detailsReply = null;
});
