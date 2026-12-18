// node --test tests/cart-editing.test.mjs   (pure logic: cart pictures, re-pricing edited apparel lines)
import { test } from "node:test";
import assert from "node:assert/strict";
import { quoteInHouseApparel, ssQuoteRequest, apparelSizeTotals } from "../lib/apparel-pricing.js";
import { cartItemImage } from "../lib/cart-image.js";

const product = {
  basePrice: 20,
  minimumOrderQuantity: 12,
  embroiderySetupFee: 25,
  sizes: [{ name: "S", priceUpcharge: 0 }, { name: "M", priceUpcharge: 0 }, { name: "2XL", priceUpcharge: 4 }],
  tieredPricing: [{ minQty: 12, maxQty: 23, discountPercent: 0 }, { minQty: 24, discountPercent: 10 }],
  printLocations: [{ id: "front", priceUpcharge: 0 }, { id: "back", priceUpcharge: 1 }, { id: "front_back", priceUpcharge: 6 }],
};

test("in-house apparel: below the minimum can't be ordered", () => {
  const r = quoteInHouseApparel(product, { sizeBreakdown: { S: 5, M: 0 } });
  assert.match(r.error, /minimum order is 12/);
  assert.equal(r.minimum, 12);
});

test("in-house apparel: size upcharges, volume tier (printed products only)", () => {
  const printed = { ...product, embroiderySetupFee: 0 };
  const r = quoteInHouseApparel(printed, { sizeBreakdown: { S: 10, M: "10", "2XL": 4 }, printLocation: { id: "front_back" } });
  // 24 pieces: base 20 + front/back 6 + 16/24 upcharge, less 10%; no setup.
  const unit = Math.round((20 + 6 + 16 / 24) * 0.9 * 100) / 100;
  assert.equal(r.discountPercent, 10);
  assert.equal(r.unitPrice, unit);
  assert.equal(r.setupFee, 0);
});

test("in-house embroidered apparel: no volume tier, setup per decorated side", () => {
  const r = quoteInHouseApparel(product, {
    sizeBreakdown: { S: 10, M: "10", "2XL": 4 },
    artworkFiles: [{ side: "front" }, { side: "back" }],
    printLocation: { id: "front" },
  });
  // 24 pieces: base 20 + front/back 6 + 16/24 upcharge, no tier (embroidery); 2 sides × $25 setup.
  const unit = 20 + 6 + 16 / 24;
  assert.equal(r.discountPercent, 0);
  assert.equal(r.quantity, 24);
  assert.equal(r.locationId, "front_back");
  assert.equal(r.unitPrice, unit);
  assert.equal(r.setupFee, 50);
  assert.equal(r.total, unit * 24 + 50);
  assert.equal(r.price, r.total / 24);
});

test("in-house apparel: an unknown size is refused", () => {
  assert.match(quoteInHouseApparel(product, { sizeBreakdown: { XS: 12 } }).error, /Size XS/);
});

test("S&S quote body from a cart line: placed logos only, sizes above 0", () => {
  const body = ssQuoteRequest({
    productId: "ss-1411", color: { name: "Black" }, decorationMethod: "embroidery", inkColors: undefined,
    sizeBreakdown: { "One Size": 10 },
    artworkFiles: [{ side: "front", widthIn: 4, heightIn: 2, url: "x" }, { name: "later.pdf", url: "y" }],
  }, { "One Size": 15, Other: 0 });
  assert.deepEqual(body.sizeQuantities, { "One Size": 15 });
  assert.equal(body.colorName, "Black");
  assert.equal(body.method, "embroidery");
  assert.equal(body.logos.length, 1);
  assert.equal(body.logos[0].widthIn, 4);
  assert.equal(body.logos[0].colors, 1);
  assert.deepEqual(apparelSizeTotals({ A: "2", B: -1, C: "x" }), { A: 2 });
});

test("cart picture: mockup, else colour photo, else product; never a data: URL", () => {
  assert.equal(cartItemImage({ images: ["data:image/png;base64,AAA"], mockupSnapshots: { front: "https://m/f.jpg" } }), "https://m/f.jpg");
  assert.equal(cartItemImage({ images: [], color: { views: { front: { image: "https://c/black.jpg" } } } }), "https://c/black.jpg");
  assert.equal(cartItemImage({ images: ["https://p/1.jpg"] }), "https://p/1.jpg");
  assert.equal(cartItemImage({ image: "https://x/own.jpg", images: ["https://p/1.jpg"] }), "https://x/own.jpg");
  assert.equal(cartItemImage({ images: ["data:image/png;base64,AAA"] }), null);
  assert.equal(cartItemImage(null), null);
});

test("cart picture: an older line's logo file never beats the garment photo, and PDFs are skipped", () => {
  const legacy = {
    artworkFiles: [{ url: "https://cdn/logo.pdf" }],
    mockupSnapshots: { front: "https://cdn/logo.pdf" },
    images: ["https://cdn/logo.pdf", "https://ss/black.jpg"],
  };
  assert.equal(cartItemImage(legacy), "https://ss/black.jpg");
  const pngLogo = { artworkFiles: [{ url: "https://cdn/logo.png" }], mockupSnapshots: { front: "https://cdn/logo.png" }, color: { image: "https://ss/navy.jpg" } };
  assert.equal(cartItemImage(pngLogo), "https://ss/navy.jpg");
  assert.equal(cartItemImage({ artworkFiles: [{ url: "https://cdn/logo.png" }] }), "https://cdn/logo.png");
  assert.equal(cartItemImage({ images: ["https://cdn/art.PDF?v=1"] }), null);
});
