// node --test tests/shipping-zones.test.mjs   (pure logic: no database, no eShipper)
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_APPAREL_CLASSES, DEFAULT_CUSTOM_PRINT_CLASSES, DEFAULT_LOCAL_CITIES, DEFAULT_SHIPPING_ZONES, activeClasses,
  buildQuoteRequest, cityInList, classShippingRates, cleanShippingZones, isLocalDelivery, nextBusinessDayShipDate, normalizeCity, normalizePhone, packagesFingerprint,
  preTaxCharge, rateFromQuoteToken, ratesFromEshipperQuotes, serviceDisplayName, signQuoteToken,
  verifyQuoteToken, withZoneDefaults,
} from "../lib/shipping-zones.js";
import { CITY_FSAS, fsaOf, isLocalPostalCode, localFsasFor } from "../lib/local-fsa.js";
import {
  apparelPieces, BUSINESS_CARD_UNITS_PER_BOX, isBusinessCardText, MAX_PACKAGES, MIN_PACKAGE_KG, packByWeight, PRINT_BOX_KG, PRINT_UNITS_PER_BOX,
  printBoxes, printJobs, printPackages, printUnitsPerJob,
} from "../lib/shipping-boxes.js";

// ── Cities ───────────────────────────────────────────────────────────────────────────────────
test("normalizeCity forgives case, accents, spaces, punctuation, Saint/St and a trailing province", () => {
  assert.equal(normalizeCity("  TORONTO  "), "toronto");
  assert.equal(normalizeCity("Toronto, ON"), "toronto");
  assert.equal(normalizeCity("Toronto ON"), "toronto");
  assert.equal(normalizeCity("Toronto, Ontario, Canada"), "toronto");
  assert.equal(normalizeCity("Whitchurch Stouffville"), normalizeCity("Whitchurch-Stouffville"));
  assert.equal(normalizeCity("Whitchurch–Stouffville"), normalizeCity("Whitchurch-Stouffville"));
  assert.equal(normalizeCity("St Jacobs"), "st jacobs");
  assert.equal(normalizeCity("Saint Jacobs"), "st jacobs");
  assert.equal(normalizeCity("st. jacobs"), "st jacobs");
  assert.equal(normalizeCity("Montréal"), "montreal");
  assert.equal(normalizeCity("Richmond   Hill"), "richmond hill");
  // City names that end in "on" are not cut short.
  assert.equal(normalizeCity("Bolton"), "bolton");
  assert.equal(normalizeCity("Milton, ON"), "milton");
  assert.equal(normalizeCity(""), "");
  assert.equal(normalizeCity(null), "");
});

test("cityInList: exact match only, no partial names", () => {
  const list = DEFAULT_LOCAL_CITIES;
  for (const c of ["toronto", "MISSISSAUGA", "Whitchurch Stouffville", "Saint Jacobs", "St Jacobs", "King City", "Markham", "Unionville", "Thornhill", "Erin", "Oakville, ON", "North York"]) {
    assert.equal(cityInList(c, list), true, c);
  }
  for (const c of ["Hamilton Township", "Torontoo", "York", "King", "East", "Erin Mills", "Ottawa", "", "  "]) {
    assert.equal(cityInList(c, list), false, c);
  }
  assert.equal(list.length, 50);
});

test("isLocalDelivery needs Canada, Ontario and a postal code in the local cities' area", () => {
  const cities = DEFAULT_LOCAL_CITIES;
  assert.equal(isLocalDelivery({ country: "CA", province: "ON", city: "Brampton", zip: "L6T 4K3" }, cities), true);
  assert.equal(isLocalDelivery({ country: "CA", province: "ON", city: "Toronto", zip: "m5v3l9" }, cities), true);
  assert.equal(isLocalDelivery({ country: "CA", province: "ON", city: "Kitchener", zip: "N2G 1A1" }, cities), true);
  assert.equal(isLocalDelivery({ country: "CA", province: "QC", city: "Brampton", zip: "L6T 4K3" }, cities), false);
  assert.equal(isLocalDelivery({ country: "US", province: "ON", city: "Brampton", zip: "L6T 4K3" }, cities), false);
  assert.equal(isLocalDelivery({ country: "CA", province: "ON", city: "Ottawa", zip: "K1A 0B1" }, cities), false);
  // A local city name with a far-away postal code (Ottawa, Thunder Bay) or none at all.
  assert.equal(isLocalDelivery({ country: "CA", province: "ON", city: "Toronto", zip: "K1A 0B1" }, cities), false);
  assert.equal(isLocalDelivery({ country: "CA", province: "ON", city: "Toronto", zip: "P7B 5E1" }, cities), false);
  assert.equal(isLocalDelivery({ country: "CA", province: "ON", city: "Toronto" }, cities), false);
});

test("isLocalDelivery: decided by the postal code's FSA, not the typed city (postal code wins)", () => {
  const cities = DEFAULT_LOCAL_CITIES;
  const on = (city, zip) => isLocalDelivery({ country: "CA", province: "ON", city, zip }, cities);
  // Windsor typed as "Toronto" (the scan's case), and other L/M/N codes outside the area.
  assert.equal(on("Toronto", "N9A 1A1"), false);
  assert.equal(on("Windsor", "N9A 1A1"), false);
  assert.equal(on("Mississauga", "N6A 1A1"), false); // London
  assert.equal(on("Toronto", "L2E 1A1"), false); // Niagara Falls
  assert.equal(on("Brampton", "N7T 1A1"), false); // Sarnia
  assert.equal(on("Toronto", "L4M 1A1"), false); // Barrie
  // Local postal codes: local whatever city was typed (or a typo / blank city).
  assert.equal(on("Toronto", "M5V 2T6"), true);
  assert.equal(on("Mississauga", "L5B 1A1"), true);
  assert.equal(on("", "L5B1A1"), true);
  assert.equal(on("Torontoo", "l5b 1a1"), true);
  assert.equal(on("Mississauga", "m5v2t6"), true);
  assert.equal(on("Oakville", "L6H 1A1"), true);
  assert.equal(on("Markham", "L3R 1A1"), true);
  assert.equal(on("Richmond Hill", "L4S 1A1"), true);
  assert.equal(on("Milton", "L9T 1A1"), true);
  assert.equal(on("Burlington", "L7L 1A1"), true);
  // Bad or missing postal codes, US addresses.
  assert.equal(on("Toronto", "M5"), false);
  assert.equal(on("Toronto", "5MV 2T6"), false);
  assert.equal(isLocalDelivery({ country: "US", province: "NY", city: "Toronto", zip: "10001" }, cities), false);
  assert.equal(isLocalDelivery({ country: "US", province: "ON", city: "Toronto", zip: "M5V 2T6" }, cities), false);
  // Only the admin's cities count: drop Toronto (keep Scarborough) and downtown is no longer local.
  const noToronto = cities.filter((c) => c !== "Toronto");
  assert.equal(isLocalDelivery({ country: "CA", province: "ON", city: "Toronto", zip: "M5V 2T6" }, noToronto), false);
  assert.equal(isLocalDelivery({ country: "CA", province: "ON", city: "Scarborough", zip: "M1B 1A1" }, noToronto), true);
});

test("isLocalDelivery: rural FSAs also need a local city (or its village) typed", () => {
  const on = (city, zip) => isLocalDelivery({ country: "CA", province: "ON", city, zip }, DEFAULT_LOCAL_CITIES);
  // Listed towns and their own villages.
  assert.equal(on("Ayr", "N0B 1E0"), true);
  assert.equal(on("Erin", "N0B 1T0"), true);
  assert.equal(on("Hillsburgh", "N0B 1Z0"), true);
  assert.equal(on("St. Jacobs", "n0b2n0"), true);
  assert.equal(on("Campbellville", "L0P 1B0"), true);
  assert.equal(on("Mount Albert", "L0G 1M0"), true);
  assert.equal(on("Kleinburg", "L0J 1C0"), true);
  assert.equal(on("Hamilton", "L0R 1W0"), true);
  assert.equal(on("Binbrook", "L0R 1C0"), true);
  assert.equal(on("Mount Hope", "L0R 1W0"), true);
  assert.equal(on("Waterdown", "L0R 2H0"), true);
  assert.equal(on("Palgrave", "L0N 1P0"), true);
  // Other villages in the same rural FSAs are not on the list.
  assert.equal(on("Elora", "N0B 1S0"), false);
  assert.equal(on("Wellesley", "N0B 2T0"), false);
  assert.equal(on("Tottenham", "L0G 1W0"), false);
  assert.equal(on("Moffat", "L0P 1J0"), false);
  assert.equal(on("Beamsville", "L0R 1B0"), false);
  assert.equal(on("", "N0B 1E0"), false);
  // A local city that the rural FSA isn't listed for (Toronto with Hamilton's L0R).
  assert.equal(on("Toronto", "L0R 1W0"), false);
  // City removed from the admin list: its rural FSA stops counting.
  assert.equal(isLocalDelivery({ country: "CA", province: "ON", city: "Hamilton", zip: "L0R 1W0" }, ["Toronto"]), false);
  // Newly listed urban FSA: Bowmanville L1B.
  assert.equal(on("Bowmanville", "L1B 1A1"), true);
});

test("local FSA table: every default local city is mapped; FSAs are well formed", () => {
  const { fsas, unmapped } = localFsasFor(DEFAULT_LOCAL_CITIES);
  assert.deepEqual(unmapped, []);
  for (const f of fsas) assert.match(f, /^(?:[A-Z]|[A-Z]\d[A-Z])$/, f);
  for (const [city, list] of Object.entries(CITY_FSAS)) {
    assert.equal(normalizeCity(city), city, `table key ${city} must be in normalised form`);
    // Southern Ontario only: L, M or N.
    for (const f of list) assert.match(f, /^[LMN]/, `${city} ${f}`);
  }
  assert.deepEqual(localFsasFor(["Toronto", "Atlantis", " "]), { fsas: ["M"], unmapped: ["Atlantis"] });
  assert.equal(fsaOf(" l5b-1a1 "), "L5B");
  assert.equal(fsaOf("10001"), "");
  assert.equal(isLocalPostalCode("L5B 1A1", ["Mississauga"]), true);
  assert.equal(isLocalPostalCode("L5B 1A1", ["Toronto"]), false);
});

// ── Local area: shipping classes ─────────────────────────────────────────────────────────────
const customDoc = { classes: [
  { id: "c-std", name: "Local Print Standard", basePrice: 12, perItemPrice: 1.25, deliveryDays: "2-3", active: true },
  { id: "c-off", name: "Turned off", basePrice: 1, perItemPrice: 0, active: false },
] };
const apparelDoc = { classes: [{ id: "a-std", name: "Local Apparel", basePrice: "8.50", perItemPrice: "1", deliveryDays: "1-2" }] };

test("activeClasses keeps only active classes", () => {
  assert.deepEqual(activeClasses(customDoc).map((c) => c.id), ["c-std"]);
  assert.deepEqual(activeClasses(apparelDoc).map((c) => c.id), ["a-std"]);
  assert.deepEqual(activeClasses(null), []);
  assert.deepEqual(activeClasses({ classes: "nope" }), []);
});

test("classShippingRates: in-house print only uses the custom print classes (base + per additional box × (boxes − 1))", () => {
  const rates = classShippingRates({ customClasses: activeClasses(customDoc), apparelClasses: activeClasses(apparelDoc), hasCustomPrint: true, boxes: 5 });
  assert.deepEqual(rates, [{ serviceName: "Local Print Standard", classId: "c-std", classType: "custom_print", price: 17, deliveryDays: "2-3" }]);
});

test("classShippingRates: apparel only uses the apparel classes", () => {
  const rates = classShippingRates({ customClasses: activeClasses(customDoc), apparelClasses: activeClasses(apparelDoc), hasApparel: true, boxes: 3 });
  assert.deepEqual(rates, [{ serviceName: "Local Apparel", classId: "a-std", classType: "apparel", price: 10.5, deliveryDays: "1-2" }]);
});

test("classShippingRates: a mixed cart uses custom print classes when any is active, else apparel", () => {
  const both = classShippingRates({ customClasses: activeClasses(customDoc), apparelClasses: activeClasses(apparelDoc), hasCustomPrint: true, hasApparel: true, totalQty: 2 });
  assert.equal(both[0].classType, "custom_print");
  assert.equal(both[0].price, 13.25);
  const noCustom = classShippingRates({ customClasses: [], apparelClasses: activeClasses(apparelDoc), hasCustomPrint: true, hasApparel: true, totalQty: 2 });
  assert.equal(noCustom[0].classType, "apparel");
  assert.equal(noCustom[0].classId, "a-std");
  assert.equal(noCustom[0].price, 9.5);
});

test("classShippingRates falls back to the default classes", () => {
  const print = classShippingRates({ hasCustomPrint: true, totalQty: 1 });
  assert.deepEqual(print.map((r) => r.classId), DEFAULT_CUSTOM_PRINT_CLASSES.map((c) => c.id));
  assert.equal(print[0].price, 14.99);
  assert.equal(print[0].classType, "custom_print");
  const apparel = classShippingRates({ hasApparel: true, boxes: 3 });
  assert.deepEqual(apparel.map((r) => r.classId), DEFAULT_APPAREL_CLASSES.map((c) => c.id));
  assert.equal(apparel[0].price, 12.99);
  assert.equal(apparel[1].price, 25.99);
  assert.equal(apparel[0].classType, "apparel");
  // Mixed cart with nothing saved: the custom print defaults, as before.
  const mixed = classShippingRates({ hasCustomPrint: true, hasApparel: true, totalQty: 2 });
  assert.equal(mixed[0].classId, "std-custom-print");
  assert.equal(mixed[0].price, 16.99);
  // Missing name / days and odd quantities.
  const odd = classShippingRates({ apparelClasses: [{ basePrice: 5 }], hasApparel: true, totalQty: "abc" });
  assert.deepEqual(odd, [{ serviceName: "In-House Shipping", classId: null, classType: "apparel", price: 5, deliveryDays: "3-5" }]);
});

// ── Admin settings ─────────────────────────────────────────────────────────────────────────────
test("cleanShippingZones accepts good settings and cleans the city list", () => {
  const r = cleanShippingZones({ localCities: "Toronto\n  toronto \n\nSt. Jacobs\r\nSaint Jacobs\nAjax", boxLimitsKg: { small: "1", medium: 5, large: "12" }, markupPercent: "10" });
  assert.ok(r.settings, r.error);
  assert.deepEqual(r.settings.localCities, ["Toronto", "St. Jacobs", "Ajax"]);
  assert.equal("localPrice" in r.settings, false);
  assert.deepEqual(r.settings.boxLimitsKg, { small: 1, medium: 5, large: 12 });
});

test("cleanShippingZones rejects bad values", () => {
  const ok = { localCities: ["Toronto"], boxLimitsKg: { small: 1, medium: 5, large: 12 }, markupPercent: 10 };
  assert.ok(cleanShippingZones(ok).settings);
  // The old flat local price is no longer a setting: ignored if sent.
  assert.ok(cleanShippingZones({ ...ok, localPrice: -1 }).settings);
  assert.ok(cleanShippingZones({ ...ok, markupPercent: 101 }).error);
  assert.ok(cleanShippingZones({ ...ok, boxLimitsKg: { small: 5, medium: 5, large: 12 } }).error);
  assert.ok(cleanShippingZones({ ...ok, boxLimitsKg: { small: 1, medium: 5 } }).error);
  assert.ok(cleanShippingZones({ ...ok, boxLimitsKg: { small: 0, medium: 5, large: 12 } }).error);
  assert.ok(cleanShippingZones({ ...ok, localCities: [42] }).error);
  assert.ok(cleanShippingZones({ ...ok, localCities: ["<script>"] }).error);
  assert.ok(cleanShippingZones({ ...ok, localCities: ["x".repeat(61)] }).error);
  assert.ok(cleanShippingZones({ ...ok, localCities: null }).error);
});

test("withZoneDefaults fills in missing or broken settings", () => {
  assert.deepEqual(withZoneDefaults(null), DEFAULT_SHIPPING_ZONES);
  // Settings saved with the old flat local price still load (the price is dropped).
  assert.equal(withZoneDefaults({ localPrice: 9 }).localPrice, undefined);
  assert.equal(withZoneDefaults({ localPrice: 9 }).localCities.length, 50);
  assert.equal(withZoneDefaults({ markupPercent: "lots" }).markupPercent, 10);
});

// ── Boxes ──────────────────────────────────────────────────────────────────────────────────────
test("packByWeight picks the smallest box that fits", () => {
  const one = (kg) => packByWeight(kg).packages;
  assert.equal(one(0)[0].box, "small");
  assert.equal(one(0)[0].weightKg, MIN_PACKAGE_KG);
  assert.equal(one(0.04)[0].weightKg, MIN_PACKAGE_KG);
  assert.equal(one(1)[0].box, "small");
  assert.equal(one(1.001)[0].box, "medium");
  assert.equal(one(5)[0].box, "medium");
  assert.equal(one(12)[0].box, "large");
  assert.deepEqual(one(0.6)[0], { box: "small", lengthCm: 30.5, widthCm: 22.9, heightCm: 7.6, weightKg: 0.6 });
  assert.deepEqual(one(12)[0], { box: "large", lengthCm: 30.5, widthCm: 45.7, heightCm: 22.9, weightKg: 12 });
});

test("packByWeight splits heavy carts over several large boxes", () => {
  const p = packByWeight(30).packages;
  assert.equal(p.length, 3);
  assert.ok(p.every((x) => x.box === "large" && x.weightKg === 10));
  const q = packByWeight(24).packages; // exactly two large boxes
  assert.equal(q.length, 2);
  const r = packByWeight(25).packages; // rounded up to the gram, never lighter
  assert.equal(r.length, 3);
  assert.ok(r.every((x) => x.weightKg === 8.334));
  assert.equal(packByWeight(12 * MAX_PACKAGES).packages.length, MAX_PACKAGES);
  assert.equal(packByWeight(12 * MAX_PACKAGES + 0.1).error, "too_many_packages");
});

test("packByWeight uses the admin's limits", () => {
  assert.equal(packByWeight(2, { small: 2, medium: 6, large: 20 }).packages[0].box, "small");
  assert.equal(packByWeight(15, { small: 2, medium: 6, large: 20 }).packages.length, 1);
});

test("apparelPieces and printJobs count from the cart line", () => {
  assert.equal(apparelPieces({ sizeBreakdown: { S: 4, M: "6", L: 0 }, quantity: 99 }), 10);
  assert.equal(apparelPieces({ selectedSizes: { XL: 3 } }), 3);
  assert.equal(apparelPieces({ quantity: 12 }), 12);
  assert.equal(apparelPieces({}), 1);
  assert.equal(printJobs({ quantity: "3" }), 3);
  assert.equal(printJobs({ quantity: 0 }), 1);
});

// ── Shipping by boxes ──────────────────────────────────────────────────────────────────────────
// The owner's real Std Apparel class ($9.99 base, $1.50 per additional box) and a print class.
const stdApparel = [{ id: "std-apparel", name: "Standard Apparel Shipping", basePrice: 9.99, perItemPrice: 1.5, deliveryDays: "5-7 days" }];
const stdPrint = [{ id: "std-custom-print", name: "Standard In-House Print Shipping", basePrice: 14.99, perItemPrice: 2, deliveryDays: "4-6 days" }];
const apparelBoxCount = (kg) => packByWeight(kg).packages.length;

test("local classes charge per additional box, not per item: 20 hats is one box, base rate only", () => {
  // 20 beanies (0.1 kg each, the garment estimate) or 20 caps (0.15 kg): one medium box.
  assert.equal(apparelBoxCount(20 * 0.1), 1);
  assert.equal(apparelBoxCount(20 * 0.15), 1);
  assert.equal(classShippingRates({ apparelClasses: stdApparel, hasApparel: true, boxes: apparelBoxCount(20 * 0.15) })[0].price, 9.99);
  // 12 hoodies (0.6 kg each = 7.2 kg): one large box. 50 hoodies (30 kg): three large boxes.
  assert.equal(apparelBoxCount(12 * 0.6), 1);
  assert.equal(apparelBoxCount(50 * 0.6), 3);
  assert.equal(classShippingRates({ apparelClasses: stdApparel, hasApparel: true, boxes: 3 })[0].price, 12.99); // 9.99 + 2 × 1.50
});

test("printUnitsPerJob reads the Quantity choice the same way the price does", () => {
  const choices = [{ id: "500", value: 500 }, { id: "5000", value: 5000 }, { id: "big", value: 12000 }];
  assert.equal(printUnitsPerJob(choices, { Quantity: "5000" }), 5000);
  assert.equal(printUnitsPerJob(choices, { Quantity: "big" }), 12000);
  assert.equal(printUnitsPerJob([], { Quantity: "2500" }), 2500); // not in the list: the number in the id
  assert.equal(printUnitsPerJob(choices, {}), 500); // nothing picked: 500, as the price
  assert.equal(printUnitsPerJob(null, null), 500);
});

test("isBusinessCardText recognises business card products", () => {
  assert.equal(isBusinessCardText("3-Hour Business Cards"), true);
  assert.equal(isBusinessCardText("business-cards"), true);
  assert.equal(isBusinessCardText("3-Hour 16pt Postcards"), false);
});

test("printBoxes: one 10 lb box per 1,000 printed pieces, per 5,000 business cards", () => {
  assert.equal(PRINT_UNITS_PER_BOX, 1000);
  assert.equal(BUSINESS_CARD_UNITS_PER_BOX, 5000);
  assert.equal(printBoxes([]), 0);
  assert.equal(printBoxes([{ units: 50, jobs: 1 }]), 1); // one small job: still one box (10 lb minimum)
  assert.equal(printBoxes([{ units: 5000, jobs: 1 }]), 5); // 5,000 postcards
  assert.equal(printBoxes([{ units: 1000, jobs: 1 }]), 1);
  assert.equal(printBoxes([{ units: 1001, jobs: 1 }]), 2);
  assert.equal(printBoxes([{ units: 2500, jobs: 2 }]), 5); // jobs multiply the pieces
  assert.equal(printBoxes([{ units: 5000, jobs: 1, businessCards: true }]), 1);
  assert.equal(printBoxes([{ units: 12000, jobs: 1, businessCards: true }]), 3);
  assert.equal(printBoxes([{ units: 5000, jobs: 2, businessCards: true }]), 2);
  // Pooled per kind: 500 postcards + 500 flyers share a box; business cards go in their own.
  assert.equal(printBoxes([{ units: 500, jobs: 1 }, { units: 500, jobs: 1 }]), 1);
  // Business cards and other print share boxes: the space each takes is added before rounding up.
  assert.equal(printBoxes([{ units: 500, jobs: 1 }, { units: 250, jobs: 1, businessCards: true }]), 1);
  assert.equal(printBoxes([{ units: 100, jobs: 1 }, { units: 100, jobs: 1, businessCards: true }]), 1);
  assert.equal(printBoxes([{ units: 1000, jobs: 1 }, { units: 5000, jobs: 1, businessCards: true }]), 2);
  assert.equal(printBoxes([{ units: 1000, jobs: 1 }, { units: 5001, jobs: 1, businessCards: true }]), 3);
});

test("printPackages: 12 x 9 x 9 in boxes at 10 lb", () => {
  const five = printPackages(5);
  assert.equal(five.length, 5);
  for (const p of five) assert.deepEqual(p, { box: "medium", lengthCm: 30.5, widthCm: 22.9, heightCm: 22.9, weightKg: PRINT_BOX_KG });
  assert.equal(PRINT_BOX_KG, 4.536);
  assert.deepEqual(printPackages(0), []);
});

test("local in-house print and mixed carts: base + per additional box", () => {
  // 5,000 postcards: 5 boxes → 14.99 + 4 × 2.00.
  assert.equal(classShippingRates({ customClasses: stdPrint, hasCustomPrint: true, boxes: printBoxes([{ units: 5000, jobs: 1 }]) })[0].price, 22.99);
  // 5,000 business cards: 1 box → base only.
  assert.equal(classShippingRates({ customClasses: stdPrint, hasCustomPrint: true, boxes: printBoxes([{ units: 5000, jobs: 1, businessCards: true }]) })[0].price, 14.99);
  // Mixed: 20 hats (1 box) + 5,000 postcards (5 boxes) = 6 boxes, on the custom print classes.
  const mixed = classShippingRates({ customClasses: stdPrint, apparelClasses: stdApparel, hasCustomPrint: true, hasApparel: true, boxes: apparelBoxCount(3) + printBoxes([{ units: 5000, jobs: 1 }]) });
  assert.equal(mixed[0].classType, "custom_print");
  assert.equal(mixed[0].price, 24.99); // 14.99 + 5 × 2.00
});

// ── eShipper request ───────────────────────────────────────────────────────────────────────────
test("normalizePhone gives eShipper's +1 format", () => {
  assert.equal(normalizePhone("(416) 555-0852"), "+14165550852");
  assert.equal(normalizePhone("1-416-555-0852"), "+14165550852");
  assert.equal(normalizePhone("+44 20 7946 0958"), "+442079460958");
  assert.equal(normalizePhone("555"), "");
});

test("nextBusinessDayShipDate skips weekends, in Toronto time", () => {
  assert.equal(nextBusinessDayShipDate(new Date("2026-12-16T15:00:00Z")), "2026-12-17 10:00"); // Wed → Thu
  assert.equal(nextBusinessDayShipDate(new Date("2026-12-18T15:00:00Z")), "2026-12-21 10:00"); // Fri → Mon
  assert.equal(nextBusinessDayShipDate(new Date("2026-12-19T15:00:00Z")), "2026-12-21 10:00"); // Sat → Mon
  // 02:00 UTC Saturday is still Friday evening in Toronto → Monday.
  assert.equal(nextBusinessDayShipDate(new Date("2026-12-19T02:00:00Z")), "2026-12-21 10:00");
});

test("buildQuoteRequest fills eShipper's required fields", () => {
  const from = { name: "Apex Workwear", address1: "1515 Britannia Rd E", address2: "Unit 15", city: "Mississauga", province: "ON", country: "CA", postalCode: "L4W 4K1", phone: "+16475701249", email: "store@example.com" };
  const body = buildQuoteRequest({
    from,
    to: { name: "Al", company: "", address1: "1 Main St", city: "Ottawa", province: "ON", country: "CA", zip: "K1A 0B1", phone: "", email: "a@b.co" },
    packages: packByWeight(3).packages,
    shipDate: "2026-12-17 10:00",
  });
  assert.equal(body.packagingUnit, "Metric");
  assert.equal(body.from.province, "CA-ON");
  assert.equal(body.to.province, "CA-ON");
  assert.equal(body.to.attention, "Customer"); // "Al" is under 3 characters
  assert.equal(body.to.company, "Customer");
  assert.equal(body.to.phone, "+16475701249"); // no customer phone: the store's
  assert.equal(body.from.address2, "Unit 15");
  assert.deepEqual(body.packages, { type: "PACKAGE", packages: [{ length: 30.5, width: 22.9, height: 22.9, weight: 3, description: "Box 1" }] });
});

// ── eShipper answer → rates ────────────────────────────────────────────────────────────────────
const QUOTES = [
  // totalCharge includes tax (= parts + taxes)
  { carrierName: "Canpar", serviceId: 11, serviceName: "Ground", transitDays: "4", baseCharge: 17, fuelSurcharge: 2, surcharges: [{ name: "Residential", amount: 1 }], totalCharge: 22.6, taxes: [{ name: "HST", amount: 2.6 }], currency: "CAD" },
  // no breakdown; totalChargedAmount = totalCharge, so totalCharge includes tax
  { carrierName: "Purolator", serviceId: 22, serviceName: "Purolator Express", transitDays: "1", totalCharge: "45.20", totalChargedAmount: "45.20", taxes: [{ name: "HST", amount: "5.20" }] },
  { carrierName: "UPS", serviceId: 33, serviceName: "Express Saver", transitDays: "1", totalCharge: 50, taxes: [] },
  { carrierName: "Broken", serviceId: 44, serviceName: "No price", transitDays: "2", totalCharge: null },
];

test("preTaxCharge: totalCharge that includes the tax", () => {
  assert.equal(preTaxCharge(QUOTES[0]), 20); // parts 20 + tax 2.60 = 22.60
  assert.equal(preTaxCharge(QUOTES[1]), 40); // totalChargedAmount equals totalCharge
  assert.equal(preTaxCharge(QUOTES[2]), 50);
  assert.equal(preTaxCharge({ totalCharge: 10 }), 10);
  assert.ok(Number.isNaN(preTaxCharge({})));
});

test("preTaxCharge: totalCharge that is before tax is not reduced by the tax", () => {
  // Breakdown adds up to totalCharge: it's the pre-tax amount.
  assert.equal(preTaxCharge({ baseCharge: 17, fuelSurcharge: 2, surcharges: [{ amount: 1 }], totalCharge: 20, taxes: [{ amount: 2.6 }], totalChargedAmount: 22.6 }), 20);
  // No breakdown; totalChargedAmount = totalCharge + taxes.
  assert.equal(preTaxCharge({ totalCharge: "20.00", taxes: [{ amount: "2.60" }], totalChargedAmount: "22.60" }), 20);
});

test("preTaxCharge: amounts that don't add up, or tax with nothing to check against, are unusable", () => {
  assert.ok(Number.isNaN(preTaxCharge({ baseCharge: 10, fuelSurcharge: 1, totalCharge: 20, taxes: [{ amount: 2.6 }] })));
  assert.ok(Number.isNaN(preTaxCharge({ totalCharge: 20, taxes: [{ amount: 2.6 }], totalChargedAmount: 30 })));
  assert.ok(Number.isNaN(preTaxCharge({ totalCharge: 22.6, taxes: [{ amount: 2.6 }] })));
});

test("ratesFromEshipperQuotes leaves out non-CAD and unclear quotes, and says why", () => {
  const skipped = [];
  const rates = ratesFromEshipperQuotes([
    { carrierName: "UPS", serviceId: 1, serviceName: "Ground", transitDays: "3", totalCharge: 15, currency: "USD" },
    { carrierName: "FedEx", serviceId: 2, serviceName: "Ground", transitDays: "3", totalCharge: 22.6, taxes: [{ amount: 2.6 }] },
    { carrierName: "Canpar", serviceId: 3, serviceName: "Ground", transitDays: "4", totalCharge: 18, currency: "cad" },
  ], 0, (reason) => skipped.push(reason));
  assert.deepEqual(rates.map((r) => r.classId), ["eshipper-3"]);
  assert.equal(skipped.length, 2);
  assert.match(skipped[0], /USD/);
});

test("serviceDisplayName doesn't repeat the carrier", () => {
  assert.equal(serviceDisplayName("Purolator", "Purolator Express"), "Purolator Express");
  assert.equal(serviceDisplayName("Canpar", "Ground"), "Canpar Ground");
  assert.equal(serviceDisplayName("", "Ground"), "Ground");
});

test("ratesFromEshipperQuotes: cheapest + fastest (tie → cheaper), with the markup", () => {
  const rates = ratesFromEshipperQuotes(QUOTES, 10);
  assert.deepEqual(rates, [
    { serviceName: "Canpar Ground", classId: "eshipper-11", classType: "eshipper", price: 22, deliveryDays: "4 business days" },
    { serviceName: "Purolator Express", classId: "eshipper-22", classType: "eshipper", price: 44, deliveryDays: "1 business day" },
  ]);
  // Only one when the cheapest is also the fastest.
  const one = ratesFromEshipperQuotes([QUOTES[1], QUOTES[2]], 0);
  assert.equal(one.length, 1);
  assert.equal(one[0].price, 40);
  // Rounded to cents.
  assert.equal(ratesFromEshipperQuotes([{ carrierName: "X", serviceId: 1, serviceName: "Y", transitDays: "2", totalCharge: 10.01 }], 10)[0].price, 11.01);
  assert.deepEqual(ratesFromEshipperQuotes([], 10), []);
  assert.deepEqual(ratesFromEshipperQuotes(null, 10), []);
  assert.deepEqual(ratesFromEshipperQuotes([QUOTES[3]], 10), []);
});

// ── Quote tokens ───────────────────────────────────────────────────────────────────────────────
const SECRET = "test-secret";
const PACKS = packByWeight(3).packages;
const WHERE = { zip: "K1A 0B1", country: "CA", province: "ON", fp: packagesFingerprint(PACKS) };
const RATE = { serviceName: "Canpar Ground", classId: "eshipper-11", classType: "eshipper", price: 22, deliveryDays: "4 business days" };
const tokenFor = (rate = RATE, where = WHERE, now = Date.now()) => signQuoteToken({ ...rate, ...where }, SECRET, now);

test("quote token: signed, verified, and matched to the rate, address and parcels", () => {
  const quoteToken = tokenFor();
  assert.ok(verifyQuoteToken(quoteToken, SECRET));
  const back = rateFromQuoteToken({ ...RATE, quoteToken }, { ...WHERE, zip: "k1a0b1" }, SECRET);
  assert.deepEqual(back, RATE);
});

test("quote token: tampering, another secret, expiry and changes are refused", () => {
  const quoteToken = tokenFor();
  const [body, sig] = quoteToken.split(".");
  const forged = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(body, "base64url").toString()), price: 1 })).toString("base64url");
  assert.equal(verifyQuoteToken(`${forged}.${sig}`, SECRET), null);
  const mid = Math.floor(sig.length / 2);
  assert.equal(verifyQuoteToken(`${body}.${sig.slice(0, mid)}${sig[mid] === "A" ? "B" : "A"}${sig.slice(mid + 1)}`, SECRET), null);
  assert.equal(verifyQuoteToken(`${body}.${sig}.x`, SECRET), null);
  assert.equal(verifyQuoteToken(quoteToken, "other-secret"), null);
  assert.equal(verifyQuoteToken(quoteToken, ""), null);
  assert.equal(verifyQuoteToken("garbage", SECRET), null);
  assert.equal(verifyQuoteToken(null, SECRET), null);
  // Expired after an hour.
  const old = tokenFor(RATE, WHERE, Date.now() - 61 * 60 * 1000);
  assert.equal(verifyQuoteToken(old, SECRET), null);
  // A different price, rate, address or parcels.
  assert.equal(rateFromQuoteToken({ ...RATE, price: 21, quoteToken }, WHERE, SECRET), null);
  assert.equal(rateFromQuoteToken({ ...RATE, classId: "eshipper-22", quoteToken }, WHERE, SECRET), null);
  assert.equal(rateFromQuoteToken({ ...RATE, serviceName: "Other", quoteToken }, WHERE, SECRET), null);
  assert.equal(rateFromQuoteToken({ ...RATE, quoteToken }, { ...WHERE, zip: "M5V 1A1" }, SECRET), null);
  assert.equal(rateFromQuoteToken({ ...RATE, quoteToken }, { ...WHERE, province: "QC" }, SECRET), null);
  assert.equal(rateFromQuoteToken({ ...RATE, quoteToken }, { ...WHERE, fp: packagesFingerprint(packByWeight(6).packages) }, SECRET), null);
  // No secret: no token at all.
  assert.equal(signQuoteToken({ ...RATE, ...WHERE }, ""), null);
});

test("packagesFingerprint changes with the parcels", () => {
  assert.equal(packagesFingerprint(PACKS), packagesFingerprint(packByWeight(3).packages));
  assert.notEqual(packagesFingerprint(PACKS), packagesFingerprint(packByWeight(3.5).packages));
});
