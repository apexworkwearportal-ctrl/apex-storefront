// Admin → Settings → Sales tax (pure, no database): the form the admin edits, its strict checks,
// and the tax registration numbers. Saved by app/api/admin/tax-settings into the one settings/tax
// document that lib/tax-settings-server.js reads (rates + collect switches + registration numbers).
//
// Rules:
//   - Rates are typed as percentages ("5", "7", "9.975", "13"): 0 to 20, at most 3 decimals (the
//     QST is 9.975%), and saved as integers per 100000 (lib/tax.js). An HST rate can't be below the
//     GST rate (HST includes the federal GST part).
//   - BC, MB, QC and SK have a "collect" switch for their own tax (PST / RST / QST); off = only the
//     GST is charged there. HST provinces have no switch (HST is one federal registration).
//   - Registration numbers: GST/HST "123456789 RT0001", Quebec QST "1234567890 TQ0001"; the BC PST,
//     Saskatchewan PST and Manitoba RST numbers are checked loosely (letters, digits, spaces, dashes).
//     The GST/HST number is shown in the site footer, on emails and on Stripe Checkout when set;
//     a provincial number only on an order that was charged that tax.
import { DEFAULT_TAX_SETTINGS, PROVINCE_CODES, TAX_RATES_VERSION, isTaxBreakdown, ratePercent, resolveTaxSettings } from "./tax.js";

export const MAX_RATE = 20000; // 20%

export const REGISTRATION_FIELDS = Object.freeze([
  { key: "gstHst", label: "GST/HST number", short: "GST/HST No.", example: "123456789 RT0001" },
  { key: "qst", label: "Quebec QST number", short: "QST No.", example: "1234567890 TQ0001" },
  { key: "bcPst", label: "BC PST number", short: "BC PST No.", example: "PST-1234-5678" },
  { key: "skPst", label: "Saskatchewan PST number", short: "SK PST No.", example: "1234567" },
  { key: "mbRst", label: "Manitoba RST number", short: "MB RST No.", example: "123456-7" },
]);

const EMPTY_REGISTRATION = Object.freeze({ gstHst: "", qst: "", bcPst: "", skPst: "", mbRst: "" });

const squash = (v) => String(v ?? "").trim().replace(/\s+/g, " ").toUpperCase();

/** Check and tidy one registration number. Returns { value } (maybe "") or { error }. */
export function cleanRegistrationNumber(key, raw) {
  const v = squash(raw);
  if (!v) return { value: "" };
  const field = REGISTRATION_FIELDS.find((f) => f.key === key);
  if (!field) return { error: "Unknown registration number." };
  if (key === "gstHst") {
    const m = v.replace(/[\s-]/g, "").match(/^(\d{9})RT(\d{4})$/);
    if (!m) return { error: `${field.label}: use the 15-character CRA format, e.g. ${field.example}.` };
    return { value: `${m[1]} RT${m[2]}` };
  }
  if (key === "qst") {
    const m = v.replace(/[\s-]/g, "").match(/^(\d{10})TQ(\d{4})$/);
    if (!m) return { error: `${field.label}: use the Revenu Québec format, e.g. ${field.example}.` };
    return { value: `${m[1]} TQ${m[2]}` };
  }
  if (!/^[A-Z0-9][A-Z0-9 -]{2,28}[A-Z0-9]$/.test(v) || !/\d/.test(v)) {
    return { error: `${field.label}: 4 to 30 letters, digits, spaces or dashes, e.g. ${field.example}.` };
  }
  return { value: v };
}

/** The saved registration numbers, read leniently (anything odd is dropped, never shown). */
export function readRegistration(raw) {
  const out = { ...EMPTY_REGISTRATION };
  if (!raw || typeof raw !== "object") return out;
  for (const f of REGISTRATION_FIELDS) {
    const r = cleanRegistrationNumber(f.key, raw[f.key]);
    if (r.value) out[f.key] = r.value;
  }
  return out;
}

/**
 * The registration numbers to print for an order: the GST/HST number whenever it is set, and a
 * provincial number only when that tax was charged on the order (its line is in taxBreakdown).
 * Returns [{ key, label, number }].
 */
export function registrationNumbersFor(order, registration) {
  const reg = readRegistration(registration);
  const out = [];
  if (reg.gstHst) out.push({ key: "gstHst", label: "GST/HST No.", number: reg.gstHst });
  const b = order?.taxBreakdown;
  if (!isTaxBreakdown(b)) return out;
  const has = (code) => b.lines.some((l) => l.code === code);
  if (has("QST") && reg.qst) out.push({ key: "qst", label: "QST No.", number: reg.qst });
  if (has("PST") && b.province === "BC" && reg.bcPst) out.push({ key: "bcPst", label: "BC PST No.", number: reg.bcPst });
  if (has("PST") && b.province === "SK" && reg.skPst) out.push({ key: "skPst", label: "SK PST No.", number: reg.skPst });
  if (has("RST") && reg.mbRst) out.push({ key: "mbRst", label: "MB RST No.", number: reg.mbRst });
  return out;
}

// ---------------------------------------------------------------------------------------------
// Rates

/**
 * "9.975" → 9975 (integer per 100000), worked out from the digits so no float error creeps in.
 * Returns null unless it is 0 to 20 with at most 3 decimals.
 */
export function parseRatePercent(value) {
  const s = String(value ?? "").trim().replace(/%$/, "").trim();
  const m = s.match(/^(\d{1,2})(?:\.(\d{1,3}))?$/);
  if (!m) return null;
  const rate = parseInt(m[1], 10) * 1000 + parseInt((m[2] || "").padEnd(3, "0") || "0", 10);
  return rate <= MAX_RATE ? rate : null;
}

const pctString = (rate) => String(ratePercent(rate));

/** The admin form for effective settings + registration numbers (percent strings, switches). */
export function taxSettingsForm(settings = DEFAULT_TAX_SETTINGS, registration = null) {
  const provinces = {};
  for (const code of PROVINCE_CODES) {
    const p = settings.provinces[code];
    if (p.kind === "gst+") provinces[code] = { ratePercent: pctString(p.provincialRate), collect: p.collectProvincial !== false };
    else if (p.kind === "hst") provinces[code] = { ratePercent: pctString(p.hstRate) };
  }
  return { gstRatePercent: pctString(settings.gstRate), provinces, registration: readRegistration(registration) };
}

/** The official rates (the code default), keeping the registration numbers typed in the form. */
export function officialTaxForm(registration = null) {
  return taxSettingsForm(DEFAULT_TAX_SETTINGS, registration);
}

const sameAsDefault = (doc) => {
  if (doc.gstRate !== DEFAULT_TAX_SETTINGS.gstRate) return false;
  return PROVINCE_CODES.every((code) => {
    const d = DEFAULT_TAX_SETTINGS.provinces[code];
    const p = doc.provinces[code];
    if (d.kind === "gst+") return p.rate === d.provincialRate && p.collect === true;
    if (d.kind === "hst") return p.rate === d.hstRate;
    return true;
  });
};

/**
 * Check the admin form strictly. Returns { error } or { doc } where doc is what is saved in
 * settings/tax: { gstRate, provinces: { BC: { rate, collect }, ON: { rate }, … }, registration,
 * ratesVersion } (the route adds updatedAt + updatedBy). Nothing is filled in silently: every
 * rate must be given.
 */
export function validateTaxSettingsInput(body, { now = new Date() } = {}) {
  if (!body || typeof body !== "object" || Array.isArray(body)) return { error: "Nothing to save." };
  const gstRate = parseRatePercent(body.gstRatePercent);
  if (gstRate === null || gstRate === 0) return { error: "GST rate: enter a percentage above 0 and up to 20, with at most 3 decimals (e.g. 5)." };
  const inProv = body.provinces && typeof body.provinces === "object" ? body.provinces : {};
  const provinces = {};
  for (const code of PROVINCE_CODES) {
    const d = DEFAULT_TAX_SETTINGS.provinces[code];
    if (d.kind === "gst") continue;
    const p = inProv[code] && typeof inProv[code] === "object" ? inProv[code] : {};
    const rate = parseRatePercent(p.ratePercent);
    const what = d.kind === "hst" ? `${d.name} HST rate` : `${d.name} ${d.provincialCode} rate`;
    if (rate === null) return { error: `${what}: enter a percentage from 0 to 20, with at most 3 decimals (e.g. ${pctString(d.kind === "hst" ? d.hstRate : d.provincialRate)}).` };
    if (d.kind === "hst") {
      if (rate < gstRate) return { error: `${what}: can't be below the GST rate (HST includes the ${pctString(gstRate)}% GST).` };
      provinces[code] = { rate };
    } else {
      if (typeof p.collect !== "boolean") return { error: `${d.name}: choose whether to collect ${d.provincialCode}.` };
      provinces[code] = { rate, collect: p.collect };
    }
  }
  const registration = {};
  const inReg = body.registration && typeof body.registration === "object" ? body.registration : {};
  for (const f of REGISTRATION_FIELDS) {
    const r = cleanRegistrationNumber(f.key, inReg[f.key]);
    if (r.error) return { error: r.error };
    registration[f.key] = r.value;
  }
  const doc = { gstRate, provinces, registration };
  doc.ratesVersion = sameAsDefault(doc) ? TAX_RATES_VERSION : `custom ${now.toISOString().slice(0, 10)}`;
  // Must read back exactly as typed (lib/tax.js resolveTaxSettings ignores what it can't use).
  const back = resolveTaxSettings(doc);
  for (const code of Object.keys(provinces)) {
    const p = back.provinces[code];
    const got = p.kind === "hst" ? p.hstRate : p.provincialRate;
    if (got !== provinces[code].rate) return { error: `${p.name}: that rate can't be used.` };
  }
  return { doc };
}
