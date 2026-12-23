// node --test tests/money-golden.test.mjs   MONEY GOLDEN MASTER: the exact answers of every price,
// markup, formula, shipping and tax rule, frozen in tests/golden/money-golden.json. Any change to any
// of those numbers (even one cent, even a rounding) fails this test. If a change is on purpose and
// approved, regenerate with `node scripts/money-golden/generate.mjs` and review the JSON diff.
//
// Covered (scripts/money-golden/cases-pure.mjs + cases-integration.mjs):
//   Markup / sale:      lib/markup-engine.js (applyMarkupRule, calculateSellingPrice, resolveSaleDiscount)
//   SinaLite print:     lib/sinalite-catalog.js (parseSinaliteBaseCost, customerPrice, pricingCategoryId,
//                       getRollLabelModel), lib/price-quote.js (quoteOptionIds, quoteRollLabel),
//                       lib/roll-labels.js, app/api/price/route.js
//   In-house print:     lib/custom-print-pricing.js (click charges, impositions, pages, covers),
//                       lib/custom-product-options.js (computeCustomPrice, cheapestCustomSelection)
//   Apparel:            lib/ss-catalog.js (quoteSsItem, tiers, DTF print charges, oversize, small-order,
//                       screen print, embroidery, public prices), lib/decoration-pricing.js,
//                       lib/apparel-pricing.js (in-house apparel, tiers, setup, location upcharges)
//   Cart / checkout:    lib/checkout-pricing.js (priceCart, estimateItemProfit, estimateItemCharge),
//                       lib/price-check.js, app/api/checkout/route.js (POST: totals, tax, Stripe lines,
//                       pending order, profit record), lib/checkout-stripe-lines.js, lib/order-splitter.js
//   Shipping:           lib/shipping-rates.js (SinaLite rates + apparel add-on, local classes, eShipper
//                       live rates with markup, fallback $25 / local $10, timeouts, quote tokens),
//                       lib/shipping-rules.js, lib/shipping-zones.js, lib/local-fsa.js, lib/shipping-boxes.js,
//                       app/api/shipping/route.js, lib/eshipper-shipments.js (label prices, insurance,
//                       billing adjustments)
//   Promo codes:        lib/promo-validation.js (validatePromo), lib/free-shipping-rules.js, lib/recovery-offer.js
//   Tax:                lib/tax.js (every province, cents, allocation, checkoutTotals), lib/tax-admin.js,
//                       lib/tax-report.js
//   Profit / charges:   lib/order-profit.js, lib/order-profit-server.js, lib/charge-breakdown.js
//   Starting prices:    lib/starting-prices.js (priceFromAuto, shownStartingPrice)
//   Google prices:      lib/merchant-feed.js (ssGooglePrices, print / apparel item prices)
// No network and no live database: SinaLite, eShipper, S&S, Stripe and Firestore are stood in for
// (scripts/money-golden/harness.mjs). Run in its own node process because it needs module mocks.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const register = pathToFileURL(fileURLToPath(new URL("../scripts/money-golden/register.mjs", import.meta.url))).href;
const check = fileURLToPath(new URL("./helpers/money-golden.check.mjs", import.meta.url));

test("money golden master: every price, markup, shipping and tax answer is unchanged", () => {
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => k !== "NODE_TEST_CONTEXT"));
  const r = spawnSync(process.execPath, ["--experimental-test-module-mocks", "--no-warnings", "--import", register, "--test", "--test-reporter=tap", check], {
    cwd: root, encoding: "utf8", env: { ...env, TZ: "UTC" }, maxBuffer: 64 * 1024 * 1024,
  });
  const out = `${r.stdout}\n${r.stderr}`;
  const failing = out.split("\n").filter((l) => /^\s*not ok /.test(l) || /changed:|first changed|input:|expected:|actual:/.test(l)).slice(0, 60).join("\n");
  assert.equal(r.status, 0, `money golden master failed:\n${failing || out.slice(-4000)}`);
  const pass = out.match(/# pass (\d+)/);
  assert.ok(pass && Number(pass[1]) > 100, `expected over 100 passing groups, got: ${pass?.[1]}`);
  assert.match(out, /# fail 0/);
});
