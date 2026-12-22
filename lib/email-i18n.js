// Language of the customer emails (pure: no database, safe in node tests).
//
// An order placed on the Quebec French site carries order.locale = "fr-CA" (saved by
// /api/checkout from the apex_lang cookie; split parts and paid orders keep it through the existing
// spreads). Its customer emails (confirmation, status, apparel status, custom message frame,
// abandoned-checkout reminder) are then French. Older orders have no locale and stay English.
// Staff alerts are always English. Strings: lib/i18n/messages/email.<lang>.js.
import { createT, fmtDate, normalizeLang } from "./i18n/index.js";
import { getMessages } from "./i18n/messages/index.js";

/** "fr-CA" when the order (or pending order / user profile) was made in French, else "en". */
export function orderLocale(record) {
  return record?.locale && normalizeLang(record.locale) === "fr-CA" ? "fr-CA" : "en";
}

export const isFrenchLocale = (lang) => normalizeLang(lang) === "fr-CA";

const cache = new Map();

/** t() for the emails of one language: t("email.confirmation.subject", { id }). */
export function emailT(lang) {
  const l = normalizeLang(lang);
  if (!cache.has(l)) cache.set(l, createT(getMessages(l), { lang: l }));
  return cache.get(l);
}

/** A date for an email in its language ("December 21, 2026" / "21 décembre 2026"). */
export const emailDate = (d, lang) => fmtDate(d, lang);

/**
 * The customer's name for "Dear …": first + last name, with the language's fallback words for a
 * missing part ("Valued Customer" in English, as before).
 */
export function customerNameFor(addr, lang) {
  const t = emailT(lang);
  const a = addr || {};
  return `${a.ShipFName || t("email.common.firstNameFallback")} ${a.ShipLName || t("email.common.lastNameFallback")}`.trim();
}

const REG_KEYS = new Set(["gstHst", "qst", "bcPst", "skPst", "mbRst"]);

/** Registration number labels ("GST/HST No." → "No de TPS/TVH") for a French email. */
export function localizeRegistrations(regNumbers, lang) {
  if (!isFrenchLocale(lang)) return regNumbers;
  const t = emailT(lang);
  return (regNumbers || []).map((r) => (REG_KEYS.has(r?.key) ? { ...r, label: t(`email.reg.${r.key}`) } : r));
}

/**
 * Status words for a print status email: the stored status ("ready_to_pickup", "shipped", or text
 * typed by staff) in the email's language. English: the stored text with spaces, as before.
 */
export function statusWords(statusText, lang) {
  const raw = String(statusText || "");
  if (!isFrenchLocale(lang)) return raw.replace(/_/g, " ");
  const key = raw.toLowerCase().trim().replace(/[\s-]+/g, "_");
  const t = emailT(lang);
  return t.has(`email.status.names.${key}`) ? t(`email.status.names.${key}`) : raw.replace(/_/g, " ");
}
