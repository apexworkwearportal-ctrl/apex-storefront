// Backblaze B2 settings: pure rules shared by lib/upload-store.js, the admin integrations API and
// tests. The keys are saved encrypted in Admin → Settings → Integrations (lib/integration-secrets-
// store.js); the B2_* environment variables are only a fallback.
//
// The endpoint is checked strictly (https://s3.<region>.backblazeb2.com, region matching), so the
// server can only ever talk to Backblaze's S3 API: no SSRF through a saved setting.

export const B2_FIELDS = ["b2KeyId", "b2ApplicationKey", "b2Bucket", "b2Endpoint", "b2Region"];
export const B2_ENV_NAMES = {
  b2KeyId: "B2_KEY_ID",
  b2ApplicationKey: "B2_APPLICATION_KEY",
  b2Bucket: "B2_BUCKET",
  b2Endpoint: "B2_ENDPOINT",
  b2Region: "B2_REGION",
};

export const B2_REGION_RE = /^[a-z]{2}-[a-z]{3,12}-\d{3}$/;
const ENDPOINT_RE = /^https:\/\/s3\.([a-z]{2}-[a-z]{3,12}-\d{3})\.backblazeb2\.com\/?$/;

/** "https://s3.us-west-004.backblazeb2.com" for a region, or "" when the endpoint doesn't match it. */
export function normalizeB2Endpoint(endpoint, region) {
  const m = ENDPOINT_RE.exec(String(endpoint || "").trim());
  if (!m || m[1] !== region) return "";
  return `https://s3.${region}.backblazeb2.com`;
}

/** Checks one admin form value: { value } or { error }. */
export function cleanB2Value(field, raw) {
  if (typeof raw !== "string") return { error: "Each value must be text." };
  const v = raw.trim();
  if (field === "b2KeyId") {
    if (!/^[A-Za-z0-9]{12,40}$/.test(v)) return { error: "That B2 Key ID doesn't look right (letters and digits, like 004a1b2c3d4e5f60000000001)." };
    return { value: v };
  }
  if (field === "b2ApplicationKey") {
    if (!/^[A-Za-z0-9+/_=-]{20,100}$/.test(v)) return { error: "That B2 Application Key doesn't look right." };
    return { value: v };
  }
  if (field === "b2Bucket") {
    if (!/^[A-Za-z0-9-]{6,50}$/.test(v) || /^b2-/i.test(v)) return { error: "Bucket names are 6 to 50 letters, digits or dashes." };
    return { value: v };
  }
  if (field === "b2Region") {
    if (!B2_REGION_RE.test(v)) return { error: "Enter the region like us-west-004 or eu-central-003." };
    return { value: v };
  }
  if (field === "b2Endpoint") {
    const m = ENDPOINT_RE.exec(v);
    if (!m) return { error: "Enter the S3 endpoint like https://s3.us-west-004.backblazeb2.com." };
    return { value: `https://s3.${m[1]}.backblazeb2.com` };
  }
  return { error: "Unknown setting." };
}

/**
 * The B2 settings to use: all five saved in the admin, else all five from the environment (never a
 * mix). { config: { keyId, applicationKey, bucket, endpoint, region }, source } or
 * { config: null, source: "none" | "invalid" }.
 * secrets: getIntegrationSecrets() output ({ b2KeyId: { value, source }, … }) or null.
 */
export function resolveB2Config(secrets, env = {}) {
  const fromSettings = secrets && B2_FIELDS.every((f) => secrets[f]?.source === "settings" && secrets[f].value);
  const pick = (f) => (fromSettings ? secrets[f].value : String(env[B2_ENV_NAMES[f]] || "").trim());
  const raw = Object.fromEntries(B2_FIELDS.map((f) => [f, pick(f)]));
  if (!B2_FIELDS.every((f) => raw[f])) return { config: null, source: "none" };
  for (const f of B2_FIELDS) if (cleanB2Value(f, raw[f]).error) return { config: null, source: "invalid" };
  const endpoint = normalizeB2Endpoint(raw.b2Endpoint, raw.b2Region);
  if (!endpoint) return { config: null, source: "invalid" };
  return {
    config: { keyId: raw.b2KeyId, applicationKey: raw.b2ApplicationKey, bucket: raw.b2Bucket, endpoint, region: raw.b2Region },
    source: fromSettings ? "settings" : "env",
  };
}

/** A log-safe description of an S3 / B2 error: its name and HTTP status, never its message. */
export const safeB2Error = (e) => `${String(e?.name || "Error").replace(/[^\w]/g, "").slice(0, 40)}${e?.$metadata?.httpStatusCode ? ` (${e.$metadata.httpStatusCode})` : ""}`;
