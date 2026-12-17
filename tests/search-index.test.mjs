// node --test tests/search-index.test.mjs   (pure logic, no database, no Google)
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildIndexView, checkOrder, clicksPerPath, OUR_SITEMAPS, pathOfUrl, statusOf } from "../lib/search-index-view.js";

test("statusOf groups Google's answers in plain terms", () => {
  assert.equal(statusOf({ verdict: "PASS", coverage: "Submitted and indexed" }), "on_google");
  assert.equal(statusOf({ verdict: "PASS", coverage: "Indexed, not submitted in sitemap" }), "on_google");
  assert.equal(statusOf({ verdict: "NEUTRAL", coverage: "URL is unknown to Google" }), "unknown");
  assert.equal(statusOf({ verdict: "NEUTRAL", coverage: "Discovered - currently not indexed" }), "discovered");
  assert.equal(statusOf({ verdict: "NEUTRAL", coverage: "Crawled - currently not indexed" }), "crawled");
  assert.equal(statusOf({ verdict: "NEUTRAL", coverage: "Duplicate, Google chose different canonical than user" }), "excluded");
  assert.equal(statusOf({ verdict: "FAIL", coverage: "Not found (404)" }), "excluded");
});

test("checkOrder: never-checked pages first, then the oldest checks", () => {
  const pages = [{ path: "/a" }, { path: "/b" }, { path: "/c" }, { path: "/d" }];
  const checks = [{ path: "/a", checkedAt: "2026-12-10T00:00:00Z" }, { path: "/c", checkedAt: "2026-12-01T00:00:00Z" }];
  assert.deepEqual(checkOrder(pages, checks).map((p) => p.path), ["/b", "/d", "/c", "/a"]);
});

test("pathOfUrl keeps the site's own pages only", () => {
  assert.equal(pathOfUrl("https://apexworkwear.ca/apparel/ss-32/?color=Dark%20Chocolate"), "/apparel/ss-32");
  assert.equal(pathOfUrl("https://www.apexworkwear.ca/"), "/");
  assert.equal(pathOfUrl("https://lp.apexworkwear.ca/"), null);
  assert.equal(pathOfUrl("not a url"), null);
});

test("clicksPerPath adds up www, non-www and colour addresses of one page", () => {
  const m = clicksPerPath([
    { url: "https://www.apexworkwear.ca/apparel/ss-32", clicks: 2, impressions: 10, position: 4 },
    { url: "https://apexworkwear.ca/apparel/ss-32?color=Red", clicks: 1, impressions: 30, position: 8 },
    { url: "https://lp.apexworkwear.ca/", clicks: 5, impressions: 5, position: 1 },
  ]);
  assert.deepEqual(m.get("/apparel/ss-32"), { clicks: 3, impressions: 40, position: 7 });
  assert.equal(m.size, 1);
});

test("buildIndexView counts, joins clicks and splits sitemaps", () => {
  const pages = [{ path: "/products/1", name: "Cards", kind: "print" }, { path: "/apparel/ss-1", name: "Tee", kind: "apparel" }, { path: "/apparel/ss-2", name: "Hoodie", kind: "apparel" }];
  const checks = [
    { path: "/products/1", verdict: "PASS", coverage: "Submitted and indexed", status: "on_google", lastCrawl: "2026-12-01T00:00:00Z", sitemaps: ["x"] },
    { path: "/apparel/ss-1", verdict: "NEUTRAL", coverage: "URL is unknown to Google", status: "unknown" },
    { path: "/gone", status: "on_google" },
  ];
  const v = buildIndexView({
    pages, checks,
    clicks: new Map([["/products/1", { clicks: 4, impressions: 50, position: 9.2 }], ["/apparel/ss-1", { clicks: 1, impressions: 3, position: 2 }]]),
    sitemaps: [{ path: OUR_SITEMAPS[0], submitted: 500 }, { path: "https://apexworkwear.ca/sitemap_index.xml", submitted: 327 }],
  });
  assert.deepEqual(v.counts, { total: 3, on_google: 1, unchecked: 1, unknown: 1, discovered: 0, crawled: 0, excluded: 0, not_on_google: 1, via_shopping: 1 });
  assert.equal(v.clicks, 5);
  assert.equal(v.rows.find((r) => r.path === "/apparel/ss-1").viaShopping, true);
  assert.equal(v.rows.find((r) => r.path === "/products/1").inSitemap, true);
  assert.equal(v.sitemaps.ours[0].google.submitted, 500);
  assert.equal(v.sitemaps.ours[1].google, null);
  assert.deepEqual(v.sitemaps.others.map((s) => s.path), ["https://apexworkwear.ca/sitemap_index.xml"]);
});

test("slimCheck keeps only what the page shows", async () => {
  const { slimCheck, propertyCoversSite } = await import("../lib/search-index-view.js");
  const s = slimCheck("/products/2", { verdict: "NEUTRAL", coverage: "Duplicate, Google chose different canonical than user", lastCrawl: "2026-12-01T00:00:00Z", googleCanonical: "https://www.apexworkwear.ca/products/1", userCanonical: "x", sitemaps: ["a"] }, "2026-12-15T00:00:00Z");
  assert.deepEqual(s, { path: "/products/2", status: "excluded", coverage: "Duplicate, Google chose different canonical than user", lastCrawl: "2026-12-01T00:00:00Z", checkedAt: "2026-12-15T00:00:00Z", googleCanonical: "https://www.apexworkwear.ca/products/1", inSitemap: true });
  assert.equal(slimCheck("/products/1", { verdict: "PASS", googleCanonical: "https://www.apexworkwear.ca/products/1" }, "t").googleCanonical, "");
  assert.equal(propertyCoversSite("sc-domain:apexworkwear.ca"), true);
  assert.equal(propertyCoversSite("https://www.apexworkwear.ca/"), true);
  assert.equal(propertyCoversSite("https://apexworkwear.ca/"), false);
});
