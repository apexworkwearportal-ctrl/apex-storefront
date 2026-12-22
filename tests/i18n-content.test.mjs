// node --test tests/i18n-content.test.mjs   (French database content: localize helpers + export source fields)
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  cardKind, frFaqs, frFields, frText, frTextFields, localizeApparelCards, localizeCard, localizeWith, translationKey,
} from "../lib/i18n/content.js";
import { countWords, isCustomerVisible, sourceFields, sourceHash } from "../lib/i18n/content-source.js";

const FR = "fr-CA";
const product = {
  id: "101",
  name: "Business Cards",
  shortDescription: "Thick cards.",
  description: "Full colour business cards.",
  longDescription: "Full colour business cards.", // repeats description
  sku: "BC-1",
  images: ["a.jpg"],
};
const table = new Map([
  [translationKey("print", "101"), { fr: { name: "Cartes d'affaires", description: "Cartes d'affaires en couleur.", shortDescription: "  " }, status: "machine" }],
  [translationKey("category", "cat-1"), { fr: { name: "Enseignes", faqs: [{ q: "Délai?", a: "2 jours." }, { q: "", a: "x" }] } }],
  [translationKey("ss", "ss-5000"), { fr: { name: "Gildan 5000 T-shirt épais", title: "T-shirt épais" } }],
  [translationKey("apparel", "polo-1"), { fr: { name: "Polo brodé", description: "Polo pour équipes." } }],
  [translationKey("print", "empty"), { fr: { name: "", description: "   " } }],
]);

test("English: the very same object, untouched (byte-identical)", () => {
  const before = JSON.stringify(product);
  for (const lang of ["en", undefined, null, "fr", "de"]) {
    assert.equal(localizeWith(table, product, "print", lang), product);
    assert.equal(localizeCard(table, { id: "101", name: "Business Cards", href: "/products/101" }, lang).name, "Business Cards");
    assert.equal(frTextFields(table, product, "print", lang), null);
  }
  assert.equal(JSON.stringify(product), before);
});

test("French: non-empty fields swapped, empty ones keep English, twins follow", () => {
  const fr = localizeWith(table, product, "print", FR);
  assert.notEqual(fr, product);
  assert.equal(fr.name, "Cartes d'affaires");
  assert.equal(fr.description, "Cartes d'affaires en couleur.");
  assert.equal(fr.longDescription, "Cartes d'affaires en couleur."); // same English as description
  assert.equal(fr.shortDescription, "Thick cards."); // blank French keeps English
  assert.equal(fr.sku, "BC-1");
  assert.deepEqual(fr.images, ["a.jpg"]);
  assert.equal(product.name, "Business Cards"); // never changed in place
});

test("French without a translation (or only empty fields): same object back", () => {
  const doc = { id: "999", name: "X" };
  assert.equal(localizeWith(table, doc, "print", FR), doc);
  const empty = { id: "empty", name: "Y", description: "Z" };
  assert.equal(localizeWith(table, empty, "print", FR), empty);
  assert.equal(localizeWith(null, product, "print", FR), product);
  assert.equal(localizeWith(table, null, "print", FR), null);
  // A field the doc does not have is not added.
  assert.equal("introText" in localizeWith(table, { id: "101", name: "B" }, "print", FR), false);
  // Wrong kind: no translation.
  assert.equal(localizeWith(table, product, "apparel", FR), product);
});

test("plain object table works like a Map", () => {
  const obj = Object.fromEntries(table);
  assert.equal(localizeWith(obj, product, "print", FR).name, "Cartes d'affaires");
  assert.equal(frText(obj, "print", "101", "name", FR), "Cartes d'affaires");
  assert.equal(frText(obj, "print", "101", "shortDescription", FR), "");
});

test("FAQs: invalid entries dropped, shape follows the document", () => {
  assert.deepEqual(frFaqs(table, "category", "cat-1", FR), [{ question: "Délai?", answer: "2 jours." }]);
  assert.equal(frFaqs(table, "category", "cat-1", "en"), null);
  const cat = { id: "cat-1", name: "Signs", faqs: [{ question: "Turnaround?", answer: "2 days." }] };
  assert.deepEqual(localizeWith(table, cat, "category", FR).faqs, [{ question: "Délai?", answer: "2 jours." }]);
  const short = { id: "cat-1", name: "Signs", faqs: [{ q: "Turnaround?", a: "2 days." }] };
  assert.deepEqual(localizeWith(table, short, "category", FR).faqs, [{ q: "Délai?", a: "2 jours." }]);
  // No English FAQs: none added.
  assert.equal(localizeWith(table, { id: "cat-1", name: "Signs" }, "category", FR).faqs, undefined);
  assert.deepEqual(frFields({ fr: { faqs: [{ q: " ", a: "x" }] } }), null);
});

test("id override (apparel category pages are keyed by taxonomy id)", () => {
  const t = new Map([[translationKey("apparelCategory", "polos"), { fr: { introText: "Polos brodés." } }]]);
  const page = { introText: "Embroidered polos." };
  assert.equal(localizeWith(t, page, "apparelCategory", FR, "polos").introText, "Polos brodés.");
  assert.equal(localizeWith(t, page, "apparelCategory", "en", "polos"), page);
});

test("cards: kind from the link, English name kept in nameEn", () => {
  assert.equal(cardKind({ href: "/products/1" }), "print");
  assert.equal(cardKind({ id: "ss-5000", href: "/apparel/ss-5000" }), "ss");
  assert.equal(cardKind({ id: "polo-1", href: "/apparel/polo-1" }), "apparel");
  const card = { id: "101", name: "Business Cards", href: "/products/101", blurb: "Thick cards." };
  const fr = localizeCard(table, card, FR);
  assert.equal(fr.name, "Cartes d'affaires");
  assert.equal(fr.nameEn, "Business Cards");
  assert.equal(fr.blurb, "Cartes d'affaires en couleur.");
  assert.equal(card.name, "Business Cards");
  // S&S landing card (name = short title) and shop card (name + cardTitle).
  assert.equal(localizeCard(table, { id: "ss-5000", name: "Heavy Cotton Tee", href: "/apparel/ss-5000" }, FR).name, "T-shirt épais");
  const shop = localizeCard(table, { id: "ss-5000", name: "Gildan 5000 Heavy Cotton Tee", cardTitle: "Heavy Cotton Tee" }, FR, "ss");
  assert.equal(shop.name, "Gildan 5000 T-shirt épais");
  assert.equal(shop.cardTitle, "T-shirt épais");
});

test("apparel shop cards: arrays and Maps, English untouched", () => {
  const list = [{ id: "polo-1", name: "Embroidered Polo", description: "Polo for teams." }, { id: "ss-1", name: "Other" }];
  assert.equal(localizeApparelCards(table, list, "en"), list);
  const fr = localizeApparelCards(table, list, FR);
  assert.equal(fr[0].name, "Polo brodé");
  assert.equal(fr[0].description, "Polo pour équipes.");
  assert.equal(fr[1], list[1]);
  const map = new Map(list.map((c) => [c.id, c]));
  const frMap = localizeApparelCards(table, map, FR);
  assert.notEqual(frMap, map);
  assert.equal(frMap.get("polo-1").name, "Polo brodé");
  assert.equal(map.get("polo-1").name, "Embroidered Polo");
});

test("frTextFields: only the changed text fields, with the id", () => {
  assert.deepEqual(frTextFields(table, product, "print", FR), {
    id: "101",
    name: "Cartes d'affaires",
    description: "Cartes d'affaires en couleur.",
    longDescription: "Cartes d'affaires en couleur.",
  });
  assert.equal(frTextFields(table, { id: "999", name: "X" }, "print", FR), null);
});

test("export source fields: visible text only, no repeats, stable hash", () => {
  const f = sourceFields("print", product);
  assert.deepEqual(f, { name: "Business Cards", shortDescription: "Thick cards.", description: "Full colour business cards." });
  assert.equal(countWords(f), 2 + 2 + 4);
  assert.equal(sourceHash(f), sourceHash({ description: f.description, name: f.name, shortDescription: f.shortDescription }));
  assert.notEqual(sourceHash(f), sourceHash({ ...f, name: "Other" }));
  const ss = sourceFields("ss", { name: "Gildan 5000 Tee", title: "Tee", nameOverride: "", ssFeatures: "• 100% cotton\n• Taped neck", seo: {} });
  assert.deepEqual(ss, { name: "Gildan 5000 Tee", title: "Tee", features: ["100% cotton", "Taped neck"] });
  const cat = sourceFields("category", { name: "Signs", description: "", faqs: [{ question: "Q?", answer: "A." }] });
  assert.deepEqual(cat, { name: "Signs", faqs: [{ q: "Q?", a: "A." }] });
  assert.equal(isCustomerVisible("print", { isVisible: false }), false);
  assert.equal(isCustomerVisible("ss", { isVisible: true }), true);
  assert.equal(isCustomerVisible("category", { isVisible: false }), false);
  assert.equal(isCustomerVisible("apparel", { deleted: true }), false);
});
