// node --test tests/   (pure logic, no database)
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  decorationCharges, methodsFor, embroideryCostPerPiece, screenCostPerPiece, cleanEmbroidery, cleanScreenPrint, cleanMethods,
} from "../lib/decoration-pricing.js";

const cfg = { screen: undefined, embroidery: undefined }; // defaults

test("screen print: table cost × 2 per location, $40 per screen", () => {
  const c = decorationCharges("screen", [{ side: "front", widthIn: 10, heightIn: 10, colors: 2 }, { side: "back", widthIn: 4, heightIn: 4, colors: 1 }], 30, cfg);
  // 25-50: 2 colours 2.25, 1 colour 1.75 → (2.25 + 1.75) × 2
  assert.equal(c.perPiece, 8);
  assert.equal(c.setup, 120); // 3 screens
  assert.equal(c.minQty, 25);
});

test("screen print tiers follow the table (5000+ row from 5001)", () => {
  const s = cleanScreenPrint();
  assert.equal(screenCostPerPiece(s, 25, 1), 1.75);
  assert.equal(screenCostPerPiece(s, 99, 4), 2.5);
  assert.equal(screenCostPerPiece(s, 5000, 1), 0.85);
  assert.equal(screenCostPerPiece(s, 5001, 1), 0.8);
  assert.equal(screenCostPerPiece(s, 24, 1), null);
});

test("embroidery: stitches from logo area, table cost × 2, extra above 14k", () => {
  const e = cleanEmbroidery();
  assert.equal(embroideryCostPerPiece(e, 10, 3000), 5.3);
  assert.equal(embroideryCostPerPiece(e, 11, 3001), 3.55);
  assert.equal(embroideryCostPerPiece(e, 300, 14000), 4.5);
  assert.equal(embroideryCostPerPiece(e, 300, 15500), 5.1); // 4.50 + 2 × 0.30
  assert.equal(embroideryCostPerPiece(e, 500, 3000), null); // contact us
  // 3.5 × 2 in = 7 sq in × 1,200 = 8,400 stitches → 7001-9000 row; 20 pcs → 11-50 column 4.05
  const c = decorationCharges("embroidery", [{ side: "front", widthIn: 3.5, heightIn: 2 }], 20, cfg);
  assert.equal(c.locations[0].stitches, 8400);
  assert.equal(c.perPiece, 8.1);
  assert.equal(c.setup, 50);
  assert.equal(c.minQty, 10);
});

test("methods: product ticks, then category (most specific), hats embroidery only", () => {
  assert.deepEqual(methodsFor({}, [{ top: "tops", sub: "t-shirts" }], {}).methods, { dtf: true, screen: true, embroidery: true });
  assert.deepEqual(methodsFor({}, [{ top: "headwear", sub: "beanies" }], {}).methods, { dtf: false, screen: false, embroidery: true });
  const cat = { "tops/polos-knits": { dtf: false, screen: false, embroidery: true } };
  assert.equal(methodsFor({}, [{ top: "tops", sub: "polos-knits", leaf: "polos" }], cat).methods.dtf, false);
  const own = { decorationMethods: { dtf: true, screen: false, embroidery: false } };
  assert.deepEqual(methodsFor(own, [{ top: "headwear" }], {}).methods, { dtf: true, screen: false, embroidery: false });
  assert.equal(cleanMethods({ dtf: false, screen: false, embroidery: false }), null);
});
