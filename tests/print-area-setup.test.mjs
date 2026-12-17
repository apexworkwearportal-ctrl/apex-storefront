// node --test tests/   (pure logic, no database)
// DTF oversize on the combined area of the logos on a side, and setup fees per location.
import { test } from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

// lib/ss-catalog.js imports with the app's "@/..." alias: point it at the project folder.
const root = new URL("../", import.meta.url);
registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith("@/")) {
      const path = specifier.slice(2);
      return next(new URL(/\.[cm]?js$/.test(path) ? path : `${path}.js`, root).href, context);
    }
    return next(specifier, context);
  },
});
const { sidePrintArea, ssPrintCharges, cleanPrintPricing, quoteSsItem } = await import("../lib/ss-catalog.js");
const { apparelSetup, apparelSetupLocations } = await import("../lib/apparel-pricing.js");

const pp = cleanPrintPricing(); // defaults: 100 sq in included, $0.04 per extra sq in
const at = (side, w, h, x, y, rotationDeg = 0) => ({ side, widthIn: w, heightIn: h, rotationDeg, placement: { offsetXIn: x, offsetYIn: y } });

// Order AWM-WeadQYE (ss-3174 toddler tee): six logos on the front, as stored in its artworkFiles.
const WEADQYE = [
  at("front", 3.5, 3.7, 0.05, 13.93, 0),
  at("front", 3, 3.81, -2.95, 13.08, 340),
  at("front", 3, 2.1, -0.52, 9.35, 35),
  at("front", 2, 2.47, -1.05, 11.68, 15),
  at("front", 3, 2.73, -3.26, 9.66, 0),
  at("front", 6, 5.8, -1.78, 5.94, 0),
];

test("AWM-WeadQYE: six logos measure 86.8 sq in together (sum 78.6), still within 100", () => {
  const sum = WEADQYE.reduce((n, l) => n + l.widthIn * l.heightIn, 0);
  assert.equal(Math.round(sum * 10) / 10, 78.6);
  assert.equal(Math.round(sidePrintArea(WEADQYE) * 10) / 10, 86.8);
  assert.deepEqual(ssPrintCharges(WEADQYE, pp, false).oversize, []);
});

test("a pair that adds up to under 100 sq in but spreads over 12\" × 9\" is charged", () => {
  const pair = [at("front", 6, 4, -3, 0), at("front", 6, 4, 3, 5)]; // 48 sq in of logos
  assert.equal(sidePrintArea(pair), 108);
  const c = ssPrintCharges(pair, pp, false);
  assert.deepEqual(c.oversize, [{ side: "front", areaSqIn: 108, extraSqIn: 8, amount: 0.32 }]);
  assert.equal(c.surcharge, 0.32);
});

test("one logo is charged exactly as before (width × height, even turned)", () => {
  assert.equal(sidePrintArea([at("front", 12, 11, 0, 8)]), 132);
  assert.equal(sidePrintArea([at("front", 12, 11, 0, 8, 45)]), 132);
  assert.equal(sidePrintArea([{ side: "front", widthIn: 12, heightIn: 11 }]), 132);
  const c = ssPrintCharges([at("front", 12, 11, 0, 8, 30)], pp, false);
  assert.deepEqual(c.oversize, [{ side: "front", areaSqIn: 132, extraSqIn: 32, amount: 1.28 }]);
});

test("rotation: a turned logo's outline is measured", () => {
  // 2" × 10" turned 90° lies 10" wide × 2" tall; with a 2" square 6" lower the pair spans 10" × 8".
  assert.equal(Math.round(sidePrintArea([at("front", 2, 10, 0, 0, 90), at("front", 2, 2, 0, 6)]) * 100) / 100, 80);
  // Upright, the same pair is 2" × 12": 24 sq in, the same as the logos' own areas.
  assert.equal(sidePrintArea([at("front", 2, 10, 0, 0), at("front", 2, 2, 0, 6)]), 24);
});

test("overlapping logos never cost less than their own areas added up", () => {
  assert.equal(sidePrintArea([at("front", 8, 8, 0, 0), at("front", 8, 8, 0, 0)]), 128);
});

test("logos without a placement fall back to their added-up area", () => {
  const unplaced = [
    { side: "front", widthIn: 6, heightIn: 4, placement: { offsetXIn: null, offsetYIn: null } },
    { side: "front", widthIn: 6, heightIn: 4 },
  ];
  assert.equal(sidePrintArea(unplaced), 48);
  // Mixed: the placed pair's 108 sq in + the unplaced logo's 9.
  const mixed = [at("front", 6, 4, -3, 0), at("front", 6, 4, 3, 5), { side: "front", widthIn: 3, heightIn: 3 }];
  assert.equal(sidePrintArea(mixed), 117);
});

test("offsets from the browser are kept within ±30 in", () => {
  // Two 1" logos 2000" apart would be huge; clamped they're 60" apart at most.
  assert.equal(sidePrintArea([at("front", 1, 1, -1000, 0), at("front", 1, 1, 1000, 0)]), 61);
});

test("sides are measured separately", () => {
  const c = ssPrintCharges([at("front", 6, 4, -3, 0), at("back", 6, 4, 3, 5)], pp, false);
  assert.deepEqual(c.oversize, []);
});

// ── Through quoteSsItem (the quote API and checkout both price with it) ──────────────────────
const product = {
  id: "ss-1",
  source: "ss",
  colors: [{ name: "Black", sizes: { M: { cost: 5 }, L: { cost: 5 } } }],
  decorationMethods: { dtf: true, screen: true, embroidery: true },
};

test("quote: the oversize charge comes from the logos' placements (cart artworkFiles shape)", () => {
  const logos = [at("front", 6, 4, -3, 0), at("front", 6, 4, 3, 5)].map((l) => ({ ...l, url: "x", name: "Logo" }));
  const q = quoteSsItem(product, { colorName: "Black", sizeQuantities: { M: 1 }, logos, method: "dtf" }, null);
  assert.equal(q.surchargePerGarment, 0.32);
  assert.equal(q.oversize[0].areaSqIn, 108);
  const loose = quoteSsItem(product, { colorName: "Black", sizeQuantities: { M: 1 }, logos: logos.map(({ placement, ...l }) => l), method: "dtf" }, null);
  assert.equal(loose.surchargePerGarment, 0); // no placement: the old 48 sq in sum
});

test("embroidery setup: $50 per location (beanie front + back = $100)", () => {
  const base = { colorName: "Black", sizeQuantities: { M: 12 }, method: "embroidery" };
  const one = quoteSsItem(product, { ...base, logos: [at("front", 3, 2, 0, 8)] }, null);
  assert.equal(one.setupFee, 50);
  assert.equal(one.setupLabel, "1 location × $50.00");
  const two = quoteSsItem(product, { ...base, logos: [at("front", 3, 2, 0, 8), at("back", 3, 2, 0, 4)] }, null);
  assert.equal(two.setupFee, 100);
  assert.equal(two.setupLabel, "2 locations × $50.00");
  assert.equal(two.grandTotal, Math.round((two.garmentsSubtotal + 100) * 100) / 100);
  // Two logos on the same side are one location.
  assert.equal(quoteSsItem(product, { ...base, logos: [at("front", 3, 2, -2, 8), at("front", 2, 2, 2, 8)] }, null).setupFee, 50);
  // No logos sent still pays one setup.
  assert.equal(quoteSsItem(product, { ...base, logos: [] }, null).setupFee, 50);
  // The product's own fee wins, still per location.
  const own = quoteSsItem({ ...product, embroiderySetupFee: 60 }, { ...base, logos: [at("front", 3, 2, 0, 8), at("back", 3, 2, 0, 4)] }, null);
  assert.equal(own.setupFee, 120);
  assert.equal(own.setupLabel, "2 locations × $60.00");
});

test("screen print setup: 2 locations × 3 colours = 6 screens", () => {
  const base = { colorName: "Black", sizeQuantities: { M: 30 }, method: "screen", inkColors: 3 };
  // Logos with no colours field (or the wrong one) use the order's ink colour choice.
  const q = quoteSsItem(product, { ...base, logos: [at("front", 4, 4, 0, 8), { ...at("back", 10, 10, 0, 8), colors: 1 }] }, null);
  assert.equal(q.setupFee, 240);
  assert.equal(q.setupLabel, "2 locations, 6 screens × $40.00");
  assert.deepEqual(q.decoration.map((d) => d.screens), [3, 3]);
  // One location, 3 colours.
  assert.equal(quoteSsItem(product, { ...base, logos: [at("front", 4, 4, 0, 8)] }, null).setupFee, 120);
  // No logos sent: the standard front logo at the chosen colours.
  assert.equal(quoteSsItem(product, { ...base, logos: [] }, null).setupFee, 120);
});

// ── In-house apparel (apparel_products with an embroidery setup fee) ─────────────────────────
test("in-house apparel embroidery: setup × locations", () => {
  const beanie = { embroiderySetupFee: 50 };
  const both = apparelSetup(beanie, { artworkFiles: [{ side: "front" }, { side: "back" }], printLocation: { id: "front_back" } });
  assert.deepEqual(both, { fee: 100, locations: 2, perLocation: 50, label: "2 locations × $50.00" });
  assert.equal(apparelSetup(beanie, { artworkFiles: [{ side: "front" }, { side: "front" }], printLocation: { id: "front" } }).fee, 50);
  // No artwork sent: the chosen location decides, never fewer than 1.
  assert.equal(apparelSetupLocations({ artworkFiles: [], printLocation: { id: "front_back" } }), 2);
  assert.equal(apparelSetupLocations({}), 1);
  assert.equal(apparelSetup({ embroiderySetupFee: 0 }, { artworkFiles: [{ side: "front" }] }).fee, 0);
});

// ── Review follow-ups ─────────────────────────────────────────────────────────────────────────
test("several logos with a placement missing: never less than the logos set side by side", () => {
  // An 8×2 and a 2×8 logo with no placement: 10" wide × 8" tall in a row = 80 sq in (not their 32).
  assert.equal(sidePrintArea([{ side: "front", widthIn: 8, heightIn: 2 }, { side: "front", widthIn: 2, heightIn: 8 }]), 80);
  // One placed logo and one without: still the row.
  assert.equal(sidePrintArea([at("front", 8, 2, 0, 0), { side: "front", widthIn: 2, heightIn: 8 }]), 80);
  // A single logo is unchanged.
  assert.equal(sidePrintArea([{ side: "front", widthIn: 8, heightIn: 2 }]), 16);
});

test("quote: more than 12 logos is refused, not cut short", () => {
  const logos = Array.from({ length: 13 }, (_, i) => at("front", 1, 1, i - 6, 8));
  assert.throws(() => quoteSsItem(product, { colorName: "Black", sizeQuantities: { M: 1 }, logos, method: "dtf" }, null), (e) => e.status === 400);
  assert.ok(quoteSsItem(product, { colorName: "Black", sizeQuantities: { M: 1 }, logos: logos.slice(0, 12), method: "dtf" }, null).grandTotal > 0);
});

test("product page: the embroidery setup per location shown is the product's own fee when it has one", async () => {
  const { toPublicSsProduct } = await import("../lib/ss-catalog.js");
  assert.equal(toPublicSsProduct({ ...product, embroiderySetupFee: 60 }, null).decorationRules.embroidery.setupPerDesign, 60);
  assert.equal(toPublicSsProduct(product, null).decorationRules.embroidery.setupPerDesign, 50);
});
