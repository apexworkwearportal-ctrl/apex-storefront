// Server only: which store the artwork upload routes use, and their rate limits.
//   B2 settings (Admin → Settings → Integrations, else B2_* env)  → the private Backblaze B2 bucket
//   none, on this computer                                        → the local fake store in .data/uploads
//   none (or invalid), in production                              → 503 "Uploads are not set up yet…"
// The settings come from lib/integration-secrets-store.js, which keeps them in memory for 60 s, so
// uploads don't decrypt them on every request. Nothing here ever logs or returns a setting.
import { b2Store } from "./b2.js";
import { resolveB2Config } from "./b2-config.js";
import { getIntegrationSecrets } from "./integration-secrets-store.js";
import { isLocalMachine } from "./local-preview.js";
import { createLocalStore } from "./upload-local-store.js";
import { createRateLimiter } from "./rate-limit.js";
import { UPLOADS_NOT_SET_UP_MESSAGE } from "./upload-rules.js";
import { uploadSecret } from "./upload-token.js";

let local = null;

/** { store, secret } or { error, code, status } (the JSON reply when uploads can't work). */
export async function uploadSetup(env = process.env) {
  const onThisComputer = isLocalMachine();
  let resolved = { config: null, source: "none" };
  try {
    resolved = resolveB2Config(await getIntegrationSecrets(), env);
  } catch {
    resolved = resolveB2Config(null, env);
  }
  if (resolved.config) {
    const secret = uploadSecret({ env, allowProcessKey: onThisComputer });
    if (!secret) {
      console.error("Artwork uploads: set UPLOAD_SIGNING_SECRET (at least 32 random characters)");
      return { error: UPLOADS_NOT_SET_UP_MESSAGE, code: "not_set_up", status: 503 };
    }
    return { store: b2Store(resolved.config), secret };
  }
  if (resolved.source === "invalid") console.error("Artwork uploads: a B2 setting is invalid (see Admin → Settings → Integrations)");
  if (onThisComputer) {
    const secret = uploadSecret({ env, allowProcessKey: true });
    if (!local || local.secret !== secret) local = { secret, store: createLocalStore({ secret }) };
    return local;
  }
  return { error: UPLOADS_NOT_SET_UP_MESSAGE, code: "not_set_up", status: 503 };
}

// In-memory, per server instance (see lib/rate-limit.js: Upstash / Vercel KV is better at scale).
/** Upload starts (= upload tokens issued): 30 per 10 minutes per IP. */
export const startLimiter = createRateLimiter({ limit: 30, windowMs: 10 * 60 * 1000 });
/** Bytes started: 5 GB per hour per IP (storage abuse). */
export const byteLimiter = createRateLimiter({ limit: 5 * 1024 * 1024 * 1024, windowMs: 60 * 60 * 1000 });
/** complete / abort: looser (a retried complete is normal). */
export const finishLimiter = createRateLimiter({ limit: 120, windowMs: 10 * 60 * 1000 });
/** File links: 600 per 10 minutes per IP. */
export const fileLimiter = createRateLimiter({ limit: 600, windowMs: 10 * 60 * 1000 });

export const setupFailed = (s) => Response.json({ error: s.error, code: s.code || "not_set_up" }, { status: s.status, headers: { "Cache-Control": "no-store" } });
