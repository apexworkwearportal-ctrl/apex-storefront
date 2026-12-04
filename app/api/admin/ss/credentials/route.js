// Admin: S&S Activewear API keys (Admin → Settings).
//   GET    -> { configured, source, accountMasked, hasApiKey, storeMode }   (never the keys)
//   POST   { accountNumber, apiKey? } -> checks the keys with S&S, then saves them encrypted
//   DELETE -> removes the saved keys (the .env fallback, if any, still applies)
import { requireAdmin } from "@/lib/admin-auth";
import { clearSsCredentials, getSsCredentials, saveSsCredentials, ssStoreMode } from "@/lib/ss-store";
import { resetSsApiCache } from "@/lib/ss-api";
import { maskSecret } from "@/lib/secret-box";

const DEFAULT_BASE = "https://api-ca.ssactivewear.com/v2";

async function status() {
  const c = await getSsCredentials();
  return {
    configured: Boolean(c.account && c.apiKey),
    source: c.source, // settings | env | none | unreadable
    accountMasked: maskSecret(c.account),
    hasApiKey: Boolean(c.apiKey),
    updatedAt: c.updatedAt,
    storeMode: ssStoreMode(),
  };
}

// One read-only request to confirm S&S accepts the keys.
async function checkKeys(account, apiKey) {
  const base = (process.env.SS_API_BASE || DEFAULT_BASE).trim().replace(/\/+$/, "");
  const res = await fetch(`${base}/Brands/?mediatype=json`, {
    headers: { Authorization: `Basic ${Buffer.from(`${account}:${apiKey}`).toString("base64")}`, Accept: "application/json" },
    cache: "no-store",
  });
  if (res.status === 401 || res.status === 403) return "S&S rejected this account number / API key.";
  if (res.status === 429) return "S&S rate limit reached. Try again in a minute.";
  if (!res.ok) return `S&S didn't respond as expected (${res.status}). Try again later.`;
  return "";
}

export async function GET(req) {
  const authError = await requireAdmin(req);
  if (authError) return authError;
  try {
    return Response.json(await status(), { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return Response.json({ error: err.message || "Could not load S&S keys." }, { status: 500 });
  }
}

export async function POST(req) {
  const authError = await requireAdmin(req);
  if (authError) return authError;
  let body;
  try { body = await req.json(); } catch { return Response.json({ error: "Invalid request body" }, { status: 400 }); }
  const accountNumber = String(body?.accountNumber || "").trim();
  let apiKey = String(body?.apiKey || "").trim();
  if (!/^[A-Za-z0-9-]{3,40}$/.test(accountNumber)) return Response.json({ error: "Enter your S&S account number." }, { status: 400 });
  if (apiKey && !/^[A-Za-z0-9-]{8,128}$/.test(apiKey)) return Response.json({ error: "That API key doesn't look right." }, { status: 400 });

  try {
    if (!apiKey) {
      // Keep the saved key; only allowed when one is already saved in Settings.
      const current = await getSsCredentials();
      if (current.source !== "settings" || !current.apiKey) return Response.json({ error: "Enter the S&S API key." }, { status: 400 });
      apiKey = current.apiKey;
    }
    const problem = await checkKeys(accountNumber, apiKey);
    if (problem) return Response.json({ error: problem }, { status: 400 });
    await saveSsCredentials({ accountNumber, apiKey });
    resetSsApiCache();
    return Response.json({ ...(await status()), message: "S&S keys checked and saved." });
  } catch (err) {
    return Response.json({ error: err.message || "Could not save S&S keys." }, { status: 500 });
  }
}

export async function DELETE(req) {
  const authError = await requireAdmin(req);
  if (authError) return authError;
  try {
    await clearSsCredentials();
    resetSsApiCache();
    return Response.json(await status());
  } catch (err) {
    return Response.json({ error: err.message || "Could not remove S&S keys." }, { status: 500 });
  }
}
