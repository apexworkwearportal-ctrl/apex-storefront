// Google Merchant API client (server only). Lists products and their status, and runs
// performance / price-insight reports. It never creates, changes or deletes products.
// The one exception to read-only is registerCloudProject(): the one-time "developer
// registration" Google requires, run only when an admin clicks "Register" in Admin → Settings.
//
// Signs in with the service-account key saved in Admin → Settings (OAuth 2.0 JWT bearer flow,
// scope "content"), using Node's crypto — no extra packages.
import crypto from "node:crypto";
import { getGoogleConnection } from "@/lib/merchant-store";

const BASE = "https://merchantapi.googleapis.com";
const SCOPE = "https://www.googleapis.com/auth/content";
const TOKEN_URL = "https://oauth2.googleapis.com/token";

export class MerchantApiError extends Error {
  constructor(message, status = 500, reason = "") {
    super(message);
    this.status = status;
    this.reason = reason;
  }
}

const b64url = (v) => Buffer.from(typeof v === "string" ? v : JSON.stringify(v)).toString("base64url");

// Access tokens per service account and scope, reused until a minute before they expire.
const tokens = new Map();

/** OAuth access token for the service account. `scope` defaults to Merchant ("content"); Search
 *  Console uses its own read-only scope with the same key (lib/search-console.js). */
export async function getAccessToken(serviceAccount, scope = SCOPE) {
  const email = serviceAccount?.client_email;
  if (!email || !serviceAccount?.private_key) throw new MerchantApiError("The Google key is missing. Upload it in Admin → Settings.", 400, "no_key");
  const cacheKey = `${email}|${scope}`;
  const cached = tokens.get(cacheKey);
  if (cached && cached.expiresAt > Date.now() + 60_000) return cached.token;

  const now = Math.floor(Date.now() / 1000);
  const unsigned = `${b64url({ alg: "RS256", typ: "JWT", ...(serviceAccount.private_key_id ? { kid: serviceAccount.private_key_id } : {}) })}.${b64url({
    iss: email, scope, aud: TOKEN_URL, iat: now, exp: now + 3600,
  })}`;
  let signature;
  try {
    signature = crypto.createSign("RSA-SHA256").update(unsigned).sign(serviceAccount.private_key).toString("base64url");
  } catch {
    throw new MerchantApiError("This doesn't look like a valid Google service-account key file.", 400, "bad_key");
  }
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${unsigned}.${signature}` }),
    cache: "no-store",
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.access_token) {
    throw new MerchantApiError(
      json.error === "invalid_grant" ? "Google rejected this key (it may have been deleted or disabled in Google Cloud)." : "Could not sign in to Google with this key.",
      401,
      "auth",
    );
  }
  tokens.set(cacheKey, { token: json.access_token, expiresAt: Date.now() + (json.expires_in || 3600) * 1000 });
  return json.access_token;
}

/** Plain-language message for a Google API error. */
function explain(status, body, path = "") {
  const msg = body?.error?.message || "";
  const reason = body?.error?.details?.find?.((d) => d.reason)?.reason || body?.error?.status || "";
  if (/registerGcp$/.test(path)) {
    // Errors from the registration call itself.
    if (/ALREADY_REGISTERED|already registered/i.test(msg + reason)) {
      return new MerchantApiError("This Cloud project is already registered (possibly with a different Merchant Center account).", 409, "already_registered");
    }
    if (status === 403 || /ADMIN|permission/i.test(msg)) {
      return new MerchantApiError("Registering needs Admin access: in Merchant Center → Settings → People and access, give the service account's email Admin access, try again, then lower it back to Standard.", 403, "needs_admin");
    }
    return new MerchantApiError(`Google couldn't register the project: ${msg || status}`, status, reason);
  }
  if (/is not registered with the merchant account|registerGcp/i.test(msg)) {
    return new MerchantApiError(
      "This Google Cloud project isn't registered with your Merchant Center account yet. Use \"Register this Cloud project\" below (one time).",
      403, "registration");
  }
  if (/has not been used|is disabled|SERVICE_DISABLED|accessNotConfigured/i.test(msg + reason)) {
    return new MerchantApiError("The Merchant API isn't turned on for this Google Cloud project. Enable \"Merchant API\" in Google Cloud → APIs & Services → Library.", 403, "api_disabled");
  }
  if (status === 401) return new MerchantApiError("Google rejected the sign-in. Re-upload the key file.", 401, "auth");
  if (status === 403) {
    return new MerchantApiError(
      "The service account can't access this Merchant Center account. In Merchant Center → Settings → People and access, add the service account's email (Standard access, plus Performance and insights for reports).",
      403, "permission");
  }
  if (status === 404) return new MerchantApiError("Merchant Center account not found. Check the account ID.", 404, "not_found");
  if (status === 429) return new MerchantApiError("Google's rate limit was reached. Try again in a minute.", 429, "rate_limit");
  return new MerchantApiError(msg || `Google returned an error (${status}).`, status, reason);
}

async function request(conn, path, { method = "GET", body, query } = {}) {
  const token = await getAccessToken(conn.serviceAccount);
  const url = new URL(`${BASE}${path}`);
  for (const [k, v] of Object.entries(query || {})) if (v !== undefined && v !== "") url.searchParams.set(k, v);
  const allowedPost = /reports:search$/.test(path) || /\/developerRegistration:registerGcp$/.test(path);
  if (method !== "GET" && !(method === "POST" && allowedPost)) {
    throw new MerchantApiError("Only read requests are allowed.", 500, "read_only"); // safety net
  }
  const res = await fetch(url, {
    method,
    headers: { Authorization: `Bearer ${token}`, Accept: "application/json", ...(body ? { "Content-Type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw explain(res.status, json, path);
  return json;
}

async function connection(explicit) {
  const conn = explicit || (await getGoogleConnection());
  if (!conn?.serviceAccount || !conn.merchantId) throw new MerchantApiError("Google Merchant isn't connected yet. Upload the key in Admin → Settings.", 400, "not_connected");
  return conn;
}

/** Every processed product in the account (all pages, up to `max`). */
export async function listMerchantProducts({ conn: explicit, max = 20000 } = {}) {
  const conn = await connection(explicit);
  const out = [];
  let pageToken = "";
  do {
    const page = await request(conn, `/products/v1/accounts/${conn.merchantId}/products`, { query: { pageSize: 1000, pageToken } });
    out.push(...(page.products || []));
    pageToken = page.nextPageToken || "";
  } while (pageToken && out.length < max);
  return out;
}

/** One page check: confirms the key works and can see the account. */
export async function testMerchantConnection(conn) {
  const page = await request(conn, `/products/v1/accounts/${conn.merchantId}/products`, { query: { pageSize: 1 } });
  return { reachable: true, sampleCount: (page.products || []).length };
}

/** Merchant Reports query (MQL). Returns result rows. */
export async function searchMerchantReport(query, { conn: explicit, max = 100000 } = {}) {
  const conn = await connection(explicit);
  const rows = [];
  let pageToken = "";
  do {
    const page = await request(conn, `/reports/v1/accounts/${conn.merchantId}/reports:search`, {
      method: "POST",
      body: { query, pageSize: 5000, ...(pageToken ? { pageToken } : {}) },
    });
    rows.push(...(page.results || []));
    pageToken = page.nextPageToken || "";
  } while (pageToken && rows.length < max);
  return rows;
}

export async function listMerchantDataSources({ conn: explicit } = {}) {
  const conn = await connection(explicit);
  const page = await request(conn, `/datasources/v1/accounts/${conn.merchantId}/dataSources`, { query: { pageSize: 100 } });
  return page.dataSources || [];
}

export const microsToNumber = (price) => (price?.amountMicros ? Number(price.amountMicros) / 1e6 : null);

/**
 * One-time developer registration: links the service account's Google Cloud project to the
 * Merchant Center account. Needs the service account to have ADMIN access in Merchant Center.
 * developerEmail (optional): a person's Google account email to get API notices (not a service account).
 */
export async function registerCloudProject({ conn: explicit, developerEmail = "" } = {}) {
  const conn = await connection(explicit);
  return request(conn, `/accounts/v1/accounts/${conn.merchantId}/developerRegistration:registerGcp`, {
    method: "POST",
    body: developerEmail ? { developerEmail } : {},
  });
}
