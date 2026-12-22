// node --test tests/proxy.test.mjs   (proxy.js: language rewrite, prefix strip, category redirects,
// Quebec geo cookie, matcher). Runs the real proxy() on NextRequest objects; no server.
import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

// proxy.js imports "next/server" (bare, as Next.js bundles it); plain Node ESM needs "next/server.js".
registerHooks({
  resolve(specifier, context, next) {
    return next(specifier === "next/server" ? "next/server.js" : specifier, context);
  },
});
delete process.env.APEX_FORCE_GEO; // a local QC override would make every request "Quebec"
const { NextRequest } = await import("next/server.js");
const { proxy, config } = await import("../proxy.js");

const BASE = "https://www.apexworkwear.ca";
const QC = { "x-vercel-ip-country": "CA", "x-vercel-ip-country-region": "QC" };

function run(path, { cookie, headers = {} } = {}) {
  const h = { ...headers };
  if (cookie) h.cookie = cookie;
  return proxy(new NextRequest(BASE + path, { headers: h }));
}
const rewriteOf = (res) => {
  const v = res.headers.get("x-middleware-rewrite");
  if (!v) return null;
  const u = new URL(v);
  return u.pathname + u.search;
};
const locationOf = (res) => {
  const v = res.headers.get("location");
  if (!v) return null;
  const u = new URL(v);
  return u.pathname + u.search;
};
const setCookie = (res) => res.headers.get("set-cookie") || "";

test("rewrites to /fr or /en from the apex_lang cookie, query string kept", () => {
  assert.equal(rewriteOf(run("/about?x=1", { cookie: "apex_lang=fr-CA" })), "/fr/about?x=1");
  assert.equal(rewriteOf(run("/about", { cookie: "apex_lang=en" })), "/en/about");
  assert.equal(rewriteOf(run("/about")), "/en/about");
  assert.equal(rewriteOf(run("/", { cookie: "apex_lang=fr-CA" })), "/fr");
  assert.equal(rewriteOf(run("/products/1.5", { cookie: "apex_lang=fr-CA" })), "/fr/products/1.5");
});

test("admin always renders in English", () => {
  assert.equal(rewriteOf(run("/admin", { cookie: "apex_lang=fr-CA" })), "/en/admin");
  assert.equal(rewriteOf(run("/admin/orders", { cookie: "apex_lang=fr-CA" })), "/en/admin/orders");
  assert.equal(rewriteOf(run("/administrator", { cookie: "apex_lang=fr-CA" })), "/fr/administrator");
});

test("/en/... and /fr/... get a temporary redirect to the address without them", () => {
  let res = run("/fr/cart?a=b", { cookie: "apex_lang=fr-CA" });
  assert.equal(res.status, 307);
  assert.equal(locationOf(res), "/cart?a=b");
  res = run("/en");
  assert.equal(res.status, 307);
  assert.equal(locationOf(res), "/");
  assert.equal(rewriteOf(run("/english")), "/en/english");
});

test("old category URLs redirect first, in one hop even behind a language prefix", () => {
  let res = run("/products?category=Business%20Cards&gclid=abc", { cookie: "apex_lang=fr-CA" });
  assert.equal(res.status, 308);
  assert.equal(locationOf(res), "/print/business-cards?gclid=abc");
  assert.equal(rewriteOf(res), null);
  res = run("/fr/products?category=flyers");
  assert.equal(res.status, 308);
  assert.equal(locationOf(res), "/print/flyers");
  // Not a category redirect: rewritten as usual.
  assert.equal(rewriteOf(run("/products?product=abc")), "/en/products?product=abc");
});

test("apex_geo=qc only for Quebec visitors who have not chosen a language", () => {
  assert.match(setCookie(run("/", { headers: QC })), /apex_geo=qc/);
  assert.doesNotMatch(setCookie(run("/", { headers: QC, cookie: "apex_lang=en" })), /apex_geo/);
  assert.doesNotMatch(setCookie(run("/", { headers: QC, cookie: "apex_geo=qc" })), /apex_geo/);
  assert.doesNotMatch(setCookie(run("/", { headers: { "x-vercel-ip-country": "CA", "x-vercel-ip-country-region": "ON" } })), /apex_geo/);
  assert.doesNotMatch(setCookie(run("/")), /apex_geo/);
});

test("matcher skips /api, Next internals and files, keeps pages", () => {
  assert.equal(config.matcher.length, 1);
  const re = new RegExp(`^${config.matcher[0]}$`);
  for (const p of ["/api", "/api/x", "/_next/static/a.js", "/_vercel/insights/script.js", "/favicon.ico", "/sitemap.xml", "/apparel/sitemap.xml", "/robots.txt", "/apple-touch-icon.png"]) {
    assert.equal(re.test(p), false, p);
  }
  for (const p of ["/", "/about", "/products/1.5", "/apparel/t-shirts", "/admin/orders", "/apiary"]) {
    assert.equal(re.test(p), true, p);
  }
});
