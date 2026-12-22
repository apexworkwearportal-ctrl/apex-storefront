// node --test tests/i18n.test.mjs   (pure i18n helpers: t(), plurals, fallback, formats, geo, messages)
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  apiErrorText, createT, deepMerge, fmtDate, fmtMoney, fmtNumber, interpolate, isValidLang,
  langCookieString, langFromCookieString, normalizeLang,
} from "../lib/i18n/index.js";
import { isQuebec, geoOverrideActive } from "../lib/i18n/geo.js";
import { EN_MESSAGES, FR_MESSAGES, NAMESPACES, getMessages } from "../lib/i18n/messages/index.js";

const EN = {
  cart: { title: "Cart", items_one: "{count} item", items_other: "{count} items", hello: "Hi {name}, {name}!" },
  only: { english: "Only in English" },
  errors: { promo_expired: "This code expired on {date}." },
};
const FR = {
  cart: { title: "Panier", items_one: "{count} article", items_other: "{count} articles" },
  errors: { promo_expired: "Ce code a expiré le {date}." },
};

test("normalizeLang / isValidLang", () => {
  assert.equal(normalizeLang("fr-CA"), "fr-CA");
  assert.equal(normalizeLang("fr"), "fr-CA");
  assert.equal(normalizeLang("FR_ca"), "fr-CA");
  assert.equal(normalizeLang("en"), "en");
  assert.equal(normalizeLang(undefined), "en");
  assert.equal(normalizeLang("de"), "en");
  assert.ok(isValidLang("fr-CA") && isValidLang("en") && !isValidLang("fr"));
});

test("cookie string and parsing", () => {
  assert.equal(langCookieString("fr-CA"), "apex_lang=fr-CA; Path=/; Max-Age=31536000; SameSite=Lax");
  assert.equal(langCookieString("en", { secure: true }), "apex_lang=en; Path=/; Max-Age=31536000; SameSite=Lax; Secure");
  assert.equal(langFromCookieString("a=1; apex_lang=fr-CA; b=2"), "fr-CA");
  assert.equal(langFromCookieString("apex_lang=en"), "en");
  assert.equal(langFromCookieString("x_apex_lang=fr-CA"), null);
  assert.equal(langFromCookieString(""), null);
});

test("t: lookup, interpolation, nested keys, missing key", () => {
  const t = createT(FR, { lang: "fr-CA", fallback: EN });
  assert.equal(t("cart.title"), "Panier");
  assert.equal(t("only.english"), "Only in English", "falls back to English");
  assert.equal(t("nope.missing"), "nope.missing", "returns the key");
  assert.equal(t("errors.promo_expired", { date: "2026-12-01" }), "Ce code a expiré le 2026-12-01.");
  const te = createT(EN, { lang: "en" });
  assert.equal(te("cart.hello", { name: "Sam" }), "Hi Sam, Sam!");
  assert.equal(te("cart.hello"), "Hi {name}, {name}!", "unknown vars stay");
  assert.equal(interpolate("{a}-{b}", { a: 1 }), "1-{b}");
  assert.equal(t.lang, "fr-CA");
  assert.ok(t.has("cart.title") && t.has("cart.items") && !t.has("cart.nope"));
});

test("t: plurals in English and French", () => {
  const te = createT(EN, { lang: "en" });
  assert.equal(te("cart.items", { count: 1 }), "1 item");
  assert.equal(te("cart.items", { count: 0 }), "0 items");
  assert.equal(te("cart.items", { count: 5 }), "5 items");
  const tf = createT(FR, { lang: "fr-CA", fallback: EN });
  assert.equal(tf("cart.items", { count: 0 }), "0 article", "French: 0 is singular");
  assert.equal(tf("cart.items", { count: 1 }), "1 article");
  assert.equal(tf("cart.items", { count: 2 }), "2 articles");
  assert.equal(tf("cart.items", { count: 1000000 }), "1000000 articles", "'many' falls back to _other");
  // Only _other defined
  const t2 = createT({ x: { n_other: "{count} n" } }, { lang: "en" });
  assert.equal(t2("x.n", { count: 1 }), "1 n");
});

test("apiErrorText uses errors.<code>, then the English error, then the fallback", () => {
  const tf = createT(FR, { lang: "fr-CA", fallback: EN });
  assert.equal(apiErrorText(tf, { error: "Code expired", code: "promo_expired", params: { date: "X" } }), "Ce code a expiré le X.");
  assert.equal(apiErrorText(tf, { error: "Server said no", code: "unknown_code" }), "Server said no");
  assert.equal(apiErrorText(tf, null, "Fallback"), "Fallback");
});

test("numbers and money always use en-CA, also in French", () => {
  assert.equal(fmtNumber(1000), "1,000");
  assert.equal(fmtNumber(1234.5, { maximumFractionDigits: 2 }), "1,234.5");
  assert.equal(fmtNumber("x"), "");
  assert.equal(fmtMoney(37.14), "$37.14");
  assert.equal(fmtMoney(1234.5), "$1,234.50");
  assert.equal(fmtMoney(-5), "-$5.00");
  assert.equal(fmtMoney(0), "$0.00");
  assert.equal(fmtMoney(-0.001), "$0.00");
  assert.equal(fmtMoney(12, { decimals: 0 }), "$12");
});

test("fmtDate follows the language", () => {
  const d = new Date("2026-12-21T15:00:00Z");
  assert.equal(fmtDate(d, "en"), "December 21, 2026");
  assert.equal(fmtDate(d, "fr-CA"), "21 décembre 2026");
  assert.equal(fmtDate({ seconds: d.getTime() / 1000 }, "en"), "December 21, 2026");
  assert.equal(fmtDate({ toDate: () => d }, "fr-CA"), "21 décembre 2026");
  assert.equal(fmtDate("2026-12-21T15:00:00Z", "en", { month: "short", day: "numeric" }), "Dec 21");
  assert.equal(fmtDate("not a date", "en"), "");
});

test("deepMerge fills gaps without touching the inputs", () => {
  const a = { x: { a: 1, b: 2 }, y: 1 };
  const b = { x: { b: 3 } };
  assert.deepEqual(deepMerge(a, b), { x: { a: 1, b: 3 }, y: 1 });
  assert.deepEqual(a, { x: { a: 1, b: 2 }, y: 1 });
});

test("isQuebec reads Vercel geo headers; override only outside production", () => {
  const prod = { NODE_ENV: "production" };
  assert.equal(isQuebec(new Headers({ "x-vercel-ip-country": "CA", "x-vercel-ip-country-region": "QC" }), prod), true);
  assert.equal(isQuebec(new Headers({ "x-vercel-ip-country": "CA", "x-vercel-ip-country-region": "ON" }), prod), false);
  assert.equal(isQuebec(new Headers({ "x-vercel-ip-country": "US", "x-vercel-ip-country-region": "QC" }), prod), false);
  assert.equal(isQuebec({ "x-vercel-ip-country": "ca", "x-vercel-ip-country-region": "qc" }, prod), true);
  assert.equal(isQuebec(null, prod), false);
  assert.equal(isQuebec(new Headers(), { NODE_ENV: "production", APEX_FORCE_GEO: "QC" }), false, "ignored live");
  assert.equal(isQuebec(new Headers(), { NODE_ENV: "development", APEX_FORCE_GEO: "QC" }), true);
  assert.equal(geoOverrideActive({ NODE_ENV: "production", VERCEL_ENV: "preview", APEX_FORCE_GEO: "qc" }), true);
  assert.equal(geoOverrideActive({ NODE_ENV: "development" }), false);
});

test("messages: every namespace exists in both languages; French falls back to English", () => {
  for (const ns of NAMESPACES) {
    assert.equal(typeof EN_MESSAGES[ns], "object", `en ${ns}`);
    assert.equal(typeof FR_MESSAGES[ns], "object", `fr ${ns}`);
  }
  assert.equal(getMessages("en"), EN_MESSAGES);
  const fr = getMessages("fr-CA");
  assert.equal(fr.common.close, "Fermer");
  assert.equal(getMessages("fr"), fr, "cached");
  const t = createT(fr, { lang: "fr-CA" });
  assert.equal(t("common.items", { count: 1 }), "1 article");
  assert.equal(t("common.language.fr"), "Français (Québécois)");
  assert.equal(createT(getMessages("en"), { lang: "en" })("common.items", { count: 3 }), "3 items");
});
