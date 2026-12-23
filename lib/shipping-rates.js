// Shipping rates for a cart (server only). Used by /api/shipping (to show the choices) and by
// /api/checkout (to charge the rate the customer picked, worked out again here, never taken from
// the browser). SinaLite rates come from its shipping estimate (read only); apparel in a SinaLite cart
// adds its own by-address shipping to each of them (lib/shipping-rules.js). Carts without SinaLite
// items (apparel / in-house print) get the admin shipping classes in the local delivery area, or live eShipper rates elsewhere.
import { getShippingEstimate } from "@/lib/sinalite";
import { adminDb } from "@/lib/firebase-admin";
import { normalizeCountryCode, normalizeStateCode, formatPostalCode } from "@/lib/location-data";
import { SINALITE_CART_APPAREL_FALLBACK_FLAT, SINALITE_CART_APPAREL_LOCAL_FLAT, SINALITE_CART_APPAREL_QUOTE_TIMEOUT_MS, cheapestOption, combineSinaliteWithApparel, mixedCartApparelSurcharge } from "@/lib/shipping-rules";
import { getShippingZones } from "@/lib/shipping-zones-store";
import {
  DEFAULT_SHIPPING_ZONES, activeClasses, apparelOptionFromToken, buildQuoteRequest, classShippingRates, isLocalDelivery, nextBusinessDayShipDate, packagesFingerprint,
  rateFromQuoteToken, ratesFromEshipperQuotes, signApparelQuoteToken, signQuoteToken,
} from "@/lib/shipping-zones";
import { cartPackages } from "@/lib/shipping-weights";
import { eshipperConfigured, eshipperQuotes } from "@/lib/eshipper";
import { STORE_ADDRESS, storeContactEmail } from "@/lib/store-address";
import { cachedQuotes, rememberQuotes } from "@/lib/shipping-guard";

const LIVE_RATES_UNAVAILABLE = "We couldn't get shipping rates right now. Please try again in a moment, or choose store pickup.";

// Key for signing live-rate quote tokens. None set: no tokens, and checkout asks eShipper again.
const quoteSecret = () => process.env.SHIPPING_QUOTE_SECRET || process.env.CRON_SECRET || "";

/**
 * { rates: [{ serviceName, classId?, classType, price, deliveryDays, apparelSurcharge?, apparelShipping?, apparelQuoteToken?, quoteToken? }] }
 * or { error, status }. opts.selectedRate (checkout only): the rate the customer picked, so a signed
 * live-rate quote can be honoured without asking eShipper again. opts.priced (checkout only): the
 * items come from priceCart, so each item's priceKind decides whether it ships as SinaLite print.
 * opts.apparelQuoteTimeoutMs (tests only): a shorter wait for the apparel's eShipper quote.
 */
export async function computeShippingRates(items, shippingAddress, opts = {}) {
  const rawZip = shippingAddress.ShipZip || shippingAddress.zip || "";
  const shipCountry = normalizeCountryCode(shippingAddress.ShipCountry || shippingAddress.country || "CA");
  const shipState = normalizeStateCode(shippingAddress.ShipState || shippingAddress.state || "ON", shipCountry);
  const shipZip = formatPostalCode(rawZip, shipCountry);

  if (!shipZip || shipZip.trim().length < 3) {
    return { error: "Please enter a valid postal or ZIP code to calculate shipping rates.", code: "shipping_postal_invalid", status: 400 };
  }

  console.log(`Calculating shipping estimate to ZIP: ${shipZip}, State: ${shipState}, Country: ${shipCountry}`);

  // Categorize cart items into SinaLite, In-House Custom Print, and Apparel
  const isApparelItem = (i) => Boolean(
    i.isApparel === true ||
    i.isApparel === "true" ||
    i.category === "apparel" ||
    i.categoryId === "apparel" ||
    i.apparelViews ||
    i.garmentViews ||
    i.selectedSizes ||
    Number(i.embroiderySetupFee) > 0 ||
    i.isEmbroidery
  );

  const isExplicitCustomItem = (i) => !isApparelItem(i) && Boolean(
    i.isCustom === true ||
    i.isCustom === "true" ||
    i.sidesPages ||
    i.customPrintSizes ||
    /[^0-9]/.test(String(i.productId || "").trim()) ||
    String(i.productId || "").trim().length > 7
  );

  // What kind each item is, from the server's records rather than the browser's flags (a SinaLite
  // item sent with apparel flags must still get SinaLite rates):
  //   - checkout (opts.priced): the kind priceCart priced it as;
  //   - the cart (/api/shipping): the stored product, looked up the same way priceCart does.
  // The browser's flags are only used when the product can't be looked up (no database here).
  const PRICE_KIND_TYPES = { print: "sinalite", "roll-label": "sinalite", custom: "custom_print", ss: "apparel", apparel: "apparel" };
  // products docs read here, handed to cartPackages so it doesn't read them a second time.
  const productDocs = new Map();
  const storedType = async (i) => {
    const id = String(i.productId ?? "").trim();
    if (/^ss-\d+$/.test(id)) return "apparel";
    if (!adminDb || !id || id.length > 100 || id.includes("/")) return null;
    try {
      const snap = await adminDb.collection("products").doc(id).get();
      if (snap.exists) {
        const d = snap.data() || {};
        productDocs.set(id, d);
        if (d.isApparel || d.apparelViews || d.garmentViews) return "apparel";
        return d.isCustom ? "custom_print" : "sinalite";
      }
      const apparel = await adminDb.collection("apparel_products").doc(id).get();
      if (apparel.exists) return "apparel";
    } catch (dbErr) {
      console.warn("Could not check product doc in shipping:", dbErr.message);
    }
    return null;
  };

  const categorizedItems = await Promise.all(items.map(async (i) => {
    const trusted = opts.priced ? PRICE_KIND_TYPES[i.priceKind] : await storedType(i);
    if (trusted) return { item: i, type: trusted };
    if (isApparelItem(i)) {
      return { item: i, type: "apparel" };
    }
    if (isExplicitCustomItem(i)) {
      return { item: i, type: "custom_print" };
    }
    if (adminDb && i.productId) {
      try {
        const docSnap = await adminDb.collection("products").doc(String(i.productId)).get();
        if (docSnap.exists) {
          const data = docSnap.data();
          if (data.isCustom) return { item: { ...i, isCustom: true }, type: "custom_print" };
          if (data.isApparel) return { item: { ...i, isApparel: true }, type: "apparel" };
        }
      } catch (dbErr) {
        console.warn("Could not check product doc in shipping:", dbErr.message);
      }
    }
    return { item: i, type: "sinalite" };
  }));

  const sinaliteItems = categorizedItems.filter(c => c.type === "sinalite").map(c => c.item);
  const customPrintItems = categorizedItems.filter(c => c.type === "custom_print").map(c => c.item);
  const apparelItems = categorizedItems.filter(c => c.type === "apparel").map(c => c.item);

  let ratesList = [];
  // SinaLite carts with apparel: the apparel's own shipping (lib/shipping-rules.js), looked up
  // alongside SinaLite's estimate.
  let apparelPending = null;

  // Case A: Cart contains at least ONE SinaLite product -> Fetch Live Rates from SinaLite API
  // (If mixed with custom/apparel, follow SinaLite shipping as requested; order will be split upon checkout)
  if (sinaliteItems.length > 0) {
    const printItemsFiltered = sinaliteItems.map(item => ({
      productId: parseInt(item.productId),
      options: item.selectedOptionMap || item.options || {}
    }));

    const shippingInfo = {
      ShipState: shipState,
      ShipCountry: shipCountry,
      ShipZip: shipZip
    };

    // The apparel in a SinaLite cart ships from the store: priced by address at the same time as
    // SinaLite is asked (never throws; see apparelAddonFor). SinaLite's own request is unchanged.
    apparelPending = apparelItems.length
      ? apparelAddonFor(apparelItems, shippingAddress, { shipZip, shipCountry, shipState }, opts.selectedRate, productDocs, opts.apparelQuoteTimeoutMs)
      : null;
    const estimate = await getShippingEstimate(printItemsFiltered, shippingInfo);

    if (estimate && Array.isArray(estimate.body)) {
      estimate.body.forEach((rateArr) => {
        if (Array.isArray(rateArr) && rateArr.length >= 3) {
          const [carrier, serviceName, price, deliveryDays] = rateArr;
          
          let cleanName = serviceName;
          if (carrier && serviceName && !serviceName.toLowerCase().startsWith(carrier.toLowerCase())) {
            cleanName = `${carrier} ${serviceName}`;
          }

          ratesList.push({
            serviceName: cleanName || serviceName || carrier || "Express Shipping",
            classType: "sinalite",
            price: parseFloat(price || 0),
            deliveryDays: deliveryDays ? deliveryDays.toString() : "3-5"
          });
        }
      });
    }

    if (ratesList.length === 0) {
      return { error: "We couldn't find shipping rates for this address. Please check the postal code.", code: "shipping_no_rates", status: 400 };
    }
  } else {
    // Case B: no SinaLite products (apparel and / or in-house print): the admin's shipping classes
    // for the local cities, live eShipper rates everywhere else (lib/shipping-zones.js).
    // Both charge by box: apparel packed by weight, in-house print 12 x 9 x 9 in boxes at 10 lb,
    // one per 1,000 printed pieces (5,000 business cards), lib/shipping-weights.js cartPackages.
    const zones = await getShippingZones();
    const packed = await cartPackages(apparelItems, customPrintItems, zones.boxLimitsKg, productDocs);
    if (isLocalDelivery({ country: shipCountry, province: shipState, city: shippingAddress.ShipCity || shippingAddress.city, zip: shipZip }, zones.localCities)) {
      // In-house print + apparel in one cart: the same small-apparel surcharge as before.
      return { rates: withMixedCartSurcharge(await localClassRates(customPrintItems, apparelItems, packed.count), customPrintItems, apparelItems) };
    }

    if (packed.tooMany) {
      return { error: "This order is too large to quote shipping online. Please contact us for a shipping quote, or choose store pickup.", code: "shipping_too_large", status: 400 };
    }
    const where = { zip: shipZip, country: shipCountry, province: shipState, fp: packagesFingerprint(packed.packages) };
    const secret = quoteSecret();

    // Checkout: a live rate the customer was shown recently (signed token, same address and parcels)
    // is accepted as it was, so the price can't move between the cart and payment.
    if (opts.selectedRate?.classType === "eshipper" && opts.selectedRate?.quoteToken) {
      const fromToken = rateFromQuoteToken(opts.selectedRate, where, secret);
      if (fromToken) return { rates: [fromToken] };
    }

    const live = await liveEshipperRates({ shippingAddress, shipCountry, shipState, where, packages: packed.packages, zones });
    if (live.error) return live;
    const quotes = live.quotes;
    ratesList = live.rates.map((r) => {
      const quoteToken = signQuoteToken({ serviceName: r.serviceName, classId: r.classId, price: r.price, deliveryDays: r.deliveryDays, zip: where.zip, country: where.country, province: where.province, fp: where.fp }, secret);
      return quoteToken ? { ...r, quoteToken } : r;
    });
    if (ratesList.length === 0) {
      console.error(`[shipping] eShipper returned no usable rates (${Array.isArray(quotes) ? quotes.length : 0} quotes).`);
      return { error: "We couldn't find a courier rate for this address. Please check the address, or contact us for a shipping quote.", code: "shipping_no_courier_rate", status: 400 };
    }
    return { rates: ratesList };
  }

  // SinaLite print + apparel in one cart: SinaLite's rates as quoted, each with the apparel's own
  // shipping added (one combined price; rate.apparelSurcharge is the apparel part, so the order
  // splitter gives it to the apparel order). Only SinaLite carts reach this point.
  if (!apparelPending) return { rates: ratesList };
  return { rates: combineSinaliteWithApparel(ratesList, await apparelPending) };
}

/**
 * Live eShipper rates for some parcels (unsigned, cheapest first: ratesFromEshipperQuotes), with
 * eShipper's answer cached for a few minutes (lib/shipping-guard.js). Returns { rates, quotes } or
 * { error, code, status } when eShipper isn't set up or can't be reached.
 *   where: { zip, country, province, fp } (fp: packagesFingerprint of the parcels)
 */
async function liveEshipperRates({ shippingAddress, shipCountry, shipState, where, packages, zones }) {
  const shipZip = where.zip;
  if (!(await eshipperConfigured())) {
    console.error("[shipping] eShipper credentials are not set; no live rates for apparel / in-house print.");
    return { error: LIVE_RATES_UNAVAILABLE, code: "shipping_live_unavailable", status: 503 };
  }
  const name = `${shippingAddress.ShipFName || ""} ${shippingAddress.ShipLName || ""}`.trim();
  const request = buildQuoteRequest({
    from: { ...STORE_ADDRESS, email: storeContactEmail() },
    to: {
      name,
      company: shippingAddress.ShipCompany || name,
      address1: shippingAddress.ShipAddr || shippingAddress.address || "",
      address2: shippingAddress.ShipAddr2 || "",
      city: shippingAddress.ShipCity || shippingAddress.city || "",
      province: shipState,
      country: shipCountry,
      zip: shipZip,
      phone: shippingAddress.ShipPhone || shippingAddress.phone || "",
      email: String(shippingAddress.ShipEmail || shippingAddress.email || "").trim() || storeContactEmail(),
    },
    packages,
    shipDate: nextBusinessDayShipDate(),
  });
  // The same parcels to the same place on the same ship date within a few minutes: eShipper's
  // last answer is reused (lib/shipping-guard.js) rather than asking again.
  const cacheKey = [where.zip, where.country, where.province, String(request.to.city).toLowerCase(), where.fp, request.scheduledShipDate].join("|");
  let quotes = cachedQuotes(cacheKey);
  if (!quotes) {
    try {
      quotes = await eshipperQuotes(request);
    } catch (e) {
      // Supplier details stay in the server log; the customer gets a plain message.
      console.error("[shipping] eShipper quote failed:", e.message);
      return { error: LIVE_RATES_UNAVAILABLE, code: "shipping_live_unavailable", status: 502 };
    }
    if (Array.isArray(quotes) && quotes.length) rememberQuotes(cacheKey, quotes);
  }
  const onSkip = (reason, q) => console.warn(`[shipping] eShipper quote left out (${reason}):`, JSON.stringify({
    serviceId: q?.serviceId, currency: q?.currency, totalCharge: q?.totalCharge, totalChargedAmount: q?.totalChargedAmount,
    baseCharge: q?.baseCharge, fuelSurcharge: q?.fuelSurcharge, surcharges: q?.surcharges, taxes: q?.taxes,
  }));
  return { rates: ratesFromEshipperQuotes(quotes, zones.markupPercent, onSkip), quotes };
}

/**
 * The apparel's shipping in a SinaLite cart (lib/shipping-rules.js), by delivery address:
 *   - local delivery area (the same test apparel-only carts use): a flat amount;
 *   - elsewhere: eShipper's cheapest live rate for the apparel parcels only (markup included),
 *     signed in its own apparel quote token so checkout charges the same without asking again;
 *   - eShipper can't price it (not set up, error, no usable rate, too many boxes, too slow): a
 *     flat fallback amount (also signed, so a later answer can't move the price at checkout).
 * Never throws and never blocks: SinaLite's rates must still be returned.
 * Returns { source, price, serviceName?, classId?, deliveryDays?, boxes?, token? }.
 */
async function apparelAddonFor(apparelItems, shippingAddress, { shipZip, shipCountry, shipState }, selectedRate, productDocs, timeoutMs) {
  const fallback = (why, extra = {}) => {
    if (why) console.warn(`[shipping] apparel in a SinaLite cart: flat fallback used (${why}).`);
    return { source: "fallback_flat", price: SINALITE_CART_APPAREL_FALLBACK_FLAT, ...extra };
  };
  // The local-area test comes first and can't be skipped by a later failure: a local address always
  // gets the local flat amount (Huuneh), never the out-of-area fallback. If the settings can't be
  // read at all, the default local cities are used.
  let zones;
  try {
    zones = await getShippingZones();
  } catch (e) {
    console.error("[shipping] apparel in a SinaLite cart: shipping settings unavailable, using defaults:", e?.message);
  }
  if (!zones || typeof zones !== "object") zones = { ...DEFAULT_SHIPPING_ZONES, boxLimitsKg: { ...DEFAULT_SHIPPING_ZONES.boxLimitsKg } };
  const city = shippingAddress.ShipCity || shippingAddress.city;
  if (isLocalDelivery({ country: shipCountry, province: shipState, city, zip: shipZip }, zones.localCities || DEFAULT_SHIPPING_ZONES.localCities)) {
    return { source: "local_flat", price: SINALITE_CART_APPAREL_LOCAL_FLAT };
  }
  const waitMs = Number(timeoutMs) > 0 ? Number(timeoutMs) : SINALITE_CART_APPAREL_QUOTE_TIMEOUT_MS;
  try {
    const packed = await cartPackages(apparelItems, [], zones.boxLimitsKg, productDocs);
    const where = { zip: shipZip, country: shipCountry, province: shipState, fp: packagesFingerprint(packed.packages) };
    const secret = quoteSecret();
    const signedFallback = (why) => {
      const opt = fallback(why, { boxes: packed.count || null });
      const token = signApparelQuoteToken({ ...opt, ...where }, secret);
      return token ? { ...opt, token } : opt;
    };

    // Checkout: the apparel price the cart showed (signed, same address and parcels) stands.
    if (selectedRate?.classType === "sinalite" && selectedRate?.apparelQuoteToken) {
      const fromToken = apparelOptionFromToken(selectedRate, where, secret);
      if (fromToken) return { ...fromToken, boxes: packed.count || null, token: selectedRate.apparelQuoteToken };
    }
    if (packed.tooMany) return signedFallback("too many boxes");

    let timer;
    const timedOut = new Promise((resolve) => { timer = setTimeout(() => resolve({ timedOut: true }), waitMs); });
    const live = await Promise.race([
      liveEshipperRates({ shippingAddress, shipCountry, shipState, where, packages: packed.packages, zones })
        .catch((e) => ({ error: e?.message || "error" })),
      timedOut,
    ]).finally(() => clearTimeout(timer));
    if (live.timedOut) return signedFallback("eShipper took too long");
    if (live.error) return signedFallback(live.code || "eShipper error");
    const opt = cheapestOption(live.rates);
    if (!opt || !(Number(opt.price) > 0)) return signedFallback("no usable eShipper rate");
    const priced = { source: "eshipper", price: opt.price, serviceName: opt.serviceName, classId: opt.classId, deliveryDays: opt.deliveryDays, boxes: packed.packages.length };
    const token = signApparelQuoteToken({ ...priced, ...where }, secret);
    return token ? { ...priced, token } : priced;
  } catch (e) {
    console.error("[shipping] apparel in a SinaLite cart could not be priced:", e?.message);
    return fallback("");
  }
}

/** Rates with the mixed print + apparel surcharge (lib/shipping-rules.js) added, when it applies. */
function withMixedCartSurcharge(rates, printItems, apparelItems) {
  const surcharge = mixedCartApparelSurcharge(printItems, apparelItems);
  if (!(surcharge > 0)) return rates;
  return rates.map((r) => ({
    ...r,
    price: parseFloat((parseFloat(r.price || 0) + surcharge).toFixed(2)),
    apparelSurcharge: surcharge,
  }));
}

/**
 * Local-area rates: the shipping classes saved in Admin → Settings (settings/customShipping for
 * in-house print, settings/apparelShipping for apparel; read only), worked out by
 * classShippingRates: base + per additional box × (boxes − 1). A failed read falls back to the
 * default classes, as it always has.
 */
async function localClassRates(customPrintItems, apparelItems, boxes) {
  const hasCustomPrint = customPrintItems.length > 0;
  const hasApparel = apparelItems.length > 0;
  let customClasses = [];
  let apparelClasses = [];
  if (adminDb) {
    const read = (id) => adminDb.collection("settings").doc(id).get()
      .then((snap) => (snap.exists ? activeClasses(snap.data()) : []))
      .catch((e) => {
        console.warn(`Error loading in-house shipping classes (${id}):`, e.message);
        return [];
      });
    [customClasses, apparelClasses] = await Promise.all([
      hasCustomPrint ? read("customShipping") : [],
      hasApparel ? read("apparelShipping") : [],
    ]);
  }
  return classShippingRates({ customClasses, apparelClasses, hasCustomPrint, hasApparel, boxes });
}
