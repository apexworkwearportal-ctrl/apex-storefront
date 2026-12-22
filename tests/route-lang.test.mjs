// node --test tests/route-lang.test.mjs   (language routing helpers: lib/i18n/route-lang.js; proxy.js itself: tests/proxy.test.mjs)
import test from "node:test";
import assert from "node:assert/strict";
import {
  GEO_COOKIE, LANG_COOKIE_NAME, geoQuebecFromCookieString, internalPath, langChosenFromCookieString,
  langFromSegment, langSegmentFor, publicPathname, stripLangPrefix,
} from "../lib/i18n/route-lang.js";
import { LANG_COOKIE } from "../lib/i18n/index.js";

test("cookie value -> internal segment", () => {
  assert.equal(LANG_COOKIE_NAME, LANG_COOKIE);
  assert.equal(GEO_COOKIE, "apex_geo");
  assert.equal(langSegmentFor("fr-CA"), "fr");
  assert.equal(langSegmentFor("fr"), "fr");
  assert.equal(langSegmentFor("FR_ca"), "fr");
  assert.equal(langSegmentFor("en"), "en");
  assert.equal(langSegmentFor(undefined), "en");
  assert.equal(langSegmentFor("french"), "en");
  assert.equal(langFromSegment("fr"), "fr-CA");
  assert.equal(langFromSegment("en"), "en");
  assert.equal(langFromSegment(undefined), "en");
});

test("stripLangPrefix / internalPath / publicPathname", () => {
  assert.equal(stripLangPrefix("/en"), "/");
  assert.equal(stripLangPrefix("/fr/"), "/");
  assert.equal(stripLangPrefix("/fr/products/12"), "/products/12");
  assert.equal(stripLangPrefix("/english"), null);
  assert.equal(stripLangPrefix("/products/en"), null);
  assert.equal(stripLangPrefix("/"), null);
  assert.equal(internalPath("/", "en"), "/en");
  assert.equal(internalPath("/about", "fr"), "/fr/about");
  assert.equal(publicPathname("/en/about"), "/about");
  assert.equal(publicPathname("/fr"), "/");
  assert.equal(publicPathname("/about"), "/about");
  assert.equal(publicPathname(null), null);
});

test("browser cookie checks for the Quebec popup", () => {
  assert.equal(geoQuebecFromCookieString("a=1; apex_geo=qc"), true);
  assert.equal(geoQuebecFromCookieString("apex_geo=qc; b=2"), true);
  assert.equal(geoQuebecFromCookieString("apex_geo=qcx"), false);
  assert.equal(geoQuebecFromCookieString(""), false);
  assert.equal(langChosenFromCookieString("apex_lang=en"), true);
  assert.equal(langChosenFromCookieString("x=1; apex_lang=fr-CA"), true);
  assert.equal(langChosenFromCookieString("apex_lang=; x=1"), false);
  assert.equal(langChosenFromCookieString("x=1"), false);
});
