// node --test tests/places-address.test.mjs   (pure logic: no Google, no database)
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  addressFromComponents, cleanAutocompleteInput, cleanPlaceId, cleanSessionToken, isShippingAddressComplete,
  postalLooksValid, shippingAddressKey, suggestionsFromAutocomplete,
} from "../lib/places-address.js";
import { cleanIntegrationValue, lastFourMask } from "../lib/integration-secrets.js";

const c = (types, longText, shortText = longText) => ({ types, longText, shortText, languageCode: "en" });

// ── Google answers ─────────────────────────────────────────────────────────────────────────────
test("addressFromComponents: a Canadian street address", () => {
  const a = addressFromComponents([
    c(["subpremise"], "14"),
    c(["street_number"], "1515"),
    c(["route"], "Britannia Road East", "Britannia Rd E"),
    c(["locality", "political"], "Mississauga"),
    c(["administrative_area_level_2", "political"], "Peel Regional Municipality", "Peel"),
    c(["administrative_area_level_1", "political"], "Ontario", "ON"),
    c(["country", "political"], "Canada", "CA"),
    c(["postal_code"], "L4W 4K1"),
  ]);
  assert.deepEqual(a, { street: "1515 Britannia Rd E", suite: "14", city: "Mississauga", province: "ON", postalCode: "L4W 4K1", country: "CA" });
});

test("addressFromComponents: city falls back to postal_town, then sublocality", () => {
  assert.equal(addressFromComponents([c(["postal_town"], "Townsville"), c(["sublocality", "sublocality_level_1"], "Brooklyn")]).city, "Townsville");
  assert.equal(addressFromComponents([c(["sublocality", "sublocality_level_1", "political"], "Brooklyn")]).city, "Brooklyn");
  assert.equal(addressFromComponents([c(["administrative_area_level_3"], "Somewhere")]).city, "Somewhere");
});

test("addressFromComponents: US address, missing parts and junk", () => {
  const us = addressFromComponents([
    c(["street_number"], "350"), c(["route"], "5th Avenue", "5th Ave"), c(["locality"], "New York"),
    c(["administrative_area_level_1"], "New York", "NY"), c(["country"], "United States", "US"), c(["postal_code"], "10118"),
  ]);
  assert.deepEqual(us, { street: "350 5th Ave", suite: "", city: "New York", province: "NY", postalCode: "10118", country: "US" });
  assert.deepEqual(addressFromComponents(null), { street: "", suite: "", city: "", province: "", postalCode: "", country: "" });
  assert.equal(addressFromComponents([c(["route"], "Main St")]).street, "Main St");
  assert.equal(addressFromComponents([c(["administrative_area_level_1"], "Ontario", "Ontario")]).province, "");
  assert.equal(addressFromComponents([{ types: "route", longText: 5 }]).street, "");
});

test("suggestionsFromAutocomplete keeps place predictions only, cleaned, 5 at most", () => {
  const pred = (id, main, secondary) => ({ placePrediction: { placeId: id, text: { text: `${main}, ${secondary}` }, structuredFormat: { mainText: { text: main }, secondaryText: { text: secondary } } } });
  const data = { suggestions: [
    pred("ChIJ1234567890abc", "1515 Britannia Rd E", "Mississauga, ON, Canada"),
    { queryPrediction: { text: { text: "pizza near" } } },
    pred("bad id!", "x", "y"),
    { placePrediction: { placeId: "ChIJnoStructure1", text: { text: "Only full text" } } },
    ...[1, 2, 3, 4].map((n) => pred(`ChIJextra00000${n}`, `Street ${n}`, "Toronto, ON")),
  ] };
  const out = suggestionsFromAutocomplete(data);
  assert.equal(out.length, 5);
  assert.deepEqual(out[0], { placeId: "ChIJ1234567890abc", main: "1515 Britannia Rd E", secondary: "Mississauga, ON, Canada", text: "1515 Britannia Rd E, Mississauga, ON, Canada" });
  assert.deepEqual(out[1], { placeId: "ChIJnoStructure1", main: "Only full text", secondary: "", text: "Only full text" });
  assert.deepEqual(suggestionsFromAutocomplete({}), []);
  assert.deepEqual(suggestionsFromAutocomplete(null), []);
});

// ── Request checks ─────────────────────────────────────────────────────────────────────────────
test("request checks: input, session token, place ID", () => {
  assert.equal(cleanAutocompleteInput("  15 Brit  "), "15 Brit");
  assert.equal(cleanAutocompleteInput("ab"), "");
  assert.equal(cleanAutocompleteInput("x".repeat(201)), "");
  assert.equal(cleanAutocompleteInput(42), "");
  assert.equal(cleanAutocompleteInput("12\u0000 Main"), "12 Main");
  assert.equal(cleanSessionToken("3f0c2a5e-7d1b-4c8e-9a6f-0b1c2d3e4f50"), "3f0c2a5e-7d1b-4c8e-9a6f-0b1c2d3e4f50");
  assert.equal(cleanSessionToken("x".repeat(37)), "");
  assert.equal(cleanSessionToken("has space here"), "");
  assert.equal(cleanSessionToken(undefined), "");
  assert.equal(cleanPlaceId("ChIJN1t_tDeuEmsRUsoyG83frY4"), "ChIJN1t_tDeuEmsRUsoyG83frY4");
  assert.equal(cleanPlaceId("../places/x"), "");
  assert.equal(cleanPlaceId("short"), "");
  assert.equal(cleanPlaceId("A".repeat(301)), "");
});

// ── Address completeness (automatic shipping quote) ───────────────────────────────────────────
test("postalLooksValid by country", () => {
  assert.equal(postalLooksValid("L4W 4K1", "CA"), true);
  assert.equal(postalLooksValid("l4w4k1", "CA"), true);
  assert.equal(postalLooksValid("L4W 4K", "CA"), false);
  assert.equal(postalLooksValid("D4W 4K1", "CA"), false); // D is never a first letter
  assert.equal(postalLooksValid("90210", "US"), true);
  assert.equal(postalLooksValid("90210-1234", "US"), true);
  assert.equal(postalLooksValid("9021", "US"), false);
  assert.equal(postalLooksValid("", "CA"), false);
});

test("isShippingAddressComplete needs every field the quote needs", () => {
  const full = { address: "1515 Britannia Rd E", city: "Mississauga", state: "ON", zip: "L4W 4K1", country: "CA", phone: "647-555-0199", email: "a@b.co" };
  assert.equal(isShippingAddressComplete(full), true);
  for (const k of Object.keys(full)) assert.equal(isShippingAddressComplete({ ...full, [k]: "" }), false, k);
  assert.equal(isShippingAddressComplete({ ...full, zip: "L4W" }), false);
  assert.equal(isShippingAddressComplete({ ...full, email: "not-an-email" }), false);
  assert.equal(isShippingAddressComplete({ ...full, address: "  " }), false);
});

test("shippingAddressKey changes with the address, not with spacing, case or the suite", () => {
  const a = { address: "1515 Britannia Rd E", city: "Mississauga", state: "ON", zip: "L4W 4K1", country: "CA" };
  assert.equal(shippingAddressKey(a), shippingAddressKey({ ...a, address: " 1515  britannia rd e ", zip: "l4w4k1", suite: "Unit 3" }));
  assert.notEqual(shippingAddressKey(a), shippingAddressKey({ ...a, zip: "L4W 4K2" }));
  assert.notEqual(shippingAddressKey(a), shippingAddressKey({ ...a, city: "Toronto" }));
});

// ── Integration secrets ────────────────────────────────────────────────────────────────────────
test("integration secrets: strict checks and last-4 mask", () => {
  assert.deepEqual(cleanIntegrationValue("eshipperUsername", "  shop@example.com "), { value: "shop@example.com" });
  assert.ok(cleanIntegrationValue("eshipperUsername", "two words").error);
  assert.ok(cleanIntegrationValue("eshipperUsername", "").error);
  assert.ok(cleanIntegrationValue("eshipperUsername", "x".repeat(201)).error);
  assert.deepEqual(cleanIntegrationValue("eshipperPassword", " p@ss word "), { value: " p@ss word " });
  assert.ok(cleanIntegrationValue("eshipperPassword", "bad\nline").error);
  assert.ok(cleanIntegrationValue("eshipperPassword", "   ").error);
  assert.ok(cleanIntegrationValue("googlePlacesKey", "AIzaSyA-1234567890abcdefghijklmnopqrs").value);
  assert.ok(cleanIntegrationValue("googlePlacesKey", "AIza key with spaces 12345678").error);
  assert.ok(cleanIntegrationValue("googlePlacesKey", "short").error);
  assert.ok(cleanIntegrationValue("somethingElse", "x").error);
  assert.ok(cleanIntegrationValue("eshipperPassword", 42).error);
  assert.equal(lastFourMask("AIzaSyA-1234567890abcd"), "••••abcd");
  assert.equal(lastFourMask("short"), "••••");
  assert.equal(lastFourMask(""), "");
});
