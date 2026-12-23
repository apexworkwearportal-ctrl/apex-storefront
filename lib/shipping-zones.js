// Shipping for apparel and in-house print carts (SinaLite print carts keep SinaLite's own rates):
//   - for the cities in the local list (Ontario only), the store's own shipping classes from
//     Admin → Settings (Custom Products / Custom Apparel shipping classes);
//   - everywhere else, live eShipper rates: the cheapest and the fastest, plus our markup.
// Pure functions only (no database, no network; node:crypto for the quote tokens), shared by
// lib/shipping-rates.js, checkout, the admin settings route and tests/shipping-zones.test.mjs.
import crypto from "node:crypto";
import { DEFAULT_BOX_LIMITS_KG } from "./shipping-boxes.js";
import { isLocalPostalCode, normalizeCity } from "./local-fsa.js";

export const DEFAULT_LOCAL_CITIES = [
  "Acton", "Ajax", "Ancaster", "Aurora", "Ayr", "Baden", "Bolton", "Bowmanville", "Bradford", "Brampton",
  "Burlington", "Caledon", "Cambridge", "Campbellville", "Dundas", "East Gwillimbury", "East York", "Elmira",
  "Erin", "Etobicoke", "Fergus", "Georgetown", "Guelph", "Halton Hills", "Hamilton", "Toronto", "Vaughan",
  "Waterdown", "Whitby", "Whitchurch-Stouffville", "Woodbridge", "King City", "Kitchener", "Markham",
  "Unionville", "Milton", "Mississauga", "Newmarket", "North York", "Oakville", "Orangeville", "Oshawa",
  "Pickering", "Puslinch", "Richmond Hill", "Rockwood", "Scarborough", "St. Jacobs", "Stoney Creek", "Thornhill",
];

export const DEFAULT_SHIPPING_ZONES = {
  localCities: DEFAULT_LOCAL_CITIES,
  boxLimitsKg: { ...DEFAULT_BOX_LIMITS_KG },
  markupPercent: 10,
  // What one local delivery costs Apex (the courier), for the admin's order profit only. Customers
  // pay the shipping class price; this number is never shown to them.
  localCourierCost: 7,
};

const round2 = (n) => Math.round(n * 100) / 100;

// ── Cities ───────────────────────────────────────────────────────────────────────────────────
// normalizeCity lives in lib/local-fsa.js (so the admin page can use it without node:crypto).
export { normalizeCity };

/** True when `city` is one of `cities` (exact match after normalizeCity; no partial matches). */
export function cityInList(city, cities) {
  const want = normalizeCity(city);
  if (!want) return false;
  return (Array.isArray(cities) ? cities : []).some((c) => normalizeCity(c) === want);
}

/**
 * The local delivery area (shipping classes, not live rates): Canada, Ontario, and a postal code
 * whose first three characters (FSA) belong to a city in the local list (lib/local-fsa.js).
 * A local city name with a far-away postal code (e.g. "Toronto" with Windsor's N9A) is not local:
 * the postal code wins when the two disagree. The typed city only matters for rural FSAs (N0B,
 * L0R, ...), which must also name a local city listed for that FSA (see lib/local-fsa.js).
 */
export function isLocalDelivery({ country, province, city, zip }, cities) {
  return String(country || "").toUpperCase() === "CA" &&
    String(province || "").toUpperCase() === "ON" &&
    isLocalPostalCode(zip, cities, city);
}

// ── Local area: the admin's shipping classes ───────────────────────────────────────────────────
// Used when no classes are saved (or none is active) in settings/customShipping or
// settings/apparelShipping. The same defaults the store has always used.
export const DEFAULT_CUSTOM_PRINT_CLASSES = [
  { id: "std-custom-print", name: "Standard In-House Print Shipping", basePrice: 14.99, perItemPrice: 2.00, deliveryDays: "4-6 days", active: true },
  { id: "exp-custom-print", name: "Express In-House Print Shipping", basePrice: 24.99, perItemPrice: 3.50, deliveryDays: "2-3 days", active: true },
];
export const DEFAULT_APPAREL_CLASSES = [
  { id: "std-apparel", name: "Standard Apparel Shipping", basePrice: 9.99, perItemPrice: 1.50, deliveryDays: "5-7 days", active: true },
  { id: "exp-apparel", name: "Express Apparel Shipping", basePrice: 19.99, perItemPrice: 3.00, deliveryDays: "2-3 days", active: true },
];

/** The active classes in a saved settings document ({ classes: [...] }), or [] when there are none. */
export function activeClasses(doc) {
  const list = doc && Array.isArray(doc.classes) ? doc.classes : [];
  return list.filter((c) => c && typeof c === "object" && c.active !== false);
}

/**
 * Shipping-class rates for a local apparel / in-house print cart:
 *   - in-house print only → the custom print classes;
 *   - apparel only → the apparel classes;
 *   - both → the custom print classes when any is active, else the apparel classes;
 *   - none saved → the defaults above (the custom print ones when the cart has in-house print).
 * Price = base rate + per-additional-box rate (the class's perItemPrice field) × (boxes − 1).
 * boxes: how many boxes the cart ships in (lib/shipping-weights.js cartPackages), not pieces.
 * (totalQty is the old name for it, still read when boxes isn't given.) classType says which
 * settings the classes came from ("custom_print" or "apparel").
 */
export function classShippingRates({ customClasses = [], apparelClasses = [], hasCustomPrint = false, hasApparel = false, boxes, totalQty = 1 } = {}) {
  const custom = Array.isArray(customClasses) ? customClasses : [];
  const apparel = Array.isArray(apparelClasses) ? apparelClasses : [];
  let classes;
  let classType = hasCustomPrint ? "custom_print" : "apparel";
  if (hasCustomPrint && !hasApparel) {
    classes = custom;
  } else if (hasApparel && !hasCustomPrint) {
    classes = apparel;
  } else {
    classes = custom.length > 0 ? custom : apparel;
    classType = custom.length > 0 ? "custom_print" : "apparel";
  }
  if (classes.length === 0) {
    classType = hasCustomPrint ? "custom_print" : "apparel";
    classes = hasCustomPrint ? DEFAULT_CUSTOM_PRINT_CLASSES : DEFAULT_APPAREL_CLASSES;
  }
  const count = Math.max(1, parseInt(boxes ?? totalQty, 10) || 1);
  return classes.map((cls) => {
    const base = parseFloat(cls.basePrice || 0) || 0;
    const addl = parseFloat(cls.perItemPrice || 0) || 0; // per additional box
    const price = base + addl * Math.max(0, count - 1);
    return {
      serviceName: cls.name || "In-House Shipping",
      classId: cls.id || null,
      classType,
      price: parseFloat(price.toFixed(2)),
      deliveryDays: cls.deliveryDays || "3-5",
    };
  });
}

// ── Admin settings ─────────────────────────────────────────────────────────────────────────────
/**
 * Check settings from the admin. Returns { settings } or { error } (the first problem, in plain words).
 * `cities` may be an array or text with one city per line.
 */
export function cleanShippingZones(input = {}) {
  const v = input && typeof input === "object" ? input : {};
  const num = (x) => (typeof x === "number" ? x : typeof x === "string" && x.trim() !== "" ? Number(x) : NaN);

  const rawCities = Array.isArray(v.localCities) ? v.localCities : typeof v.localCities === "string" ? v.localCities.split(/\r?\n/) : null;
  if (!rawCities) return { error: "Enter the local cities, one per line." };
  const seen = new Set();
  const localCities = [];
  for (const raw of rawCities) {
    if (typeof raw !== "string") return { error: "Each city must be text." };
    const name = raw.replace(/\s+/g, " ").trim();
    if (!name) continue;
    if (name.length > 60) return { error: `"${name.slice(0, 30)}…" is too long for a city name.` };
    if (!/[a-z]/i.test(name) || /[<>{}]/.test(name)) return { error: `"${name}" doesn't look like a city name.` };
    const key = normalizeCity(name);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    localCities.push(name);
  }
  if (localCities.length > 300) return { error: "That's too many cities (300 at most)." };

  const limits = v.boxLimitsKg && typeof v.boxLimitsKg === "object" ? v.boxLimitsKg : {};
  const small = num(limits.small);
  const medium = num(limits.medium);
  const large = num(limits.large);
  for (const [label, x] of [["Small", small], ["Medium", medium], ["Large", large]]) {
    if (!Number.isFinite(x) || x <= 0 || x > 70) return { error: `${label} box weight limit must be more than 0 and at most 70 kg.` };
  }
  if (!(small < medium && medium < large)) return { error: "Box weight limits must go up: small < medium < large." };

  const markupPercent = num(v.markupPercent);
  if (!Number.isFinite(markupPercent) || markupPercent < 0 || markupPercent > 100) return { error: "Markup must be between 0% and 100%." };

  // Optional (older saved settings don't have it): the default is used when it's left out.
  const courierRaw = v.localCourierCost === undefined || v.localCourierCost === null || v.localCourierCost === "" ? DEFAULT_SHIPPING_ZONES.localCourierCost : num(v.localCourierCost);
  if (!Number.isFinite(courierRaw) || courierRaw < 0 || courierRaw > 500) return { error: "Local courier cost must be between $0 and $500." };

  return {
    settings: {
      localCities,
      boxLimitsKg: { small: round2(small), medium: round2(medium), large: round2(large) },
      markupPercent: round2(markupPercent),
      localCourierCost: round2(courierRaw),
    },
  };
}

/** Saved settings with the defaults filled in (anything unreadable falls back to the defaults). */
export function withZoneDefaults(stored) {
  if (!stored || typeof stored !== "object") return { ...DEFAULT_SHIPPING_ZONES, boxLimitsKg: { ...DEFAULT_SHIPPING_ZONES.boxLimitsKg } };
  const r = cleanShippingZones({ ...DEFAULT_SHIPPING_ZONES, ...stored, boxLimitsKg: { ...DEFAULT_SHIPPING_ZONES.boxLimitsKg, ...(stored.boxLimitsKg || {}) } });
  return r.settings || { ...DEFAULT_SHIPPING_ZONES, boxLimitsKg: { ...DEFAULT_SHIPPING_ZONES.boxLimitsKg } };
}

// ── eShipper request pieces ────────────────────────────────────────────────────────────────────
/** Phone in the form eShipper takes (+14165550852), or "" when it isn't a usable number. */
export function normalizePhone(value) {
  const raw = String(value || "").trim();
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 10) return `+1${digits}`;
  if (digits.length === 11 && digits.startsWith("1")) return `+${digits}`;
  if (raw.startsWith("+") && digits.length >= 8 && digits.length <= 15) return `+${digits}`;
  return "";
}

/** Text of at least `min` characters (eShipper wants 3+ for names), else the fallback. */
export function atLeast(value, min, fallback, max = 100) {
  const s = String(value || "").replace(/\s+/g, " ").trim().slice(0, max);
  return s.length >= min ? s : fallback;
}

/** "yyyy-MM-dd 10:00" for the next business day (Mon–Fri) in Toronto. */
export function nextBusinessDayShipDate(now = new Date()) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto", year: "numeric", month: "2-digit", day: "2-digit" })
    .formatToParts(now).map((p) => [p.type, p.value]));
  const d = new Date(Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day)));
  do d.setUTCDate(d.getUTCDate() + 1); while (d.getUTCDay() === 0 || d.getUTCDay() === 6);
  return `${d.toISOString().slice(0, 10)} 10:00`;
}

/** Normalised postal / ZIP code for comparing: upper case, letters and digits only. */
export const zipKey = (zip) => String(zip || "").toUpperCase().replace(/[^A-Z0-9]/g, "");

/**
 * The QuoteRequest body for POST /api/v2/quote.
 * from: STORE_ADDRESS-like { name, address1, address2, city, province, country, postalCode, phone, email }
 * to:   { name, company, address1, address2, city, province, country, zip, phone, email }
 * packages: from lib/shipping-weights.js cartPackages (lib/shipping-boxes.js).
 */
export function buildQuoteRequest({ from, to, packages, shipDate }) {
  const fromPhone = normalizePhone(from.phone);
  const toName = atLeast(to.name, 3, "Customer");
  return {
    scheduledShipDate: shipDate,
    from: {
      attention: atLeast(from.name, 3, "Shipping"),
      company: atLeast(from.name, 3, "Shipping", 200),
      address1: atLeast(from.address1, 3, "Unknown", 200),
      ...(from.address2 ? { address2: String(from.address2).slice(0, 200) } : {}),
      city: from.city,
      province: `${from.country}-${from.province}`,
      country: from.country,
      zip: from.postalCode,
      email: from.email,
      phone: fromPhone,
      residential: false,
    },
    to: {
      attention: toName,
      company: atLeast(to.company, 3, toName, 200),
      address1: atLeast(to.address1, 3, "Unknown", 200),
      ...(to.address2 ? { address2: String(to.address2).slice(0, 200) } : {}),
      city: String(to.city || "").trim().slice(0, 100),
      province: `${to.country}-${to.province}`,
      country: to.country,
      zip: to.zip,
      email: to.email,
      // eShipper needs a phone; without a usable one the store's number is sent (quote only).
      phone: normalizePhone(to.phone) || fromPhone,
      residential: true,
    },
    packagingUnit: "Metric",
    packages: {
      type: "PACKAGE",
      packages: packages.map((p, i) => ({
        length: p.lengthCm,
        width: p.widthCm,
        height: p.heightCm,
        weight: p.weightKg,
        description: `Box ${i + 1}`,
      })),
    },
  };
}

// ── eShipper answer → our rates ────────────────────────────────────────────────────────────────
const money = (x) => {
  const n = typeof x === "number" ? x : parseFloat(x);
  return Number.isFinite(n) ? n : NaN;
};

const sumAmounts = (list) => (Array.isArray(list) ? list : []).reduce((a, t) => a + (Number.isFinite(money(t?.amount)) ? money(t.amount) : 0), 0);
const near = (a, b) => Math.abs(a - b) <= 0.02;

/**
 * eShipper's charge before tax (our checkout adds HST itself), or NaN when the quote doesn't add up.
 * The spec doesn't say for sure whether totalCharge includes the listed taxes, so it is checked
 * against the other amounts in the quote rather than assumed:
 *   - with a breakdown (baseCharge + fuelSurcharge + surcharges[].amount): totalCharge equal to the
 *     parts means it is before tax; equal to parts + taxes means the taxes come off; anything else
 *     is unusable;
 *   - no breakdown, but totalChargedAmount: equal to totalCharge + taxes means totalCharge is before
 *     tax; equal to totalCharge means it includes the taxes; anything else is unusable;
 *   - nothing to check against: fine when no taxes are listed; otherwise unusable (we can't tell,
 *     and must not under-charge by the tax).
 */
export function preTaxCharge(quote) {
  const total = money(quote?.totalCharge);
  if (!Number.isFinite(total)) return NaN;
  const taxes = sumAmounts(quote?.taxes);
  const base = money(quote?.baseCharge);
  if (Number.isFinite(base)) {
    const fuel = money(quote?.fuelSurcharge);
    const parts = base + (Number.isFinite(fuel) ? fuel : 0) + sumAmounts(quote?.surcharges);
    if (near(total, parts)) return round2(total);
    if (taxes > 0 && near(total, parts + taxes)) return round2(total - taxes);
    return NaN;
  }
  if (!(taxes > 0)) return round2(total);
  const charged = money(quote?.totalChargedAmount);
  if (Number.isFinite(charged)) {
    if (near(charged, total + taxes)) return round2(total);
    if (near(charged, total)) return round2(total - taxes);
  }
  return NaN;
}

/** "Purolator Ground" from carrier "Purolator" and service "Ground" (no "Purolator Purolator Ground"). */
export function serviceDisplayName(carrierName, serviceName) {
  const carrier = String(carrierName || "").trim();
  const service = String(serviceName || "").trim();
  if (!carrier) return service || "Courier";
  if (!service) return carrier;
  return service.toLowerCase().startsWith(carrier.toLowerCase()) ? service : `${carrier} ${service}`;
}

// lang "fr-CA" is for display on the Quebec French site only: the English text is what is saved on
// rates, quote tokens and orders (default "en", unchanged).
export function transitText(days, lang = "en") {
  const n = parseInt(days, 10);
  const fr = /^fr/i.test(String(lang || ""));
  if (!Number.isFinite(n) || n <= 0) return fr ? "Délai de livraison variable" : "Transit time varies";
  if (fr) return n === 1 ? "1 jour ouvrable" : `${n} jours ouvrables`;
  return n === 1 ? "1 business day" : `${n} business days`;
}

/**
 * A rate's saved deliveryDays text for display in the given language: "3 business days" →
 * "3 jours ouvrables", "4-6 days" → "4-6 jours", bare "3-5" (SinaLite) → "3-5 jours ouvrables",
 * "Transit time varies" → "Délai de livraison variable". English, or text it doesn't know (typed
 * in Admin → Settings), comes back unchanged.
 */
export function deliveryDaysDisplay(text, lang = "en") {
  const s = String(text ?? "").trim();
  if (!/^fr/i.test(String(lang || "")) || !s) return s;
  if (/^transit time varies$/i.test(s)) return transitText(0, lang);
  let m = s.match(/^(\d+)\s*business\s*days?$/i);
  if (m) return transitText(m[1], lang);
  m = s.match(/^(\d+)\s*[-–]\s*(\d+)(?:\s*(business)?\s*days?)?$/i);
  if (m) return `${m[1]}-${m[2]} ${m[3] || !/day/i.test(s) ? "jours ouvrables" : "jours"}`;
  m = s.match(/^(\d+)\s*days?$/i);
  if (m) return `${m[1]} ${Number(m[1]) === 1 ? "jour" : "jours"}`;
  if (/^\d+$/.test(s)) return transitText(s, lang);
  if (/^next business day$/i.test(s)) return "Le jour ouvrable suivant";
  return s;
}

/**
 * eShipper quotes → our rate choices: the cheapest and the fastest (fewest transit days; a tie
 * goes to the cheaper). Only one when they're the same quote. Price = pre-tax charge × (1 + markup).
 * Quotes in a currency other than CAD (we charge in CAD and don't convert), and quotes whose
 * charges don't add up, are left out; onSkip(reason, quote) is told about each (server log).
 */
export function ratesFromEshipperQuotes(quotes, markupPercent = DEFAULT_SHIPPING_ZONES.markupPercent, onSkip = () => {}) {
  const factor = 1 + (Number(markupPercent) || 0) / 100;
  const list = (Array.isArray(quotes) ? quotes : [])
    .filter((q) => {
      const currency = q?.currency == null ? "" : String(q.currency).trim().toUpperCase();
      if (currency && currency !== "CAD") {
        onSkip(`quote in ${currency.slice(0, 10)}, not CAD`, q);
        return false;
      }
      if (q && Number.isFinite(money(q.totalCharge)) && !Number.isFinite(preTaxCharge(q))) {
        onSkip("charges don't add up (tax treatment unclear)", q);
      }
      return true;
    })
    .map((q, i) => {
      const cost = preTaxCharge(q);
      const days = parseInt(q?.transitDays, 10);
      return {
        i,
        cost,
        days: Number.isFinite(days) && days > 0 ? days : Infinity,
        serviceId: q?.serviceId != null ? String(q.serviceId).replace(/[^A-Za-z0-9_-]/g, "").slice(0, 40) : "",
        serviceName: serviceDisplayName(q?.carrierName, q?.serviceName).slice(0, 100),
        transitDays: q?.transitDays,
      };
    })
    .filter((q) => Number.isFinite(q.cost) && q.cost > 0 && q.serviceId);
  if (!list.length) return [];
  const cheapest = [...list].sort((a, b) => a.cost - b.cost || a.days - b.days || a.i - b.i)[0];
  const fastest = [...list].sort((a, b) => a.days - b.days || a.cost - b.cost || a.i - b.i)[0];
  const picks = fastest === cheapest ? [cheapest] : [cheapest, fastest];
  return picks.map((q) => ({
    serviceName: q.serviceName,
    classId: `eshipper-${q.serviceId}`,
    classType: "eshipper",
    price: round2(q.cost * factor),
    deliveryDays: transitText(q.transitDays),
  }));
}

// ── Quote tokens (checkout accepts a live rate the customer saw, for a while) ─────────────────
/** Short fingerprint of the parcels (sizes and weights, in order). */
export function packagesFingerprint(packages) {
  const text = (Array.isArray(packages) ? packages : []).map((p) => `${p.lengthCm}x${p.widthCm}x${p.heightCm}@${p.weightKg}`).join("|");
  return crypto.createHash("sha256").update(text).digest("base64url").slice(0, 22);
}

const b64 = (s) => Buffer.from(s, "utf8").toString("base64url");
const sign = (body, secret) => crypto.createHmac("sha256", secret).update(body).digest("base64url");

export const QUOTE_TOKEN_TTL_MS = 60 * 60 * 1000;

/** Signed token for one live rate: { serviceName, classId, price, deliveryDays, zip, country, province, fp }. */
export function signQuoteToken(payload, secret, now = Date.now()) {
  if (!secret) return null;
  const body = b64(JSON.stringify({ ...payload, zip: zipKey(payload.zip), exp: now + QUOTE_TOKEN_TTL_MS }));
  return `${body}.${sign(body, secret)}`;
}

/** The token's payload when the signature is right and it hasn't expired, else null. */
export function verifyQuoteToken(token, secret, now = Date.now()) {
  if (!secret || typeof token !== "string" || token.length > 2000) return null;
  const [body, sig, extra] = token.split(".");
  if (!body || !sig || extra !== undefined) return null;
  const want = Buffer.from(sign(body, secret));
  const got = Buffer.from(sig);
  if (want.length !== got.length || !crypto.timingSafeEqual(want, got)) return null;
  let payload;
  try {
    payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
  } catch {
    return null;
  }
  if (!payload || typeof payload !== "object" || !(Number(payload.exp) > now)) return null;
  return payload;
}

/**
 * The rate a verified token stands for, when it is for this exact rate, address and parcels; else null.
 * `selected` is the rate the browser sent back ({ serviceName, classId, price, quoteToken }).
 */
export function rateFromQuoteToken(selected, { zip, country, province, fp }, secret, now = Date.now()) {
  const p = verifyQuoteToken(selected?.quoteToken, secret, now);
  // Only this kind of token (a SinaLite cart's apparel token, kind "apparel_addon", is not a rate).
  if (!p || p.kind) return null;
  const price = Number(p.price);
  if (
    p.serviceName !== selected.serviceName ||
    p.classId !== (selected.classId || null) ||
    !Number.isFinite(price) || Math.abs(price - Number(selected.price)) > 0.001 ||
    p.zip !== zipKey(zip) || p.country !== country || p.province !== province || p.fp !== fp
  ) return null;
  return { serviceName: p.serviceName, classId: p.classId, classType: "eshipper", price: round2(price), deliveryDays: String(p.deliveryDays || "") };
}

// ── SinaLite print + apparel carts: the apparel's own quote token ─────────────────────────────
// The apparel's shipping in a SinaLite cart (lib/shipping-rules.js) is signed too, so checkout
// charges what the cart showed without asking eShipper again. kind keeps it apart from rate tokens.
const APPAREL_TOKEN_SOURCES = ["eshipper", "fallback_flat"];

/** Signed token for the apparel's shipping: { source, serviceName, classId, price, deliveryDays, zip, country, province, fp }. */
export function signApparelQuoteToken({ source, serviceName, classId, price, deliveryDays, zip, country, province, fp }, secret, now = Date.now()) {
  if (!APPAREL_TOKEN_SOURCES.includes(source)) return null;
  return signQuoteToken({ kind: "apparel_addon", source, serviceName: serviceName || null, classId: classId || null, price, deliveryDays: deliveryDays || "", zip, country, province, fp }, secret, now);
}

/**
 * The apparel shipping a verified apparel token stands for, when it is for this amount
 * (selected.apparelSurcharge), address and parcels; else null. selected: the SinaLite rate the
 * browser sent back ({ apparelSurcharge, apparelQuoteToken }).
 */
export function apparelOptionFromToken(selected, { zip, country, province, fp }, secret, now = Date.now()) {
  const p = verifyQuoteToken(selected?.apparelQuoteToken, secret, now);
  if (!p || p.kind !== "apparel_addon" || !APPAREL_TOKEN_SOURCES.includes(p.source)) return null;
  const price = Number(p.price);
  if (
    !Number.isFinite(price) || !(price > 0) || Math.abs(price - Number(selected.apparelSurcharge)) > 0.001 ||
    p.zip !== zipKey(zip) || p.country !== country || p.province !== province || p.fp !== fp
  ) return null;
  return { source: p.source, serviceName: p.serviceName || null, classId: p.classId || null, price: round2(price), deliveryDays: String(p.deliveryDays || "") };
}
