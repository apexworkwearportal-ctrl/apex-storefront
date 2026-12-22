// Pure i18n helpers (no React, no Next, no database). Safe to import from server components,
// client components, API routes, emails and node tests. See lib/i18n/README.md.
//
//   const t = createT(dict, { lang: "fr-CA", fallback: englishDict });
//   t("cart.title")                       -> "Panier"
//   t("cart.items", { count: 3 })         -> uses cart.items_one / cart.items_other
//   t("checkout.shipTo", { city: "Laval" }) -> "{city}" replaced
//
// Prices and quantities always use the English (en-CA) format, also in French: $37.14 and 1,000.

export const LANGS = ["en", "fr-CA"];
export const DEFAULT_LANG = "en";
export const LANG_COOKIE = "apex_lang";
export const LANG_COOKIE_MAX_AGE = 31536000; // 1 year, in seconds

/** "fr-CA" for any French value ("fr", "fr-CA", "fr_ca"), otherwise "en". */
export function normalizeLang(value) {
  const v = String(value || "").trim().toLowerCase().replace("_", "-");
  return v === "fr" || v.startsWith("fr-") ? "fr-CA" : DEFAULT_LANG;
}

/** True only for the two values we ever write to the cookie. */
export function isValidLang(value) {
  return LANGS.includes(value);
}

/** The Set-Cookie / document.cookie string for the language choice. */
export function langCookieString(lang, { secure = false } = {}) {
  const value = normalizeLang(lang);
  return `${LANG_COOKIE}=${value}; Path=/; Max-Age=${LANG_COOKIE_MAX_AGE}; SameSite=Lax${secure ? "; Secure" : ""}`;
}

/** Reads apex_lang from a raw Cookie header / document.cookie string. null when not set. */
export function langFromCookieString(cookieString) {
  const m = String(cookieString || "").match(/(?:^|;\s*)apex_lang=([^;]*)/);
  if (!m) return null;
  let raw = m[1];
  try { raw = decodeURIComponent(raw); } catch { /* keep raw */ }
  return normalizeLang(raw);
}

function lookup(dict, key) {
  if (!dict || typeof key !== "string" || !key) return undefined;
  if (Object.prototype.hasOwnProperty.call(dict, key) && typeof dict[key] === "string") return dict[key];
  let node = dict;
  for (const part of key.split(".")) {
    if (node == null || typeof node !== "object" || !Object.prototype.hasOwnProperty.call(node, part)) return undefined;
    node = node[part];
  }
  return typeof node === "string" ? node : undefined;
}

/** Replaces {name} with vars.name. Unknown {names} are left as they are. Values are inserted as-is. */
export function interpolate(str, vars) {
  if (!vars || typeof str !== "string" || str.indexOf("{") === -1) return str;
  return str.replace(/\{(\w+)\}/g, (whole, name) =>
    Object.prototype.hasOwnProperty.call(vars, name) && vars[name] != null ? String(vars[name]) : whole);
}

const pluralRulesCache = new Map();
function pluralCategory(lang, count) {
  const key = normalizeLang(lang);
  let rules = pluralRulesCache.get(key);
  if (!rules) {
    rules = new Intl.PluralRules(key === "fr-CA" ? "fr-CA" : "en-CA");
    pluralRulesCache.set(key, rules);
  }
  return rules.select(Math.abs(Number(count)));
}

/**
 * Builds t(key, vars). key is "namespace.key" (dots walk nested objects too).
 * - Plurals: when vars.count is a number, tries key_<category> (one/other; French 0 and 1 are "one"),
 *   then key_other, then the plain key.
 * - Missing in dict -> looks in options.fallback (English) -> returns the key itself.
 * Extras on the returned function: t.lang, t.has(key), t.dict.
 */
export function createT(dict, options = {}) {
  const lang = normalizeLang(options.lang);
  const fallback = options.fallback || null;

  function resolve(key, vars) {
    const count = vars && typeof vars.count === "number" && Number.isFinite(vars.count) ? vars.count : null;
    const candidates = [];
    if (count !== null) {
      const cat = pluralCategory(lang, count);
      candidates.push(`${key}_${cat}`);
      if (cat !== "other") candidates.push(`${key}_other`);
    }
    candidates.push(key);
    for (const source of [dict, fallback]) {
      if (!source) continue;
      for (const k of candidates) {
        const s = lookup(source, k);
        if (s !== undefined) return s;
      }
    }
    return undefined;
  }

  function t(key, vars) {
    const s = resolve(key, vars);
    return s === undefined ? key : interpolate(s, vars);
  }
  t.has = (key) => resolve(key, { count: 2 }) !== undefined || resolve(key) !== undefined;
  t.lang = lang;
  t.dict = dict || {};
  return t;
}

/**
 * Text for an API error body { error, code, params }: the translation of errors.<code> when it
 * exists, otherwise the English `error` the route sent, otherwise `fallbackText`.
 */
export function apiErrorText(t, body, fallbackText = "") {
  const code = body && typeof body.code === "string" ? body.code : "";
  if (code && typeof t === "function" && t.has && t.has(`errors.${code}`)) {
    return t(`errors.${code}`, body.params || undefined);
  }
  if (body && typeof body.error === "string" && body.error) return body.error;
  return fallbackText;
}

/** Deep-merges plain objects (b wins). Used to fill French gaps with English. */
export function deepMerge(a, b) {
  if (!b || typeof b !== "object" || Array.isArray(b)) return b === undefined ? a : b;
  const out = { ...(a && typeof a === "object" && !Array.isArray(a) ? a : {}) };
  for (const [k, v] of Object.entries(b)) {
    out[k] = v && typeof v === "object" && !Array.isArray(v) ? deepMerge(out[k], v) : v;
  }
  return out;
}

// ---- Formatting ----------------------------------------------------------------------------

const NUMBER_LOCALE = "en-CA"; // owner decision: numbers and prices look the same in both languages

/** 1000 -> "1,000" (always en-CA, also in French). opts = Intl.NumberFormat options. */
export function fmtNumber(n, opts) {
  const v = Number(n);
  if (!Number.isFinite(v)) return "";
  return v.toLocaleString(NUMBER_LOCALE, opts);
}

/** 37.14 -> "$37.14", 1234.5 -> "$1,234.50", -5 -> "-$5.00" (always en-CA, also in French). */
export function fmtMoney(n, { decimals = 2 } = {}) {
  const v = Number(n);
  if (!Number.isFinite(v)) return "";
  const body = Math.abs(v).toLocaleString(NUMBER_LOCALE, { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  return `${v < 0 && body !== (0).toFixed(decimals) ? "-" : ""}$${body}`;
}

/**
 * Date in the visitor's language: fmtDate(d, "fr-CA") -> "21 décembre 2026", en -> "December 21, 2026".
 * d: Date, ISO string, millis, or a Firestore Timestamp ({ toDate() } / { seconds }).
 * opts: Intl.DateTimeFormat options (default: long date). timeZone defaults to America/Toronto so the
 * server and the browser print the same text (no hydration mismatch); pass your own to override.
 */
export function fmtDate(d, lang, opts) {
  let date = d;
  if (date && typeof date.toDate === "function") date = date.toDate();
  else if (date && typeof date === "object" && !(date instanceof Date) && typeof date.seconds === "number") date = new Date(date.seconds * 1000);
  else if (!(date instanceof Date)) date = new Date(date);
  if (Number.isNaN(date.getTime())) return "";
  const options = { timeZone: "America/Toronto", ...(opts || { year: "numeric", month: "long", day: "numeric" }) };
  return date.toLocaleDateString(normalizeLang(lang) === "fr-CA" ? "fr-CA" : "en-CA", options);
}
