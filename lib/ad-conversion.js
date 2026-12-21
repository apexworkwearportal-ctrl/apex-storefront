// Google Ads purchase conversion: the rules, in one place (pure, no imports, safe in the browser).
//
// The SERVER decides whether a checkout is reported (decideAdConversion, used by
// /api/checkout/confirm through lib/ad-conversion-server.js) and marks it in adConversions/{id}
// with create(), so a checkout is reported at most once whatever the browser does (refresh, back
// button, another phone). The BROWSER only sends what the server said (buildPurchaseEvents).
//
// Also here: the ad-click details (gclid, gbraid, wbraid, utm_*) read from a page address in the
// browser, and checked again on the server before they are saved on an order (sanitizeAttribution).
// See docs/conversion-tracking.md.

export const DEFAULT_GOOGLE_ADS_ID = "AW-18524779255";
export const MERCHANT_TAG_ID = "GT-578B9MQH";
export const AD_CURRENCY = "CAD";
/** A checkout is reported only within this long of the payment. */
export const REPORT_WINDOW_MS = 24 * 60 * 60 * 1000;
/** Ad-click details are kept (and accepted) for this long. */
export const ATTRIBUTION_MAX_AGE_MS = 90 * 24 * 60 * 60 * 1000;

const ADS_ID = /^AW-\d{6,15}$/;
const ADS_LABEL = /^[A-Za-z0-9_-]{4,64}$/;

const toCents = (v) => {
  const n = typeof v === "number" ? v : parseFloat(v);
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
};

/** Milliseconds from a Date, Firestore Timestamp (also as JSON), ISO string or number; else null. */
export function timeOf(v) {
  if (v === null || v === undefined || v === "") return null;
  if (v instanceof Date) return Number.isFinite(v.getTime()) ? v.getTime() : null;
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v === "string") {
    const t = Date.parse(v);
    return Number.isFinite(t) ? t : null;
  }
  if (typeof v.toMillis === "function") return v.toMillis();
  const s = v._seconds ?? v.seconds;
  if (typeof s === "number") return s * 1000 + Math.floor((v._nanoseconds ?? v.nanoseconds ?? 0) / 1e6);
  return null;
}

/** The checkout id behind order documents (the parent id of a split order). */
export function checkoutIdOf(orders) {
  const o = Array.isArray(orders) ? orders[0] : null;
  if (!o) return null;
  return String(o.parentOrderId || o.id || "").replace(/-(SINALITE|CUSTOM|APPAREL|PRINT)$/i, "") || null;
}

/**
 * Conversion value in cents: the products after discounts, without tax and shipping, for the whole
 * checkout (a split order carries the whole checkout in parentTotals).
 */
export function conversionValueCents(orders) {
  if (!Array.isArray(orders) || !orders.length) return 0;
  const parent = orders.find((o) => o && o.parentTotals)?.parentTotals || null;
  const net = (t) => Math.max(0, toCents(t?.subtotal) - toCents(t?.discount));
  const cents = parent ? net(parent) : orders.reduce((n, o) => n + net(o?.totals), 0);
  return Math.max(0, cents);
}

export const conversionValue = (orders) => conversionValueCents(orders) / 100;

/** Stripe test payment, a stand-in order made without Stripe, or a request on this computer. */
export function isTestCheckout(orders, { localRequest = false } = {}) {
  if (localRequest) return true;
  return (orders || []).some((o) =>
    String(o?.stripeSessionId || "").startsWith("cs_test") || o?.paymentMethod === "mock_stripe");
}

/** True for a localhost / loopback host name. */
export function isLocalHostname(host) {
  let h = String(host || "").toLowerCase().trim();
  if (h.startsWith("[")) h = h.slice(1, h.indexOf("]") > 0 ? h.indexOf("]") : undefined); // [::1]:3000
  else if (h.split(":").length === 2) h = h.split(":")[0]; // localhost:3000
  return h === "localhost" || h === "127.0.0.1" || h === "::1" || h.endsWith(".localhost") || h === "0.0.0.0";
}

/** Ads id and label from the server's settings; label is null when missing or malformed. */
export function adsConfig(env = {}) {
  const rawId = String(env.GOOGLE_ADS_ID || "").trim();
  const adsId = ADS_ID.test(rawId) ? rawId : DEFAULT_GOOGLE_ADS_ID;
  const rawLabel = String(env.GOOGLE_ADS_PURCHASE_LABEL || "").trim();
  const label = ADS_LABEL.test(rawLabel) ? rawLabel : null;
  return {
    adsId,
    adsIdFromEnv: Boolean(rawId) && ADS_ID.test(rawId),
    adsIdInvalid: Boolean(rawId) && !ADS_ID.test(rawId),
    label,
    labelInvalid: Boolean(rawLabel) && !label,
    sendTo: label ? `${adsId}/${label}` : null,
  };
}

const REASON = {
  no_orders: "No paid order was found for this checkout.",
  not_paid: "Stripe has not confirmed the payment for every part of this order.",
  no_paid_time: "The order has no payment time, so it cannot be checked against the 24 hour limit.",
  payment_time_unknown: "Stripe's payment time could not be read, so the 24 hour limit cannot be checked.",
  too_old: "The payment was more than 24 hours ago (an old confirmation link opened again).",
  test_order: "Test order: a Stripe test payment, a stand-in order without Stripe, or the site running on this computer.",
  staff_order: "Placed or opened by a staff / admin account.",
  staff_unknown: "Could not check whether a staff / admin account placed or opened this order.",
  label_missing: "GOOGLE_ADS_PURCHASE_LABEL is not set on the server, so Google Ads receives no purchase conversions.",
  label_invalid: "GOOGLE_ADS_PURCHASE_LABEL is set but does not look like a conversion label, so nothing is reported.",
  already_reported: "This checkout was already reported to Google Ads once.",
};

/**
 * Whether a checkout is reported to Google Ads, and what with.
 *   orders          the saved order document(s) of the checkout (server data)
 *   config          adsConfig(process.env)
 *   localRequest    the request came to localhost (or the site runs on this computer)
 *   staff           true when a staff / admin account placed or opened the order; null when that
 *                   could not be checked (blocks the report: a staff test is never risked)
 *   paymentTimeMs   when Stripe took the payment (ms). undefined: use the order's paidAt /
 *                   confirmedAt / createdAt; null: Stripe's time could not be read (blocks).
 *                   The order's paidAt is when it was SAVED, which can be days after the payment
 *                   (webhook retries, an old success link), so the server passes Stripe's time.
 *   alreadyReported true / false when known (dry run); null in live mode, where the create() decides
 * Returns { wouldReport, purchase, reasons: [{ code, message }], payload, checkoutId, valueCents }.
 * purchase: the Merchant Center "purchase" event may be sent (everything but the label is fine).
 */
export function decideAdConversion({ orders, config, now = Date.now(), localRequest = false, staff = false, paymentTimeMs, alreadyReported = null } = {}) {
  const list = Array.isArray(orders) ? orders.filter(Boolean) : [];
  const reasons = [];
  const add = (code) => reasons.push({ code, message: REASON[code] });
  const cfg = config || adsConfig({});

  if (!list.length) add("no_orders");
  else if (!list.every((o) => o.paymentStatus === "paid")) add("not_paid");

  if (list.length) {
    if (paymentTimeMs === null) add("payment_time_unknown");
    else if (typeof paymentTimeMs === "number" && Number.isFinite(paymentTimeMs)) {
      if (now - paymentTimeMs > REPORT_WINDOW_MS) add("too_old");
    } else {
      const times = list.map((o) => timeOf(o.paidAt) ?? timeOf(o.confirmedAt) ?? timeOf(o.createdAt)).filter((t) => t !== null);
      if (!times.length) add("no_paid_time");
      else if (now - Math.min(...times) > REPORT_WINDOW_MS) add("too_old");
    }
  }
  if (isTestCheckout(list, { localRequest })) add("test_order");
  if (staff === true) add("staff_order");
  else if (staff !== false) add("staff_unknown");
  if (alreadyReported === true) add("already_reported");
  if (!cfg.label) add(cfg.labelInvalid ? "label_invalid" : "label_missing");

  const checkoutId = checkoutIdOf(list);
  const valueCents = conversionValueCents(list);
  const transactionId = String(list[0]?.orderCode || checkoutId || "");
  const payload = list.length
    ? { sendTo: cfg.sendTo, value: valueCents / 100, currency: AD_CURRENCY, transactionId }
    : null;
  const blocking = reasons.filter((r) => r.code !== "label_missing" && r.code !== "label_invalid");
  return {
    wouldReport: reasons.length === 0,
    purchase: blocking.length === 0,
    reasons,
    payload,
    checkoutId,
    valueCents,
  };
}

/**
 * The gtag events the browser sends for a confirmed checkout (also used by Admin → Tracking's dry
 * run, so it shows exactly what a real order sends).
 *   adConversion  the server's answer: { report, sendTo, value, currency, transactionId, purchase }
 *   orders        the confirmed order documents (for items, tax and shipping of the purchase event)
 *   itemOf        turns a cart / order line into a Google item
 *   attribution   the browser's saved ad-click details (optional)
 * Returns [[eventName, params], ...]: the Ads "conversion" first (when reported), then "purchase".
 */
export function buildPurchaseEvents({ adConversion, orders = [], itemOf = null, attribution = null, merchantTagId = MERCHANT_TAG_ID } = {}) {
  const a = adConversion || {};
  const out = [];
  if (!a.report && !a.purchase) return out;
  const transactionId = String(a.transactionId || "");
  const value = Math.round((Number(a.value) || 0) * 100) / 100;
  const currency = a.currency || AD_CURRENCY;
  if (a.report && a.sendTo) {
    out.push(["conversion", { send_to: a.sendTo, value, currency, transaction_id: transactionId }]);
  }
  const list = Array.isArray(orders) ? orders : [];
  const parent = list.find((o) => o && o.parentTotals)?.parentTotals || null;
  const sum = (k) => (parent ? toCents(parent[k]) : list.reduce((n, o) => n + toCents(o?.totals?.[k]), 0)) / 100;
  const items = typeof itemOf === "function" ? list.flatMap((o) => (o?.items || []).map(itemOf)) : [];
  const coupon = list[0]?.promoCode?.code ? String(list[0].promoCode.code) : "";
  out.push(["purchase", {
    send_to: merchantTagId,
    transaction_id: transactionId,
    currency,
    value, // products after discounts; tax and shipping are separate
    tax: sum("tax"),
    shipping: sum("shipping"),
    ...(coupon ? { coupon } : {}),
    ...(attribution?.utm_source ? { utm_source: attribution.utm_source } : {}),
    ...(attribution?.utm_medium ? { utm_medium: attribution.utm_medium } : {}),
    ...(attribution?.utm_campaign ? { utm_campaign: attribution.utm_campaign } : {}),
    items,
  }]);
  return out;
}

// ------------------------------------------------------------------------------------------------
// Ad-click details (attribution)

export const CLICK_ID_KEYS = ["gclid", "gbraid", "wbraid"];
export const UTM_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content"];
export const ATTRIBUTION_KEYS = [...CLICK_ID_KEYS, ...UTM_KEYS];

const CLICK_ID = /^[A-Za-z0-9_\-.~]{1,300}$/;
const UTM_MAX = 150;
const PATH_MAX = 300;

function cleanUtm(v) {
  if (typeof v !== "string") return "";
  // Letters (any language), digits, spaces and common punctuation only; no quotes, < > or slashes
  // that could turn into markup or paths anywhere the value is shown.
  return v.normalize("NFC").replace(/[^\p{L}\p{N} _\-.~+:,|()&%!?@#=]/gu, "").replace(/\s+/g, " ").trim().slice(0, UTM_MAX);
}

function cleanPath(v) {
  if (typeof v !== "string" || !v.startsWith("/") || v.startsWith("//")) return "";
  const p = v.split(/[?#]/)[0];
  return /^\/[A-Za-z0-9/_\-.~%]*$/.test(p) ? p.slice(0, PATH_MAX) : "";
}

/**
 * Ad-click details as saved on an order, or null. Only known keys, strings, capped lengths and
 * safe characters; details older than 90 days, or without any ad click / campaign tag, give null.
 */
export function sanitizeAttribution(raw, now = Date.now()) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const out = {};
  for (const k of CLICK_ID_KEYS) {
    const v = typeof raw[k] === "string" ? raw[k].trim() : "";
    if (v && CLICK_ID.test(v)) out[k] = v;
  }
  for (const k of UTM_KEYS) {
    const v = cleanUtm(raw[k]);
    if (v) out[k] = v;
  }
  if (!Object.keys(out).length) return null;
  const path = cleanPath(raw.landingPath);
  if (path) out.landingPath = path;
  const at = typeof raw.capturedAt === "string" && raw.capturedAt.length <= 40 ? Date.parse(raw.capturedAt) : NaN;
  if (Number.isFinite(at)) {
    if (now - at > ATTRIBUTION_MAX_AGE_MS) return null;
    if (at <= now + 5 * 60 * 1000) out.capturedAt = new Date(at).toISOString();
  }
  return out;
}

/** Ad-click details in a page address, or null when it carries none. */
export function attributionFromUrl(search, pathname, now = Date.now()) {
  let params;
  try {
    params = new URLSearchParams(search || "");
  } catch {
    return null;
  }
  const found = {};
  for (const k of ATTRIBUTION_KEYS) {
    const v = params.get(k);
    if (v) found[k] = v;
  }
  if (!Object.keys(found).length) return null;
  return sanitizeAttribution({ ...found, landingPath: pathname || "/", capturedAt: new Date(now).toISOString() }, now);
}

/** True when the details came from a Google Ads click (gclid / gbraid / wbraid). */
export const isGoogleAdsClick = (a) => Boolean(a && (a.gclid || a.gbraid || a.wbraid));

/** One line for staff: "Came from Google Ads · campaign …" / "Came from newsletter / email". */
export function attributionSummary(a) {
  if (!a || typeof a !== "object") return null;
  const parts = [];
  if (isGoogleAdsClick(a)) parts.push("Came from Google Ads");
  else if (a.utm_source || a.utm_medium) parts.push(`Came from ${[a.utm_source, a.utm_medium].filter(Boolean).join(" / ")}`);
  else return null;
  if (isGoogleAdsClick(a) && (a.utm_source || a.utm_medium)) parts.push(`source ${[a.utm_source, a.utm_medium].filter(Boolean).join(" / ")}`);
  if (a.utm_campaign) parts.push(`campaign ${a.utm_campaign}`);
  if (a.utm_term) parts.push(`keyword ${a.utm_term}`);
  return parts.join(" · ");
}
