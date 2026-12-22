// Canadian sales tax, worked out per province (owner decision 2026-12-20: Apex is registered for
// GST/HST, BC PST, Manitoba RST, Quebec QST and Saskatchewan PST, and collects every tax from day one).
//
// Pure functions, no database and no "@/..." imports, so the server checkout, the cart (browser)
// and the tests all use exactly the same maths.
//
// Rules:
//   - The province is the shipping address province; store pickup (Mississauga) is Ontario.
//   - Unknown / missing province, or a destination outside Canada: no tax is guessed and the
//     checkout is refused (taxForOrder returns ok: false with a customer message).
//   - Taxable base = products after discount + shipping (shipping is taxed at the same rates).
//   - Integer cents only. Rates are integers per 100000 (5000 = 5%, 9975 = 9.975%, 13000 = 13%).
//     Each tax line = round-half-up(base × rate / 100000) on its own; QST is on the pre-tax price,
//     never on the GST. HST lines also keep their federal 5% part (worked out the same way) and
//     the provincial part = HST amount − federal part, so the two always add up exactly.
//   - Each province's own tax (PST / RST / QST) can be switched off in settings ("collect"); then
//     only the 5% GST is charged there. HST provinces have no switch (HST is one registration).

export const TAX_BREAKDOWN_VERSION = 1;
/** Date of the rate table below; saved on every order (taxBreakdown.ratesVersion). */
export const TAX_RATES_VERSION = "2026-12-20";
export const RATE_SCALE = 100000; // rates are integers per 100000
export const GST_RATE = 5000; // 5% federal GST (also the federal part of every HST)

/**
 * The code default: complete and correct on its own (the site works with no settings document).
 *   kind "gst"  : GST only                       (AB, NT, NU, YT)
 *   kind "gst+" : GST + a provincial tax          (BC PST, MB RST, QC QST, SK PST)
 *   kind "hst"  : one combined HST (federal 5% + provincial rest)   (NB, NL, NS, ON, PE)
 */
export const DEFAULT_PROVINCE_TAX = Object.freeze({
  AB: Object.freeze({ name: "Alberta", kind: "gst" }),
  BC: Object.freeze({ name: "British Columbia", kind: "gst+", provincialCode: "PST", provincialRate: 7000 }),
  MB: Object.freeze({ name: "Manitoba", kind: "gst+", provincialCode: "RST", provincialRate: 7000 }),
  NB: Object.freeze({ name: "New Brunswick", kind: "hst", hstRate: 15000 }),
  NL: Object.freeze({ name: "Newfoundland and Labrador", kind: "hst", hstRate: 15000 }),
  NT: Object.freeze({ name: "Northwest Territories", kind: "gst" }),
  NS: Object.freeze({ name: "Nova Scotia", kind: "hst", hstRate: 14000 }),
  NU: Object.freeze({ name: "Nunavut", kind: "gst" }),
  ON: Object.freeze({ name: "Ontario", kind: "hst", hstRate: 13000 }),
  PE: Object.freeze({ name: "Prince Edward Island", kind: "hst", hstRate: 15000 }),
  QC: Object.freeze({ name: "Quebec", kind: "gst+", provincialCode: "QST", provincialRate: 9975 }),
  SK: Object.freeze({ name: "Saskatchewan", kind: "gst+", provincialCode: "PST", provincialRate: 6000 }),
  YT: Object.freeze({ name: "Yukon", kind: "gst" }),
});

export const PROVINCE_CODES = Object.freeze(Object.keys(DEFAULT_PROVINCE_TAX));

/** Where store pickup happens (Mississauga, Ontario). */
export const PICKUP_PROVINCE = "ON";

export const TAX_MESSAGES = Object.freeze({
  province: "Please choose your province or territory in the shipping address so we can work out the right sales tax.",
  country: "We currently ship within Canada only. Please enter a Canadian shipping address or choose store pickup.",
  postal: "Please enter a valid Canadian postal code (for example M5V 1A1) so we can work out the right sales tax.",
  postalProvince: "The postal code does not match the province you chose. Please check both so we can charge the right sales tax. If they are correct, please contact us.",
  settings: "We could not work out the sales tax for this order. Please try again shortly or contact us.",
});

// ---------------------------------------------------------------------------------------------
// French display names (Quebec French site). Display only: codes, labels and provinceName saved
// on orders stay English. Every lang parameter defaults to "en", so admin and existing callers
// are unchanged. The customer messages above are translated in lib/i18n/messages/errors.*
// (codes tax_province, tax_country, tax_postal, tax_postal_province, tax_amounts).

/** French tax codes: GST → TPS, HST → TVH, QST → TVQ, PST → TVP, Manitoba RST → TVD. */
export const TAX_CODES_FR = Object.freeze({ GST: "TPS", HST: "TVH", QST: "TVQ", PST: "TVP", RST: "TVD" });

export const PROVINCE_NAMES_FR = Object.freeze({
  AB: "Alberta",
  BC: "Colombie-Britannique",
  MB: "Manitoba",
  NB: "Nouveau-Brunswick",
  NL: "Terre-Neuve-et-Labrador",
  NT: "Territoires du Nord-Ouest",
  NS: "Nouvelle-Écosse",
  NU: "Nunavut",
  ON: "Ontario",
  PE: "Île-du-Prince-Édouard",
  QC: "Québec",
  SK: "Saskatchewan",
  YT: "Yukon",
});

const isFrench = (lang) => /^fr/i.test(String(lang || ""));

/** "GST" / "TPS" for a tax code in the given language. Unknown codes come back unchanged. */
export function taxCodeName(code, lang = "en") {
  if (!isFrench(lang)) return code;
  return TAX_CODES_FR[code] || code;
}

/** A province's display name: "Quebec" (en) or "Québec" (fr-CA). Falls back to the given name. */
export function provinceDisplayName(code, lang = "en", fallbackName = "") {
  if (isFrench(lang) && PROVINCE_NAMES_FR[code]) return PROVINCE_NAMES_FR[code];
  return DEFAULT_PROVINCE_TAX[code]?.name || fallbackName || code || "";
}

/** A tax line's short label: "QST 9.975%" (en, the saved label) or "TVQ 9.975%" (fr-CA). */
export function taxLineLabel(line, lang = "en") {
  const label = String(line?.label || "");
  if (!isFrench(lang) || !line?.code) return label;
  const fr = taxCodeName(line.code, lang);
  if (label.startsWith(line.code)) return fr + label.slice(line.code.length);
  return label || fr;
}

// ---------------------------------------------------------------------------------------------
// Names and codes

const plain = (s) => String(s ?? "")
  .normalize("NFD").replace(/[\u0300-\u036f]/g, "") // é → e
  .toLowerCase()
  .replace(/[^a-z]+/g, " ")
  .trim();

const PROVINCE_ALIASES = (() => {
  const map = new Map();
  const add = (code, ...names) => names.forEach((n) => map.set(plain(n), code));
  for (const code of PROVINCE_CODES) add(code, code, DEFAULT_PROVINCE_TAX[code].name);
  add("BC", "B C", "Colombie Britannique");
  add("NB", "Nouveau Brunswick");
  add("NL", "Newfoundland", "Labrador", "Newfoundland & Labrador", "NF", "NFLD", "Terre Neuve et Labrador", "Terre Neuve");
  add("NS", "Nouvelle Ecosse");
  add("NT", "NWT", "Northwest Territory", "North West Territories", "Territoires du Nord Ouest");
  add("ON", "Ont");
  add("PE", "PEI", "P E I", "Prince Edward Isl", "Ile du Prince Edouard");
  add("QC", "Que", "PQ", "Quebec", "Province de Quebec", "Province of Quebec");
  add("SK", "Sask");
  add("YT", "Yukon Territory", "YK", "Yukon Territories");
  return map;
})();

/** "Ontario", "on", "Québec", "Yukon Territory" … → "ON", "QC", "YT"; null when not a province. */
export function normalizeProvince(value) {
  const key = plain(value);
  if (!key) return null;
  return PROVINCE_ALIASES.get(key) || PROVINCE_ALIASES.get(key.replace(/^(province|territory) of /, "")) || null;
}

/** "CA" for Canada (any common spelling); "" when empty; otherwise the upper-cased value (not Canada). */
export function normalizeCountry(value) {
  const key = plain(value);
  if (!key) return "";
  if (["ca", "can", "canada"].includes(key)) return "CA";
  return String(value).trim().toUpperCase();
}

/**
 * The province(s) a Canadian postal code belongs to, from its first letter (Canada Post's
 * regions). X is shared by the Northwest Territories and Nunavut (both GST only).
 */
export const POSTAL_PREFIX_PROVINCES = Object.freeze({
  A: ["NL"], B: ["NS"], C: ["PE"], E: ["NB"], G: ["QC"], H: ["QC"], J: ["QC"],
  K: ["ON"], L: ["ON"], M: ["ON"], N: ["ON"], P: ["ON"], R: ["MB"], S: ["SK"], T: ["AB"],
  V: ["BC"], X: ["NT", "NU"], Y: ["YT"],
});

/** "m5v 1a1" → "M5V1A1" when it looks like a Canadian postal code (A1A 1A1), else null. */
export function normalizePostalCode(value) {
  const p = String(value ?? "").toUpperCase().replace(/[\s-]+/g, "");
  return /^[ABCEGHJ-NPRSTVXY]\d[ABCEGHJ-NPRSTV-Z]\d[ABCEGHJ-NPRSTV-Z]\d$/.test(p) ? p : null;
}

/** The provinces a postal code can be in ([] when it is not a Canadian postal code). */
export function provincesForPostalCode(value) {
  const p = normalizePostalCode(value);
  return p ? [...POSTAL_PREFIX_PROVINCES[p[0]]] : [];
}

// ---------------------------------------------------------------------------------------------
// Settings (code default + optional override from settings/tax)

const validRate = (r, max = 30000) => Number.isInteger(r) && r >= 0 && r <= max;

/**
 * The effective tax settings: the code default, with an optional override document applied.
 * Override shape (all optional, anything invalid is ignored):
 *   { gstRate: 5000, ratesVersion: "…", provinces: { BC: { collect: false, rate: 7000 }, ON: { rate: 13000 } } }
 *   - collect: only for GST + provincial tax provinces (BC, MB, QC, SK); false = GST only there.
 *   - rate: the provincial rate (gst+) or the HST rate (hst), integer per 100000.
 */
export function resolveTaxSettings(override = null) {
  const o = override && typeof override === "object" ? override : {};
  const gstRate = validRate(o.gstRate, 20000) ? o.gstRate : GST_RATE;
  const provinces = {};
  for (const code of PROVINCE_CODES) {
    const d = DEFAULT_PROVINCE_TAX[code];
    const po = o.provinces && typeof o.provinces === "object" && o.provinces[code] && typeof o.provinces[code] === "object" ? o.provinces[code] : {};
    const p = { code, name: d.name, kind: d.kind };
    if (d.kind === "gst+") {
      p.provincialCode = d.provincialCode;
      p.provincialRate = validRate(po.rate) ? po.rate : d.provincialRate;
      p.collectProvincial = po.collect === false ? false : true;
    } else if (d.kind === "hst") {
      // HST always includes the federal GST part.
      p.hstRate = validRate(po.rate) && po.rate >= gstRate ? po.rate : d.hstRate;
    }
    provinces[code] = p;
  }
  const ratesVersion = typeof o.ratesVersion === "string" && o.ratesVersion.trim()
    ? o.ratesVersion.trim().slice(0, 40)
    : (override ? `${TAX_RATES_VERSION}+settings` : TAX_RATES_VERSION);
  return { version: TAX_BREAKDOWN_VERSION, ratesVersion, gstRate, provinces };
}

export const DEFAULT_TAX_SETTINGS = resolveTaxSettings(null);

// ---------------------------------------------------------------------------------------------
// Maths

/** 9975 → 9.975, 13000 → 13 */
export const ratePercent = (rate) => Number((rate / 1000).toFixed(3));
const pctText = (rate) => `${ratePercent(rate)}%`;

/** round-half-up(cents × rate / 100000), integers only (BigInt, so no float error on any size). */
export function taxCents(baseCents, rate) {
  if (!Number.isInteger(baseCents) || baseCents <= 0 || !Number.isInteger(rate) || rate <= 0) return 0;
  const n = BigInt(baseCents) * BigInt(rate);
  const d = BigInt(RATE_SCALE);
  return Number((n * 2n + d) / (2n * d));
}

/** Dollars (number or "12.34") → integer cents. */
export const toCents = (v) => {
  const n = typeof v === "number" ? v : parseFloat(v);
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
};
/** Integer cents → dollars as a number with 2 decimals. */
export const fromCents = (c) => Number((c / 100).toFixed(2));

/**
 * Share `total` cents by `weights` with the largest-remainder method: every share is
 * floor(total × w / sum), and the cents left over go to the largest remainders (earlier part
 * first on a tie). The shares always add up to `total` exactly.
 */
export function allocateCents(total, weights) {
  const n = weights.length;
  if (!n) return [];
  const w = weights.map((x) => (Number.isFinite(x) && x > 0 ? Math.round(x) : 0));
  const sum = w.reduce((a, b) => a + b, 0);
  if (sum === 0) return w.map((_, i) => (i === 0 ? total : 0));
  const T = BigInt(total);
  const S = BigInt(sum);
  const shares = w.map((x) => {
    const q = T * BigInt(x);
    return { floor: Number(q / S), rem: q % S };
  });
  let left = total - shares.reduce((a, s) => a + s.floor, 0);
  const order = shares.map((s, i) => i).sort((a, b) => (shares[b].rem > shares[a].rem ? 1 : shares[b].rem < shares[a].rem ? -1 : a - b));
  const out = shares.map((s) => s.floor);
  for (let k = 0; left > 0; k = (k + 1) % n, left--) out[order[k]] += 1;
  return out;
}

// ---------------------------------------------------------------------------------------------
// Tax lines

/** The tax lines (no amounts) that apply in a province, from the effective settings. */
export function taxLinesFor(provinceCode, settings = DEFAULT_TAX_SETTINGS) {
  const p = settings?.provinces?.[provinceCode];
  if (!p) return null;
  const gst = settings.gstRate;
  if (p.kind === "hst") {
    return [{ code: "HST", label: `HST ${pctText(p.hstRate)}`, ratePercent: ratePercent(p.hstRate), rate: p.hstRate, jurisdiction: "combined" }];
  }
  const lines = [{ code: "GST", label: `GST ${pctText(gst)}`, ratePercent: ratePercent(gst), rate: gst, jurisdiction: "federal" }];
  if (p.kind === "gst+" && p.collectProvincial && p.provincialRate > 0) {
    lines.push({ code: p.provincialCode, label: `${p.provincialCode} ${pctText(p.provincialRate)}`, ratePercent: ratePercent(p.provincialRate), rate: p.provincialRate, jurisdiction: "provincial" });
  }
  return lines;
}

/**
 * Where the order is taxed. Pickup → Ontario. Shipping → the address province, only in Canada.
 * When postalCode is given (checkout and the cart always give it), it must be a Canadian postal
 * code that belongs to that province (first letter, POSTAL_PREFIX_PROVINCES): a Toronto postal code
 * with "Alberta" picked is refused, never taxed as Alberta.
 * Returns { ok: true, province, basis } or { ok: false, code, message }.
 */
export function taxDestination({ isPickup = false, country, province, postalCode } = {}) {
  if (isPickup) return { ok: true, province: PICKUP_PROVINCE, basis: "pickup" };
  const c = normalizeCountry(country);
  if (c && c !== "CA") return { ok: false, code: "tax_country", message: TAX_MESSAGES.country };
  const p = normalizeProvince(province);
  if (!p) return { ok: false, code: "tax_province", message: TAX_MESSAGES.province };
  if (!c) return { ok: false, code: "tax_country", message: TAX_MESSAGES.country };
  if (postalCode !== undefined) {
    const fits = provincesForPostalCode(postalCode);
    if (!fits.length) return { ok: false, code: "tax_postal", message: TAX_MESSAGES.postal };
    if (!fits.includes(p)) return { ok: false, code: "tax_postal_province", message: TAX_MESSAGES.postalProvince };
  }
  return { ok: true, province: p, basis: "shipping" };
}

/**
 * The tax for an order, in integer cents, plus the breakdown saved on the order.
 *   discountedSubtotalCents: products after discount; shippingCents: shipping charged (0 for pickup / free).
 * Returns { ok: true, taxCents, breakdown } or { ok: false, code, message }.
 */
export function taxForOrder({ isPickup = false, country, province, postalCode, discountedSubtotalCents, shippingCents, settings = DEFAULT_TAX_SETTINGS } = {}) {
  const dest = taxDestination({ isPickup, country, province, postalCode });
  if (!dest.ok) return dest;
  if (!Number.isInteger(discountedSubtotalCents) || !Number.isInteger(shippingCents) || discountedSubtotalCents < 0 || shippingCents < 0) {
    return { ok: false, code: "tax_amounts", message: TAX_MESSAGES.settings };
  }
  const specs = taxLinesFor(dest.province, settings);
  if (!specs) return { ok: false, code: "tax_province", message: TAX_MESSAGES.province };
  const baseCents = discountedSubtotalCents + shippingCents;
  const lines = specs.map((s) => {
    const amount = taxCents(baseCents, s.rate);
    const line = { ...s, baseCents, amountCents: amount };
    if (s.code === "HST") {
      line.federalPartCents = taxCents(baseCents, settings.gstRate);
      line.provincialPartCents = amount - line.federalPartCents;
    }
    return line;
  });
  const breakdown = buildBreakdown({ province: dest.province, basis: dest.basis, baseCents, lines, ratesVersion: settings.ratesVersion || TAX_RATES_VERSION });
  return { ok: true, taxCents: toCents(breakdown.total), breakdown };
}

/** Lines in cents → the saved shape (dollar numbers, 2 decimals). */
function buildBreakdown({ province, basis, baseCents, lines, ratesVersion }) {
  let total = 0;
  let federal = 0;
  let provincial = 0;
  const out = lines.map((l) => {
    total += l.amountCents;
    const line = {
      code: l.code,
      label: l.label,
      ratePercent: l.ratePercent,
      rate: l.rate,
      base: fromCents(l.baseCents),
      amount: fromCents(l.amountCents),
      jurisdiction: l.jurisdiction,
    };
    if (l.code === "HST") {
      line.federalPart = fromCents(l.federalPartCents);
      line.provincialPart = fromCents(l.provincialPartCents);
      federal += l.federalPartCents;
      provincial += l.provincialPartCents;
    } else if (l.jurisdiction === "federal") {
      federal += l.amountCents;
    } else {
      provincial += l.amountCents;
    }
    return line;
  });
  return {
    version: TAX_BREAKDOWN_VERSION,
    country: "CA",
    province,
    provinceName: DEFAULT_PROVINCE_TAX[province]?.name || province,
    basis,
    taxableBase: fromCents(baseCents),
    lines: out,
    total: fromCents(total),
    federalTotal: fromCents(federal),
    provincialTotal: fromCents(provincial),
    ratesVersion,
  };
}

/**
 * A short text naming the tax lines of a breakdown (province + each line's code and rate), e.g.
 * "BC:GST@5000,PST@7000". The cart sends the one it showed; checkout compares it with its own, so
 * a change of rates or switches (Admin → Settings) is never charged without the customer seeing it.
 */
export function taxLinesSignature(breakdown) {
  if (!breakdown || !Array.isArray(breakdown.lines)) return "";
  return `${breakdown.province}:${breakdown.lines.map((l) => `${l.code}@${l.rate}`).join(",")}`;
}

export const RESUME_TAX_MESSAGE = "The sales tax for this order has changed since it was started. Please add the items to your cart again and check out, so the correct tax is charged.";

/**
 * Why a saved (pending) checkout must not be charged as it is, or null when it can be: it has no
 * per-province taxBreakdown (started before 2026-12-20, flat 13%), the breakdown does not add up
 * to its totals, or its tax lines are not today's for its province (rates or switches changed).
 */
export function resumeTaxProblem(order, settings = DEFAULT_TAX_SETTINGS) {
  const b = order?.taxBreakdown;
  if (!isTaxBreakdown(b)) return RESUME_TAX_MESSAGE;
  const specs = taxLinesFor(b.province, settings);
  if (!specs) return RESUME_TAX_MESSAGE;
  const today = `${b.province}:${specs.map((l) => `${l.code}@${l.rate}`).join(",")}`;
  if (taxLinesSignature(b) !== today) return RESUME_TAX_MESSAGE;
  const lineSum = b.lines.reduce((a, l) => a + toCents(l.amount), 0);
  if (lineSum !== toCents(b.total) || toCents(order?.totals?.tax) !== lineSum) return RESUME_TAX_MESSAGE;
  return null;
}

/** True for a breakdown this module can read (orders from 2026-12-20 on). */
export function isTaxBreakdown(b) {
  return Boolean(b && typeof b === "object" && b.version === TAX_BREAKDOWN_VERSION && Array.isArray(b.lines) && b.province);
}

/**
 * Share a saved breakdown across the parts of a split order. partBaseCents = each part's taxable
 * amount (its products after discount + its shipping), used as the weights. Every line's amount
 * (and an HST line's federal part) and the taxable base are shared by largest remainder, so the
 * parts add up to the parent to the cent, line by line.
 */
export function allocateTaxBreakdown(parent, partBaseCents) {
  if (!isTaxBreakdown(parent)) return null;
  const n = partBaseCents.length;
  const bases = allocateCents(toCents(parent.taxableBase), partBaseCents);
  const perLine = parent.lines.map((l) => ({
    amounts: allocateCents(toCents(l.amount), partBaseCents),
    federal: l.code === "HST" ? allocateCents(toCents(l.federalPart), partBaseCents) : null,
  }));
  const parts = [];
  for (let i = 0; i < n; i++) {
    const lines = parent.lines.map((l, j) => {
      const amountCents = perLine[j].amounts[i];
      const line = { code: l.code, label: l.label, ratePercent: l.ratePercent, rate: l.rate, jurisdiction: l.jurisdiction, baseCents: bases[i], amountCents };
      if (l.code === "HST") {
        line.federalPartCents = perLine[j].federal[i];
        line.provincialPartCents = amountCents - line.federalPartCents;
      }
      return line;
    });
    parts.push({
      ...buildBreakdown({ province: parent.province, basis: parent.basis, baseCents: bases[i], lines, ratesVersion: parent.ratesVersion }),
      provinceName: parent.provinceName,
      allocatedFromParent: true,
    });
  }
  return parts;
}

/**
 * Stripe Checkout name for a tax line: "GST 5%", "PST 7% (British Columbia)", "HST 13% (Ontario)".
 * lang "fr-CA": "TPS 5%", "TVP 7% (Colombie-Britannique)", "TVQ 9.975% (Québec)". Default en.
 */
export function taxLineDisplayName(line, breakdown, lang = "en") {
  if (!isFrench(lang)) {
    if (line.jurisdiction === "federal") return line.label;
    return `${line.label} (${breakdown.provinceName})`;
  }
  const label = taxLineLabel(line, lang);
  if (line.jurisdiction === "federal") return label;
  return `${label} (${provinceDisplayName(breakdown?.province, lang, breakdown?.provinceName)})`;
}

/**
 * The public view of the effective settings (for the cart and GET /api/tax/rates): rates, labels
 * and switches only.
 */
export function publicTaxRates(settings = DEFAULT_TAX_SETTINGS) {
  return {
    version: TAX_BREAKDOWN_VERSION,
    ratesVersion: settings.ratesVersion,
    country: "CA",
    pickupProvince: PICKUP_PROVINCE,
    gstRate: settings.gstRate,
    provinces: PROVINCE_CODES.map((code) => {
      const p = settings.provinces[code];
      const lines = taxLinesFor(code, settings);
      const total = lines.reduce((a, l) => a + l.rate, 0);
      return {
        code,
        name: p.name,
        kind: p.kind,
        ...(p.kind === "gst+" ? { provincialCode: p.provincialCode, provincialRate: p.provincialRate, collectProvincial: p.collectProvincial } : {}),
        ...(p.kind === "hst" ? { hstRate: p.hstRate } : {}),
        lines,
        totalRate: total,
        totalRatePercent: ratePercent(total),
      };
    }),
  };
}

/** The settings back from publicTaxRates(...) output (the cart reads /api/tax/rates with this). */
export function settingsFromPublicRates(pub) {
  if (!pub || !Array.isArray(pub.provinces)) return DEFAULT_TAX_SETTINGS;
  const provinces = {};
  for (const p of pub.provinces) {
    if (!p || !PROVINCE_CODES.includes(p.code)) continue;
    const entry = {};
    if (p.kind === "gst+") { entry.rate = p.provincialRate; entry.collect = p.collectProvincial !== false; }
    if (p.kind === "hst") entry.rate = p.hstRate;
    provinces[p.code] = entry;
  }
  return resolveTaxSettings({ gstRate: pub.gstRate, ratesVersion: pub.ratesVersion, provinces });
}

/**
 * The checkout totals with tax, all in integer cents (used by /api/checkout and the tests).
 * Returns { ok: true, totals, taxBreakdown, cents } or { ok: false, code, message }.
 * totals keeps the order's existing shape (strings with 2 decimals) and
 * grandTotal = discountedSubtotal + shipping + tax exactly; totals.tax = taxBreakdown.total.
 */
export function checkoutTotals({ subtotalCents, discountCents = 0, shippingCents = 0, isPickup = false, country, province, postalCode, settings = DEFAULT_TAX_SETTINGS }) {
  const discount = Math.max(0, Math.min(discountCents, subtotalCents));
  const discounted = Math.max(0, subtotalCents - discount);
  const shipping = isPickup ? 0 : Math.max(0, shippingCents);
  const tax = taxForOrder({ isPickup, country, province, postalCode, discountedSubtotalCents: discounted, shippingCents: shipping, settings });
  if (!tax.ok) return tax;
  const grand = discounted + shipping + tax.taxCents;
  const s = (c) => (c / 100).toFixed(2);
  return {
    ok: true,
    cents: { subtotal: subtotalCents, discount, discountedSubtotal: discounted, shipping, tax: tax.taxCents, grandTotal: grand },
    totals: { subtotal: s(subtotalCents), discount: s(discount), discountedSubtotal: s(discounted), shipping: s(shipping), tax: s(tax.taxCents), grandTotal: s(grand) },
    taxBreakdown: tax.breakdown,
  };
}
