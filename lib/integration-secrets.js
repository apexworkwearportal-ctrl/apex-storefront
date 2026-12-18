// Rules for the secrets in Admin → Settings → Integrations (lib/integration-secrets-store.js keeps
// them). Pure functions only, shared by the store, the admin API and tests/places-address.test.mjs.

import { B2_FIELDS, cleanB2Value } from "./b2-config.js";

// The secrets kept (the names the admin API uses too). The B2 ones: lib/b2-config.js.
export const INTEGRATION_FIELDS = ["eshipperUsername", "eshipperPassword", "googlePlacesKey", ...B2_FIELDS];
/** Settings that aren't secret: the admin page may show them whole. Everything else: last 4 at most. */
export const PUBLIC_INTEGRATION_FIELDS = ["b2Bucket", "b2Endpoint", "b2Region"];

/** "••••abcd" (last 4) for a saved secret; just "••••" when it's too short to show any of it. */
export function lastFourMask(value) {
  const v = String(value || "");
  if (!v) return "";
  return v.length >= 8 ? `••••${v.slice(-4)}` : "••••";
}

const CONTROL_CHARS = /[\u0000-\u001f\u007f]/;

/**
 * Check one value from the admin form. Returns { value } or { error } (plain words).
 * Usernames: 1–200 characters, no spaces. Passwords: 1–200 characters. Google keys: 20–100 of A–Z,
 * a–z, 0–9, "-" and "_" (Google API keys look like "AIza…", 39 characters). No control characters.
 */
export function cleanIntegrationValue(field, raw) {
  if (typeof raw !== "string") return { error: "Each value must be text." };
  if (field === "eshipperUsername") {
    const v = raw.trim();
    if (!v || v.length > 200 || /\s/.test(v) || CONTROL_CHARS.test(v)) return { error: "Enter the eShipper username (no spaces, 200 characters at most)." };
    return { value: v };
  }
  if (field === "eshipperPassword") {
    if (!raw || raw.length > 200 || CONTROL_CHARS.test(raw) || !raw.trim()) return { error: "Enter the eShipper password (200 characters at most)." };
    return { value: raw };
  }
  if (B2_FIELDS.includes(field)) return cleanB2Value(field, raw);
  if (field === "googlePlacesKey") {
    const v = raw.trim();
    if (!/^[A-Za-z0-9_-]{20,100}$/.test(v)) return { error: "That Google API key doesn't look right." };
    return { value: v };
  }
  return { error: "Unknown setting." };
}

