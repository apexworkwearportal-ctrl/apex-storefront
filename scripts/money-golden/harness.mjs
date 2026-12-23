// Loads the real money code with every outside service stood in for (module mocks need
// `node --experimental-test-module-mocks --import ./tests/helpers/alias-register.mjs`):
//   - lib/firebase-admin.js   -> an in-memory database seeded from fixtures.mjs (never live Firestore)
//   - lib/sinalite.js         -> recorded-style SinaLite answers (never the SinaLite API)
//   - lib/eshipper.js         -> recorded-style eShipper quotes (never the eShipper API)
//   - lib/ss-api.js           -> S&S stock answers (never the S&S API)
//   - lib/stripe.js, lib/emails.js, uploads -> recorders (nothing is charged or sent)
// The clock is frozen, the time zone and number locale are fixed, fetch throws, and NODE_ENV is
// "production" so every store reads the stand-in database instead of a local .data file.
import { mock } from "node:test";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { FakeDb } from "./fake-db.mjs";
import * as F from "./fixtures.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
export const at = (p) => pathToFileURL(path.join(ROOT, p)).href;

/** Names a module exports, read from its source (so a stand-in always has every name). */
function exportNames(rel) {
  const src = fs.readFileSync(path.join(ROOT, rel), "utf8");
  const names = new Set();
  for (const m of src.matchAll(/^export\s+(?:async\s+)?(?:function\*?|const|let|var|class)\s+([A-Za-z_$][\w$]*)/gm)) names.add(m[1]);
  for (const m of src.matchAll(/^export\s*\{([^}]*)\}/gm)) {
    for (const part of m[1].split(",")) {
      const n = part.trim().split(/\s+as\s+/).pop()?.trim();
      if (n && n !== "default") names.add(n);
    }
  }
  return { names: [...names], hasDefault: /^export\s+default\b/m.test(src) };
}

function standIn(rel, overrides = {}, defaultExport) {
  const { names, hasDefault } = exportNames(rel);
  const namedExports = {};
  for (const n of names) {
    namedExports[n] = n in overrides ? overrides[n] : () => { throw new Error(`money-golden: ${rel} ${n}() is stubbed (not reachable in this test)`); };
  }
  for (const [n, v] of Object.entries(overrides)) namedExports[n] = v;
  const opts = { namedExports };
  if (hasDefault || defaultExport !== undefined) opts.defaultExport = defaultExport ?? null;
  mock.module(at(rel), opts);
}

export const stubs = {
  eshipperConfigured: true,
  calls: { sinalitePrice: 0, sinaliteShipping: 0, eshipperQuotes: 0, ssStock: 0, stripeSessions: [] },
};

let loaded = null;

export async function setup() {
  if (loaded) return loaded;
  // Environment: production store modes (stand-in database), fixed secrets, no live switches.
  process.env.NODE_ENV = "production";
  // UTC like the live server (a promo expiry day is counted in server time: lib/promo-validation.js).
  process.env.TZ = "UTC";
  process.env.SHIPPING_QUOTE_SECRET = F.QUOTE_SECRET;
  process.env.CRON_SECRET = F.QUOTE_SECRET;
  for (const k of ["APEX_LOCAL_PREVIEW", "SINALITE_CATALOG_FIRESTORE_CACHE", "SHIPPING_ZONES_STORE", "STARTING_PRICE_STORE", "SS_STORE", "MERCHANT_STORE", "FIREBASE_SERVICE_ACCOUNT_KEY", "STRIPE_SECRET_KEY", "RESEND_API_KEY", "NEXT_PUBLIC_SITE_URL"]) delete process.env[k];

  // Fixed clock (Date only; timers stay real) and a fixed default number format.
  mock.timers.enable({ apis: ["Date"], now: F.FIXED_NOW });
  const toLocale = Number.prototype.toLocaleString;
  Number.prototype.toLocaleString = function (locales, options) { return toLocale.call(this, locales ?? "en-US", options); };

  // No network, ever.
  globalThis.fetch = async (url) => { throw new Error(`money-golden: network blocked (${String(url).slice(0, 80)})`); };

  const db = new FakeDb();
  db.seed(F.seedDocs());
  mock.module(at("lib/firebase-admin.js"), { namedExports: { adminDb: db, adminAuth: null } });

  standIn("lib/sinalite.js", {
    getProducts: async () => [],
    getProductDetails: async (id) => F.sinaliteDetails(id),
    getPrice: async (id, opts) => { stubs.calls.sinalitePrice += 1; return F.sinalitePrice(id, opts); },
    getShippingEstimate: async (items, info) => { stubs.calls.sinaliteShipping += 1; return F.sinaliteShipping(items, info); },
    placeOrder: async () => { throw new Error("money-golden: SinaLite placeOrder blocked"); },
  });
  standIn("lib/eshipper.js", {
    eshipperConfigured: async () => stubs.eshipperConfigured,
    resetEshipperToken: () => {},
    eshipperQuotes: async (request) => {
      stubs.calls.eshipperQuotes += 1;
      const a = F.eshipperAnswer(request);
      if (a.throws) throw new Error(a.throws);
      if (a.delayMs) await new Promise((r) => setTimeout(r, a.delayMs));
      return a.quotes;
    },
  });
  class SsApiError extends Error {}
  standIn("lib/ss-api.js", {
    SsApiError,
    ssImageUrl: (p) => (p ? `https://img.example.test/${p}` : ""),
    resetSsApiCache: () => {},
    ssStockProblemInfo: async (product, colorName, sizeQuantities) => { stubs.calls.ssStock += 1; return F.ssStock(product, colorName, sizeQuantities); },
    ssStockProblem: async (product, colorName, sizeQuantities) => F.ssStock(product, colorName, sizeQuantities)?.message || null,
  });
  const fakeStripe = {
    checkout: { sessions: { create: async (args) => {
      stubs.calls.stripeSessions.push(args);
      const n = stubs.calls.stripeSessions.length;
      return { id: `cs_test_golden_${n}`, url: `https://checkout.example.test/pay/${n}` };
    } } },
  };
  standIn("lib/stripe.js", { getStripeConfig: async () => ({ enabled: true, stripe: fakeStripe, mode: "test" }) }, fakeStripe);
  standIn("lib/emails.js", {
    STAFF_EMAIL: "support@example.test",
    sendOrderConfirmationEmail: async () => ({ ok: true }),
    sendEmailWithFallback: async () => ({ ok: true }),
  });
  standIn("lib/upload-store.js", { uploadSetup: async () => null });
  standIn("lib/upload-promote.js", { checkCartUploads: async () => ({ ok: true }), collectUploadRefs: () => [] });
  standIn("lib/upload-promote-server.js", { schedulePaidOrderUploads: () => {} });

  // next/server outside Next.js (lib/starting-prices.js uses after(); outside a request it is skipped).
  mock.module(at("node_modules/next/server.js"), { namedExports: { after: () => { throw new Error("not in a request"); }, NextResponse: Response } });

  const L = {};
  const load = async (key, rel) => { L[key] = await import(at(rel)); };
  for (const [key, rel] of Object.entries(MODULES)) await load(key, rel);
  loaded = { db, L, stubs, F };
  return loaded;
}

/** Every module the golden master calls into (key -> file). */
export const MODULES = {
  markup: "lib/markup-engine.js",
  customPrint: "lib/custom-print-pricing.js",
  customOptions: "lib/custom-product-options.js",
  decoration: "lib/decoration-pricing.js",
  ssCatalog: "lib/ss-catalog.js",
  apparel: "lib/apparel-pricing.js",
  orderProfit: "lib/order-profit.js",
  charge: "lib/charge-breakdown.js",
  shipRules: "lib/shipping-rules.js",
  zones: "lib/shipping-zones.js",
  fsa: "lib/local-fsa.js",
  boxes: "lib/shipping-boxes.js",
  freeShip: "lib/free-shipping-rules.js",
  promo: "lib/promo-validation.js",
  tax: "lib/tax.js",
  taxAdmin: "lib/tax-admin.js",
  taxReport: "lib/tax-report.js",
  splitter: "lib/order-splitter.js",
  stripeLines: "lib/checkout-stripe-lines.js",
  priceCheck: "lib/price-check.js",
  eshipShip: "lib/eshipper-shipments.js",
  rollLabels: "lib/roll-labels.js",
  catalog: "lib/sinalite-catalog.js",
  quote: "lib/price-quote.js",
  starting: "lib/starting-prices.js",
  checkoutPricing: "lib/checkout-pricing.js",
  shippingRates: "lib/shipping-rates.js",
  profitServer: "lib/order-profit-server.js",
  merchantFeed: "lib/merchant-feed.js",
  merchantFields: "lib/merchant-fields.js",
  recovery: "lib/recovery-offer.js",
  checkoutRoute: "app/api/checkout/route.js",
  shippingRoute: "app/api/shipping/route.js",
  priceRoute: "app/api/price/route.js",
};
