// Encrypt API keys before they are stored (server only). AES-256-GCM.
//
// Key: SETTINGS_ENCRYPTION_KEY (any long random string) when set; otherwise a key derived
// from the Firebase service-account private key, which only the server has. If that key
// changes (e.g. the service account is rotated), stored values can't be decrypted and the
// keys simply need to be entered again in Admin → Settings.
import crypto from "node:crypto";

const PREFIX = "enc:v1:";

function encryptionKey() {
  const explicit = (process.env.SETTINGS_ENCRYPTION_KEY || "").trim();
  let material = explicit;
  if (!material) {
    const raw = process.env.FIREBASE_SERVICE_ACCOUNT_KEY || "";
    try {
      material = JSON.parse(raw).private_key || "";
    } catch {
      material = raw;
    }
  }
  if (!material) throw new Error("No server secret is available to encrypt settings (set SETTINGS_ENCRYPTION_KEY).");
  return crypto.createHash("sha256").update(`apex-settings-v1:${material}`).digest();
}

export function encryptSecret(plain) {
  const value = String(plain ?? "");
  if (!value) return "";
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const ct = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return PREFIX + Buffer.concat([iv, tag, ct]).toString("base64");
}

/** Returns "" when the value is empty or can't be decrypted with the current key. */
export function decryptSecret(stored) {
  const value = String(stored ?? "");
  if (!value.startsWith(PREFIX)) return "";
  try {
    const buf = Buffer.from(value.slice(PREFIX.length), "base64");
    const decipher = crypto.createDecipheriv("aes-256-gcm", encryptionKey(), buf.subarray(0, 12));
    decipher.setAuthTag(buf.subarray(12, 28));
    return Buffer.concat([decipher.update(buf.subarray(28)), decipher.final()]).toString("utf8");
  } catch {
    return "";
  }
}

/** "1234••••5678" style mask for showing that a key is saved. */
export function maskSecret(value) {
  const v = String(value || "");
  if (!v) return "";
  if (v.length <= 8) return "••••••••";
  return `${v.slice(0, 3)}••••••••${v.slice(-3)}`;
}
