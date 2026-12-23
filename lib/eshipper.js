// eShipper REST API v2 (server only): live courier rates, and shipping labels from the admin.
//
// Calls made:
//   POST /api/v2/authenticate { principal, credential } → bearer token (kept in memory until shortly
//        before it expires)
//   POST /api/v2/quote → rate quotes (read only: checkout, and the price check before a label)
//   PUT  /api/v2/ship → creates a REAL shipment that eShipper charges for, with its pickup
//   DELETE /api/v2/ship/cancel → cancels one
//   GET  /api/v2/ship/{orderId}/label → the label file (read only)
//   GET  /api/v2/ship/{orderId} → the shipment as eShipper has it now, with its billing (read only:
//        used to spot billing adjustments, see lib/eshipper-billing.js)
// The shipment calls are only made from app/api/admin/orders/eshipper-shipment, by an admin clicking
// "Generate Label" / "Cancel shipment", and only while "Live eShipper labels" is on (Admin →
// Settings → Integrations); otherwise that route runs in test mode and never gets here.
// PUT /api/v2/quote (creates an order at eShipper) is never called.
// Credentials: the login saved in Admin → Settings → Integrations (encrypted,
// lib/integration-secrets-store.js), otherwise ESHIPPER_USERNAME / ESHIPPER_PASSWORD from the
// environment. Errors thrown here carry a plain message for the server log only; the customer always
// sees a friendly message (lib/shipping-rates.js).
import { getEshipperLogin } from "@/lib/integration-secrets-store";
import { cancelShipmentCall, createShipmentCall, eshipperErrorMessage, labelCall, shipmentDetailsCall, trackCall } from "@/lib/eshipper-shipments";

const BASE_URL = "https://ww2.eshipper.com";
const TIMEOUT_MS = 15_000;
// The sign-in token, and which login it belongs to (a changed login drops it).
const tokenMem = globalThis.__apexEshipperToken || (globalThis.__apexEshipperToken = { token: null, until: 0, pending: null, login: "" });

/** True when there is an eShipper login to use (saved in the admin or in the environment). */
export async function eshipperConfigured() {
  return Boolean(await getEshipperLogin());
}

class EshipperError extends Error {}

async function postJson(path, body, headers = {}) {
  let res;
  try {
    res = await fetch(`${BASE_URL}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json", ...headers },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
  } catch (e) {
    throw new EshipperError(e?.name === "TimeoutError" ? "eShipper did not answer in time." : `eShipper could not be reached (${e?.message || "network error"}).`);
  }
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { /* not JSON */ }
  // The start of a failed reply, for the error message (only quote failures show it; sign-in never does).
  return { status: res.status, data, raw: res.status < 200 || res.status > 299 ? String(text || "").slice(0, 600) : "" };
}

async function signIn(login) {
  const { status, data } = await postJson("/api/v2/authenticate", { principal: login.username, credential: login.password });
  if (status < 200 || status > 299 || !data?.token) throw new EshipperError(`eShipper sign-in failed (HTTP ${status}).`);
  return data;
}

async function authenticate(login) {
  const data = await signIn(login);
  const seconds = parseInt(data.expires_in, 10);
  // Renew a minute early (or after 10 minutes when eShipper doesn't say how long it lasts).
  const life = Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : 10 * 60 * 1000;
  // Only kept when the login hasn't changed while signing in.
  if (tokenMem.login === login.fingerprint) {
    tokenMem.token = data.token;
    tokenMem.until = Date.now() + Math.max(life - 60_000, life / 2);
  }
  return data.token;
}

async function getToken(login, fresh = false) {
  if (tokenMem.login !== login.fingerprint) {
    // The login was changed in the admin (or the environment): forget the old sign-in.
    tokenMem.token = null;
    tokenMem.until = 0;
    tokenMem.pending = null;
    tokenMem.login = login.fingerprint;
  }
  if (!fresh && tokenMem.token && tokenMem.until > Date.now()) return tokenMem.token;
  if (!tokenMem.pending) {
    const pending = authenticate(login).finally(() => { if (tokenMem.pending === pending) tokenMem.pending = null; });
    tokenMem.pending = pending;
  }
  return tokenMem.pending;
}

/** Forget the sign-in token (Admin → Settings calls this after the login is changed or cleared). */
export function resetEshipperToken() {
  tokenMem.token = null;
  tokenMem.until = 0;
  tokenMem.pending = null;
  tokenMem.login = "";
}

/**
 * Admin "Test eShipper login": one POST /api/v2/authenticate with the login in use, nothing else
 * (no quote, no shipment). Returns { ok: true } or { ok: false, reason } where reason is
 * "not_configured" or "failed" (no detail from eShipper is passed on).
 */
export async function testEshipperLogin() {
  const login = await getEshipperLogin();
  if (!login) return { ok: false, reason: "not_configured" };
  try {
    await signIn(login);
    return { ok: true };
  } catch (e) {
    console.warn("[eshipper] test login failed:", e.message);
    return { ok: false, reason: "failed" };
  }
}

/**
 * Live quotes for a QuoteRequest body (lib/shipping-zones.js buildQuoteRequest).
 * Returns eShipper's quotes array; throws when not configured, on HTTP errors or a bad answer.
 */
export async function eshipperQuotes(quoteRequest) {
  const login = await getEshipperLogin();
  if (!login) throw new EshipperError("eShipper credentials are not set (Admin → Settings → Integrations, or ESHIPPER_USERNAME / ESHIPPER_PASSWORD).");
  let token = await getToken(login);
  let r = await postJson("/api/v2/quote?sort=PRICE", quoteRequest, { Authorization: `Bearer ${token}` });
  if (r.status === 401) {
    // The token ran out early: sign in again once.
    token = await getToken(login, true);
    r = await postJson("/api/v2/quote?sort=PRICE", quoteRequest, { Authorization: `Bearer ${token}` });
  }
  if (r.status < 200 || r.status > 299) {
    // eShipper's whole reason (message, field errors, carrier message, errors, or the raw reply).
    const why = eshipperErrorMessage(r.status, r.data, r.raw).replace(/^eShipper said no \(HTTP \d+\)(: )?/, "").replace(/\.$/, "");
    throw new EshipperError(`eShipper quote failed (HTTP ${r.status})${why ? `: ${why}` : ""}.`);
  }
  if (!Array.isArray(r.data?.quotes)) throw new EshipperError("eShipper sent no quotes.");
  if (Array.isArray(r.data.errors) && r.data.errors.length && !r.data.quotes.length) {
    throw new EshipperError(`eShipper returned errors: ${JSON.stringify(r.data.errors).slice(0, 300)}`);
  }
  return r.data.quotes;
}

/**
 * Runs fn(token) with a sign-in token; when eShipper says 401 (the token ran out early) it signs in
 * again and tries once more. A 401 means nothing was done, so trying again can't make a second shipment.
 */
async function withToken(fn) {
  const login = await getEshipperLogin();
  if (!login) throw new EshipperError("eShipper credentials are not set (Admin → Settings → Integrations, or ESHIPPER_USERNAME / ESHIPPER_PASSWORD).");
  try {
    return await fn(await getToken(login));
  } catch (e) {
    if (e?.status !== 401) throw e;
    return fn(await getToken(login, true));
  }
}

/** PUT /api/v2/ship: creates a REAL, billed shipment (and its pickup). See lib/eshipper-shipments.js. */
export function createShipment(request) {
  return withToken((token) => createShipmentCall(fetch, token, request));
}

/** DELETE /api/v2/ship/cancel for one eShipper order id. */
export function cancelShipment(eshipperOrderId) {
  return withToken((token) => cancelShipmentCall(fetch, token, eshipperOrderId));
}

/** The label of one shipment: { type: "PDF" | "PNG" | "ZPL" | "", bytes }. Read only. */
export function getShipmentLabel(eshipperOrderId, part = 0) {
  return withToken((token) => labelCall(fetch, token, eshipperOrderId, part));
}

/**
 * One shipment as eShipper has it now (ShippingReply with billing), or { notFound: true }. Read only.
 * timeoutMs: how long to wait for eShipper (default 20 s).
 */
export function getShipmentDetails(eshipperOrderId, { timeoutMs } = {}) {
  return withToken((token) => shipmentDetailsCall(fetch, token, eshipperOrderId, timeoutMs ? { timeoutMs } : undefined));
}

/** Where a shipment is now (GET /api/v2/track/{id}), or { notFound: true }. Read only. */
export function getShipmentTracking(eshipperOrderId, { timeoutMs } = {}) {
  return withToken((token) => trackCall(fetch, token, eshipperOrderId, timeoutMs ? { timeoutMs } : undefined));
}
