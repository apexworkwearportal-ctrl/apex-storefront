// node --test tests/site-search.test.mjs   (pure logic, no database)
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildSearchIndex, compact, normalizeText, oneEditApart, runSearch, searchDetailed, searchDoc, stem } from "../lib/site-search.js";

// A small catalogue shaped like the server's search documents (lib/site-search-server.js).
const apparel = (id, o) => ({ kind: "apparel", id, ...o });
const print = (id, o) => ({ kind: "print", id, ...o });
const FIXTURE = [
  apparel("ss-1411", {
    order: 30, name: "12\" Solid Cuffed Beanie", brand: "Sportsman", models: ["SP12"], skus: ["SS-01411"],
    categories: ["Headwear", "Beanies", "Headwear › Knit › Beanies"],
    colors: [
      { name: "Black", family: "Blacks", image: "sp12-black.jpg", skus: ["B03123456"] },
      { name: "Navy", family: "Blues", image: "sp12-navy.jpg" },
      { name: "White", family: "Whites", image: "sp12-white.jpg" },
    ],
    sizes: ["One Size"], specs: ["100% acrylic"], tags: ["Knit", "Winter"], description: "A 12 inch cuffed knit beanie.",
  }),
  apparel("ss-1412", {
    order: 31, name: "8\" Beanie", brand: "Sportsman", models: ["SP08"],
    categories: ["Headwear", "Beanies"],
    colors: [{ name: "Black", family: "Blacks", image: "sp08-black.jpg" }, { name: "Red", family: "Reds", image: "sp08-red.jpg" }],
  }),
  apparel("ss-18500", {
    order: 10, name: "Heavy Blend Hooded Sweatshirt", brand: "Gildan", models: ["18500"],
    categories: ["Sweatshirts & Fleece", "Hooded"],
    colors: [
      { name: "Arctic White", family: "Whites", image: "18500-arctic.jpg" },
      { name: "White", family: "Whites", image: "18500-white.jpg" },
      { name: "Black", family: "Blacks", image: "18500-black.jpg" },
    ],
    sizes: ["S", "M", "L", "XL", "2XL"], specs: ["8 oz. 50/50 cotton/polyester fleece"], description: "Classic pullover hoodie.",
  }),
  apparel("ss-3719", {
    order: 11, name: "Unisex Sponge Fleece Hoodie", brand: "BELLA + CANVAS", models: ["3719"],
    categories: ["Sweatshirts & Fleece", "Hooded"],
    colors: [{ name: "White Heather", family: "Whites", image: "3719-wheather.jpg" }, { name: "Natural", family: "Whites", image: "3719-natural.jpg" }],
  }),
  apparel("ss-99", {
    order: 12, name: "Zip Hoodie", brand: "Independent", models: ["SS4500Z"],
    categories: ["Sweatshirts & Fleece", "Hooded"],
    colors: [{ name: "Black", family: "Blacks", image: "z-black.jpg" }],
  }),
  apparel("ss-16", {
    order: 1, name: "Unisex Heavy Cotton T-Shirt", brand: "Gildan", models: ["5000"],
    categories: ["T-Shirts", "Short Sleeves"],
    colors: [
      { name: "White", family: "Whites", image: "5000-white.jpg" }, { name: "Black", family: "Blacks", image: "5000-black.jpg" },
      { name: "Neon Blue", family: "Blues", image: "5000-neonblue.jpg" }, { name: "Daisy", family: "Yellows", image: "5000-daisy.jpg" },
    ],
    sizes: ["S", "M", "L"], specs: ["5.3 oz. 100% cotton"],
  }),
  apparel("ss-75000", {
    order: 2, name: "Softstyle Tee", brand: "Gildan", models: ["75000"], categories: ["T-Shirts"],
    colors: [{ name: "White", family: "Whites" }],
  }),
  apparel("pc54", {
    order: 3, name: "Core Cotton Tee", brand: "Port & Company", models: ["PC54"], categories: ["T-Shirts"],
    colors: [{ name: "Jet Black", family: "Blacks", image: "pc54-jet.jpg" }],
  }),
  apparel("polo-1", {
    order: 4, name: "Performance Polo", brand: "Adidas", models: ["A230"], categories: ["Polos & Knits", "Polos"],
    colors: [{ name: "Navy", family: "Blues", image: "a230-navy.jpg" }],
    tags: ["embroidery embroidered"],
  }),
  apparel("ss-3001", {
    order: 13, name: "Unisex Jersey Tee", brand: "BELLA + CANVAS", models: ["3001"], categories: ["T-Shirts"],
    colors: [{ name: "Red", family: "Reds", image: "3001-red.jpg" }, { name: "Canvas Red", family: "Reds", image: "3001-canvasred.jpg" }],
  }),
  apparel("ss-3001cvc", {
    order: 14, name: "Heather CVC Tee", brand: "BELLA + CANVAS", models: ["3001CVC"], categories: ["T-Shirts"],
    colors: [{ name: "Heather Canvas Red", family: "Reds", image: "3001cvc-hcr.jpg" }],
  }),
  apparel("ss-q800", {
    order: 15, name: "Promotional Tote", brand: "Q-Tees", models: ["Q800"], categories: ["Bags", "Totes"],
    colors: [{ name: "Red", family: "Reds", image: "q800-red.jpg" }],
  }),
  apparel("ss-allpro", {
    order: 16, name: "Pro-Lock Performance T-Shirt", brand: "AllPro", models: ["48000"], categories: ["T-Shirts"],
    colors: [{ name: "Neon Yellow", family: "Yellows", image: "48000-neonyellow.jpg" }],
  }),
  apparel("ss-s700", {
    order: 17, name: "Powerblend Hooded Sweatshirt", brand: "Champion", models: ["S700"], categories: ["Sweatshirts & Fleece", "Hooded"],
    colors: [{ name: "Navy", family: "Blues", image: "s700-navy.jpg" }],
  }),
  apparel("ss-s450", {
    order: 9, name: "Quarter-Zip Pullover", brand: "Champion", models: ["S450"], categories: ["Sweatshirts & Fleece", "Quarter-Zips"],
    colors: [{ name: "Navy", family: "Blues", image: "s450-navy.jpg" }], description: "A pullover sweatshirt.",
  }),
  apparel("ss-18500b", {
    order: 18, name: "Youth Heavy Blend Hooded Sweatshirt", brand: "Gildan", models: ["18500B"], categories: ["Sweatshirts & Fleece", "Hooded"],
    colors: [{ name: "Black", family: "Blacks", image: "18500b-black.jpg" }], tags: ["Youth"],
  }),
  apparel("ss-shirt", {
    order: 19, name: "Men's Rapid Rivers Shirt", brand: "Columbia", models: ["155205"], categories: ["Woven Shirts", "Dress Shirts"],
    colors: [{ name: "Navy", family: "Blues", image: "col-navy.jpg" }],
  }),
  apparel("ss-hivis", {
    order: 20, name: "Hi-Vis Coverall", brand: "Berne", models: ["HVC252"], categories: ["Workwear"],
    colors: [{ name: "Sage_54", family: "Greens", image: "hvc-sage.jpg" }],
  }),
  print("1", {
    order: -100000, name: "Standard Business Cards", skus: ["businesscard_14pt_profit_maximizer"],
    categories: ["Business Cards"], scopes: ["business-cards", "business-cards-stationery"],
    specs: ["Business cards 14pt (Profit Maximizer)", "14pt", "16pt"], description: "Printed on smooth 14pt or 16pt cardstock with matte or gloss finish.",
  }),
  print("7567", {
    order: 5, name: "Soft Touch Business Cards", categories: ["Business Cards"], scopes: ["business-cards", "business-cards-stationery"],
    specs: ["16pt"], description: "Velvety soft touch laminate.",
  }),
  print("pc-4x6", {
    order: 6, name: "3-Hour 12pt Postcards and Rack Cards", categories: ["3 Hour Printing"], scopes: ["3-hour-printing"],
    specs: ["4 x 6", "5 x 7", "8.5 x 11", "100lb Gloss Cover"],
  }),
  print("pc-matte", {
    order: 7, name: "14pt Matte Postcards", categories: ["Postcards", "Postcards & Print Advertising"], scopes: ["sub-postcards", "marketing-direct-mail"],
  }),
  print("banner", {
    order: 8, name: "13oz Gloss Vinyl Banner", categories: ["Vinyl Banners", "Signs & Banners"], scopes: ["vinyl-banners", "signs-banners"],
  }),
];

const HIDDEN = apparel("ss-hidden", { order: 0, name: "Secret Hoodie", brand: "Hidden", models: ["HID1"], visible: false });

/** The index as the server builds it: only visible products become documents. */
const index = buildSearchIndex([...FIXTURE, HIDDEN].filter((p) => p.visible !== false).map((p) => searchDoc(p)));
const ids = (q, opts) => runSearch(index, q, opts).map((r) => r.doc.id);
const first = (q, opts) => runSearch(index, q, opts)[0];

test("text is normalised: accents, sizes, units, t-shirt spellings", () => {
  assert.equal(normalizeText("Crème 4 x 6\" T-Shirt 16 pt"), "creme 4x6 tshirt 16pt");
  assert.equal(normalizeText("8.5 x 11"), "8p5x11");
  assert.equal(normalizeText("Hi-Vis vest"), "visibility vest");
  assert.equal(stem("hoodies"), "hoodie");
  assert.equal(stem("hoodie"), "hoodie");
  assert.equal(stem("beanies"), "beanie");
  assert.equal(stem("cards"), "card");
  assert.equal(stem("tee"), "tshirt");
  assert.equal(compact("SP-12"), "sp12");
  assert.equal(compact("sp 12"), "sp12");
});

test("oneEditApart: one letter added, missing, changed or swapped", () => {
  assert.ok(oneEditApart("hodie", "hoodie"));
  assert.ok(oneEditApart("hoodei", "hoodie"));
  assert.ok(oneEditApart("beanie", "beenie"));
  assert.ok(!oneEditApart("hoodie", "hood"));
});

test("sp12 finds the Sportsman SP12 beanie first, with or without spaces, dashes or capitals", () => {
  for (const q of ["sp12", "SP12", "SP 12", "sp-12", "Sportsman SP12", "sp12 beanie"]) {
    const r = first(q);
    assert.equal(r?.doc.id, "ss-1411", q);
    assert.equal(r.tier, 5, q);
  }
});

test("style numbers: a whole number beats one that only contains it", () => {
  assert.equal(first("gildan 5000").doc.id, "ss-16");
  assert.equal(first("5000").doc.id, "ss-16");
  assert.ok(!ids("5000").includes("ss-75000"));
  assert.equal(first("pc54").doc.id, "pc54");
  assert.equal(first("PC 54").doc.id, "pc54");
});

test("white hoodie: hoodies that come in white, with the white photo (exact White before Arctic White)", () => {
  const found = runSearch(index, "white hoodie");
  assert.deepEqual(found.map((r) => r.doc.id).slice(0, 2).sort(), ["ss-18500", "ss-3719"]);
  const gildan = found.find((r) => r.doc.id === "ss-18500");
  assert.equal(gildan.color.name, "White");
  assert.equal(gildan.color.image, "18500-white.jpg");
  // An exact colour name before a colour that only belongs to the white family.
  assert.equal(found[0].doc.id, "ss-18500");
  assert.equal(found.find((r) => r.doc.id === "ss-3719").color.name, "White Heather");
  // The black-only zip hoodie doesn't come in white.
  assert.ok(!found.some((r) => r.doc.id === "ss-99"));
  // No t-shirts.
  assert.ok(!found.some((r) => r.doc.id === "ss-16"));
});

test("black beanie: beanies in black, black photo", () => {
  const found = runSearch(index, "black beanie");
  assert.deepEqual(found.map((r) => r.doc.id).sort(), ["ss-1411", "ss-1412"]);
  for (const r of found) assert.equal(r.color.name, "Black");
  assert.equal(found.find((r) => r.doc.id === "ss-1411").color.image, "sp12-black.jpg");
  assert.equal(first("navy sp12").color.name, "Navy");
});

test("colour families: 'black' also finds Jet Black", () => {
  const r = runSearch(index, "black tee").find((x) => x.doc.id === "pc54");
  assert.ok(r);
  assert.equal(r.color.name, "Jet Black");
});

test("business cards: print business cards, the featured one first", () => {
  const found = ids("business cards");
  assert.deepEqual(found.slice(0, 2), ["1", "7567"]);
  assert.ok(found.every((id) => ["1", "7567"].includes(id)));
  assert.deepEqual(ids("business card").slice(0, 2), ["1", "7567"]);
});

test("a SKU finds its product: product SKU, internal code and a size/colour SKU (that colour picked)", () => {
  assert.equal(first("businesscard_14pt_profit_maximizer").doc.id, "1");
  assert.equal(first("SS-01411").doc.id, "ss-1411");
  const bySizeSku = first("B03123456");
  assert.equal(bySizeSku.doc.id, "ss-1411");
  assert.equal(bySizeSku.color.name, "Black");
});

test("a category name finds the products in it", () => {
  assert.deepEqual(ids("beanies").sort(), ["ss-1411", "ss-1412"]);
  assert.ok(ids("headwear").includes("ss-1411"));
  assert.deepEqual(ids("vinyl banners"), ["banner"]);
});

test("one typo on longer words, plurals and synonyms", () => {
  const typo = ids("hodie");
  assert.ok(typo.includes("ss-18500") && typo.includes("ss-3719") && typo.includes("ss-99"));
  assert.deepEqual(ids("hoodies").sort(), ids("hoodie").sort());
  // "hooded sweatshirt" products are hoodies too.
  assert.ok(ids("hoodie").includes("ss-18500"));
  // tee = t-shirt = tshirt
  for (const q of ["tee", "t-shirt", "tshirt", "t shirts"]) assert.ok(ids(q).includes("ss-16"), q);
  // hat finds caps / beanies
  assert.ok(ids("hat").includes("ss-1411"));
  assert.ok(ids("embroidered polo").includes("polo-1"));
});

test("print specs: 16pt, matte, 4x6 / 4 x 6, 8.5x11", () => {
  assert.deepEqual(ids("16pt").sort(), ["1", "7567"]);
  assert.ok(ids("16 pt business cards").includes("1"));
  assert.ok(ids("matte").includes("pc-matte"));
  assert.ok(ids("matte").includes("1")); // in its description
  assert.equal(first("matte postcards").doc.id, "pc-matte");
  assert.deepEqual(ids("postcard 4x6"), ["pc-4x6"]);
  assert.deepEqual(ids("4 x 6 postcards"), ["pc-4x6"]);
  assert.deepEqual(ids("8.5x11"), ["pc-4x6"]);
});

test("the word still being typed may be unfinished (live), but not on the results page", () => {
  assert.ok(ids("busi", { live: true }).includes("1"));
  assert.ok(ids("sportsm", { live: true }).includes("ss-1411"));
  // Not a known word: also tried as a beginning when the search is sent.
  assert.ok(ids("busi").includes("1"));
});

test("hidden products never appear", () => {
  assert.deepEqual(ids("secret hoodie").filter((id) => id === "ss-hidden"), []);
  assert.deepEqual(ids("HID1"), []);
});

test("category scope: an apparel menu limits to apparel, a print department to its products", () => {
  assert.ok(ids("black", { scope: "apparel-promotional-wear" }).every((id) => !["1", "7567", "banner"].includes(id)));
  assert.deepEqual(ids("cards", { scope: "business-cards-stationery" }).sort(), ["1", "7567"]);
  assert.deepEqual(ids("banner", { scope: "business-cards-stationery" }), []);
  // An unknown scope is ignored rather than hiding everything.
  assert.deepEqual(ids("banner", { scope: "no-such-category" }), ["banner"]);
});

test("words nobody has are left out; nothing matching at all gives no results", () => {
  assert.deepEqual(ids("zzqx"), []);
  assert.deepEqual(ids(""), []);
  assert.ok(ids("black qqqqzz beanie").includes("ss-1411"));
});

test("polo shirt / golf shirt find the polos, not dress shirts", () => {
  assert.equal(first("polo shirt").doc.id, "polo-1");
  assert.ok(!ids("polo shirt").includes("ss-shirt"));
  assert.equal(first("golf shirt").doc.id, "polo-1");
  assert.ok(ids("hi vis vest").includes("ss-hivis"));
  assert.ok(ids("safety vest").includes("ss-hivis"));
});

test("the brand Q-Tees is not a tee: 'red tee' never returns a tote", () => {
  for (const q of ["red tee", "red tshirt", "red t-shirt"]) {
    const found = ids(q);
    assert.ok(!found.includes("ss-q800"), q);
    assert.ok(found.includes("ss-3001"), q);
  }
  assert.equal(first("red tee").color.name, "Red");
  assert.equal(first("q-tees").doc.id, "ss-q800");
});

test("a typo is checked on what was typed too: 'busines cards'", () => {
  assert.deepEqual(ids("busines cards").slice(0, 2), ["1", "7567"]);
  assert.ok(!ids("busines cards").includes("pc-4x6"));
});

test("a word in the brand or name is not a colour request ('bella canvas 3001' is not Canvas Red)", () => {
  const r = first("bella canvas 3001");
  assert.equal(r.doc.id, "ss-3001");
  assert.equal(r.color, null);
  for (const x of runSearch(index, "canvas")) assert.equal(x.color, null, x.doc.id);
});

test("a colour must cover every colour word ('neon yellow' is never Neon Blue)", () => {
  const found = runSearch(index, "neon yellow");
  assert.equal(found[0].doc.id, "ss-allpro");
  assert.equal(found[0].color.name, "Neon Yellow");
  const gildan = found.find((x) => x.doc.id === "ss-16");
  if (gildan) assert.equal(gildan.color, null);
});

test("an exact style number leads; related styles that start with it follow", () => {
  assert.deepEqual(ids("3001").slice(0, 2), ["ss-3001", "ss-3001cvc"]);
  assert.equal(first("3001").tier, 5);
  assert.ok(ids("3001", { live: true }).includes("ss-3001cvc"));
  // Letters + a number that make no style number: nothing, not "pc" + "54" anywhere.
  assert.deepEqual(ids("PC 99"), []);
  assert.deepEqual(ids("XY 54"), []);
});

test("single letters are ignored: 'a' finds nothing, 'white h' while typing is 'white'", () => {
  assert.deepEqual(ids("a"), []);
  assert.deepEqual(ids("t", { live: true }), []);
  assert.deepEqual(ids("white h", { live: true }), ids("white", { live: true }));
});

test("hoodie no longer means pullover: 'champion hoodie' is the hooded sweatshirt", () => {
  assert.equal(first("champion hoodie").doc.id, "ss-s700");
  assert.ok(!ids("champion hoodie").includes("ss-s450"));
});

test("who it is for: kids = youth, ladies = women", () => {
  assert.equal(first("kids hoodie").doc.id, "ss-18500b");
  assert.equal(stem("ladies"), "women");
  assert.equal(stem("children"), "kid");
});

test("no product with every word: the closest matches, flagged; unknown words are reported", () => {
  const r = searchDetailed(index, "beanie postcards");
  assert.equal(r.partial, true);
  assert.ok(r.results.some((x) => x.doc.id === "ss-1411") && r.results.some((x) => x.doc.id === "pc-matte"));
  const ig = searchDetailed(index, "black zzqx beanie");
  assert.deepEqual(ig.ignored, ["zzqx"]);
  assert.equal(ig.partial, false);
});
