// Turnaround times and due dates for apparel orders. One set of rules, used by the product page
// ("Turnaround: 3–5 business days · Estimated ready by ..."), the work sheet and the package labels.
// Pure (no database, no browser APIs), so it runs on the server, in the browser and in node tests
// (tests/turnaround.test.mjs).
//
//   DTF print                 3–5 business days
//   Screen printing           7–10 business days
//   Embroidery                7–10 business days
//
// An order with several lines takes the longest. The due date is the END of the range (5 or 10).
// Business days skip Saturdays, Sundays and Ontario statutory holidays (with the weekday off when a
// holiday falls on a weekend). Days are counted in Toronto time: an order placed before 5 pm on a
// business day counts that day as day 1; after 5 pm, or on a weekend/holiday, day 1 is the next
// business day.

export const TURNAROUND = {
  dtf: { minDays: 3, maxDays: 5 },
  screen: { minDays: 7, maxDays: 10 },
  embroidery: { minDays: 7, maxDays: 10 },
};

export const TIME_ZONE = "America/Toronto";
export const CUTOFF_HOUR = 17; // 5 pm Toronto: later orders start counting the next business day

const isFrench = (lang) => /^fr/i.test(String(lang || ""));

/**
 * "3–5 business days" for a method ("dtf" | "screen" | "embroidery"; anything else = DTF).
 * lang "fr-CA" gives the French label for the product page ("3 à 5 jours ouvrables"); the work
 * sheet, labels and admin keep the English default.
 */
export function turnaroundFor(method, lang = "en") {
  const kind = TURNAROUND[method] ? method : "dtf";
  const t = TURNAROUND[kind];
  const label = isFrench(lang) ? `${t.minDays} à ${t.maxDays} jours ouvrables` : `${t.minDays}–${t.maxDays} business days`;
  return { kind, ...t, label };
}

/**
 * How an order line is decorated, for turnaround: "dtf" | "screen" | "embroidery".
 * S&S lines store decorationMethod (older S&S lines may only have printMethod). In-house lines
 * only mark embroidery (isEmbroidery or printMethod "embroidery"); their stored printMethod
 * "screenprint" is a default label, not a customer choice, so it counts as DTF.
 */
export function decorationKindOf(item) {
  const m = String(item?.decorationMethod || "").toLowerCase();
  if (m === "dtf" || m === "screen" || m === "embroidery") return m;
  if (m === "screenprint") return "screen";
  const pm = String(item?.printMethod || "").toLowerCase();
  if (item?.isEmbroidery || pm === "embroidery") return "embroidery";
  // An S&S line with no stored method is priced from printMethod (lib/checkout-pricing.js), so
  // screen print there really is screen print. The in-house "screenprint" default stays DTF.
  if (item?.supplier === "ss" && (pm === "screenprint" || pm === "screen")) return "screen";
  return "dtf";
}

/** The longest turnaround among the given lines (no lines = DTF). */
export function orderTurnaround(items) {
  let best = turnaroundFor("dtf");
  for (const item of Array.isArray(items) ? items : []) {
    const t = turnaroundFor(decorationKindOf(item));
    if (t.maxDays > best.maxDays) best = t;
  }
  return best;
}

// ---------------------------------------------------------------------------------------------
// Calendar days as "YYYY-MM-DD" strings (no time zone surprises): arithmetic is done in UTC.

const pad = (n) => String(n).padStart(2, "0");
const ymdOf = (d) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
const dateOf = (ymd) => { const [y, m, d] = ymd.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d)); };
const addDays = (ymd, n) => { const d = dateOf(ymd); d.setUTCDate(d.getUTCDate() + n); return ymdOf(d); };
const weekday = (ymd) => dateOf(ymd).getUTCDay(); // 0 = Sunday ... 6 = Saturday
const isWeekend = (ymd) => { const w = weekday(ymd); return w === 0 || w === 6; };

/** The n-th given weekday of a month (n = 1 first, 2 second ...). month is 1-12. */
function nthWeekday(year, month, dow, n) {
  const first = new Date(Date.UTC(year, month - 1, 1));
  const offset = (dow - first.getUTCDay() + 7) % 7;
  return ymdOf(new Date(Date.UTC(year, month - 1, 1 + offset + (n - 1) * 7)));
}

/** Easter Sunday (Gregorian, "anonymous" algorithm). */
function easterSunday(year) {
  const a = year % 19, b = Math.floor(year / 100), c = year % 100;
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  return ymdOf(new Date(Date.UTC(year, month - 1, day)));
}

const holidayCache = new Map();

/**
 * Ontario statutory holidays for a year, as a Set of "YYYY-MM-DD" days off. When a fixed-date
 * holiday falls on a weekend (or on a day already off, e.g. Boxing Day after a Saturday
 * Christmas), the next free weekday is off instead. The Civic Holiday (August) is not statutory.
 */
export function ontarioHolidays(year) {
  if (holidayCache.has(year)) return holidayCache.get(year);
  const fixed = [`${year}-01-01`, `${year}-07-01`, `${year}-12-25`, `${year}-12-26`];
  const may24 = `${year}-05-24`;
  const moving = [
    nthWeekday(year, 2, 1, 3), // Family Day: third Monday of February
    addDays(easterSunday(year), -2), // Good Friday
    addDays(may24, -((weekday(may24) + 6) % 7)), // Victoria Day: Monday on or before May 24
    nthWeekday(year, 9, 1, 1), // Labour Day: first Monday of September
    nthWeekday(year, 10, 1, 2), // Thanksgiving: second Monday of October
  ];
  const off = new Set(moving);
  for (const day of fixed) {
    let d = day;
    while (isWeekend(d) || off.has(d)) d = addDays(d, 1);
    off.add(d);
  }
  holidayCache.set(year, off);
  return off;
}

export function isBusinessDay(ymd) {
  return !isWeekend(ymd) && !ontarioHolidays(Number(ymd.slice(0, 4))).has(ymd);
}

export function nextBusinessDay(ymd) {
  let d = addDays(ymd, 1);
  while (!isBusinessDay(d)) d = addDays(d, 1);
  return d;
}

// ---------------------------------------------------------------------------------------------
// Toronto time

/** Any date-ish value (Date, ISO string, millis, Firestore Timestamp) as a Date; null if not valid. */
export function toDate(v) {
  if (v === null || v === undefined || v === "") return null;
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : v;
  if (typeof v.toDate === "function") return v.toDate();
  if (typeof v._seconds === "number") return new Date(v._seconds * 1000);
  if (typeof v.seconds === "number") return new Date(v.seconds * 1000);
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}

let torontoFormat = null;

/** The Toronto calendar day, hour (0-23) and minute of a moment. */
export function torontoParts(date) {
  if (!torontoFormat) {
    torontoFormat = new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  }
  const parts = Object.fromEntries(torontoFormat.formatToParts(date).map((p) => [p.type, p.value]));
  return { ymd: `${parts.year}-${parts.month}-${parts.day}`, hour: Number(parts.hour) % 24, minute: Number(parts.minute) || 0 };
}

/** Day 1 of production: the order day if it is a business day before 5 pm, else the next business day. */
export function productionStartDay(placedAt) {
  const d = toDate(placedAt);
  if (!d) return null;
  const { ymd, hour } = torontoParts(d);
  return isBusinessDay(ymd) && hour < CUTOFF_HOUR ? ymd : nextBusinessDay(ymd);
}

/** The day that is the n-th business day of production (n >= 1). */
export function businessDayNumber(placedAt, n) {
  let day = productionStartDay(placedAt);
  if (!day) return null;
  for (let i = 1; i < Math.max(1, Math.floor(n)); i++) day = nextBusinessDay(day);
  return day;
}

/**
 * Ordered and due days for an order: { orderedYmd, dueYmd, kind, label, minDays, maxDays }.
 * `items` are the order's lines (the longest turnaround wins); placedAt is any date-ish value.
 */
export function orderDueDates(placedAt, items) {
  const t = orderTurnaround(items);
  const d = toDate(placedAt);
  return {
    kind: t.kind,
    label: t.label,
    minDays: t.minDays,
    maxDays: t.maxDays,
    orderedYmd: d ? torontoParts(d).ymd : null,
    dueYmd: d ? businessDayNumber(d, t.maxDays) : null,
  };
}

/** The ready-by day for a single method if ordered at `now` (product page). */
export function estimatedReadyYmd(method, now = new Date()) {
  return businessDayNumber(now, turnaroundFor(method).maxDays);
}

/**
 * "Thu, Dec 24, 2026" (or a shorter style) for a "YYYY-MM-DD" day. lang "fr-CA" gives
 * "jeu. 24 déc. 2026" (product page only; work sheets and labels keep English).
 */
export function formatYmd(ymd, { weekday: wd = "short", year = true, lang = "en" } = {}) {
  if (!ymd || !/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return "—";
  return dateOf(ymd).toLocaleDateString(isFrench(lang) ? "fr-CA" : "en-CA", { timeZone: "UTC", weekday: wd || undefined, month: "short", day: "numeric", year: year ? "numeric" : undefined });
}
