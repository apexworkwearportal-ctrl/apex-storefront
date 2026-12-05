// Admin: Google Merchant connection (Admin → Settings).
//   GET    → { connected, merchantId, clientEmail, projectId, check }   (never the key)
//   POST   { merchantId, keyFile (the JSON file's text) } → signs in to Google to check the key,
//          saves it encrypted, then checks read access to the Merchant Center account
//   DELETE → removes the saved key
import { requireAdmin } from "@/lib/admin-auth";
import { clearGoogleConnection, getGoogleConnection, merchantStoreMode, saveGoogleConnection } from "@/lib/merchant-store";
import { getAccessToken, MerchantApiError, testMerchantConnection } from "@/lib/google-merchant-api";
import { resetMerchantStatusCache } from "@/lib/merchant-status";

const noStore = { "Cache-Control": "no-store" };

async function status(check) {
  const c = await getGoogleConnection();
  return {
    connected: c.status === "connected",
    unreadable: c.status === "unreadable",
    merchantId: c.merchantId,
    clientEmail: c.clientEmail || "",
    projectId: c.projectId || "",
    updatedAt: c.updatedAt || null,
    storeMode: merchantStoreMode(),
    ...(check ? { check } : {}),
  };
}

async function accessCheck(conn) {
  try {
    const r = await testMerchantConnection(conn);
    return { ok: true, message: r.sampleCount ? "Connected: products are readable." : "Connected. No products found in this account yet." };
  } catch (e) {
    return { ok: false, reason: e.reason || "", message: e.message };
  }
}

export async function GET(req) {
  const authError = await requireAdmin(req);
  if (authError) return authError;
  try {
    const url = new URL(req.url);
    let check = null;
    if (url.searchParams.get("check") === "1") {
      const conn = await getGoogleConnection();
      if (conn.status === "connected") check = await accessCheck(conn);
    }
    return Response.json(await status(check), { headers: noStore });
  } catch (e) {
    return Response.json({ error: e.message || "Could not load the Google connection." }, { status: 500, headers: noStore });
  }
}

export async function POST(req) {
  const authError = await requireAdmin(req);
  if (authError) return authError;
  let body;
  try { body = await req.json(); } catch { return Response.json({ error: "Invalid request body" }, { status: 400, headers: noStore }); }

  const merchantId = String(body?.merchantId || "").trim();
  if (!/^\d{5,20}$/.test(merchantId)) {
    console.warn("[merchant] connection save: invalid account ID (length", merchantId.length, ")");
    return Response.json({ error: "Enter your Merchant Center account ID (numbers only)." }, { status: 400, headers: noStore });
  }

  let serviceAccount = null;
  if (body?.keyFile) {
    if (String(body.keyFile).length > 20000) return Response.json({ error: "That file is too large to be a Google key file." }, { status: 400, headers: noStore });
    try { serviceAccount = JSON.parse(body.keyFile); } catch { /* handled below */ }
    if (serviceAccount?.type !== "service_account" || !/@.+\.iam\.gserviceaccount\.com$/.test(serviceAccount?.client_email || "")
      || !String(serviceAccount?.private_key || "").includes("PRIVATE KEY")) {
      return Response.json({ error: "That isn't a Google Cloud service-account key file (.json)." }, { status: 400, headers: noStore });
    }
  } else {
    const current = await getGoogleConnection();
    if (current.status !== "connected") return Response.json({ error: "Choose the key file (.json) you downloaded from Google Cloud." }, { status: 400, headers: noStore });
    serviceAccount = current.serviceAccount; // only the account ID changes
  }

  try {
    await getAccessToken(serviceAccount); // proves the key is valid before it's saved
    await saveGoogleConnection({ merchantId, serviceAccount });
    resetMerchantStatusCache();
    const conn = await getGoogleConnection();
    return Response.json(await status(await accessCheck(conn)), { headers: noStore });
  } catch (e) {
    const code = e instanceof MerchantApiError ? e.status : 500;
    return Response.json({ error: e.message || "Could not save the Google connection." }, { status: code >= 400 && code < 600 ? code : 500, headers: noStore });
  }
}

export async function DELETE(req) {
  const authError = await requireAdmin(req);
  if (authError) return authError;
  try {
    await clearGoogleConnection();
    resetMerchantStatusCache();
    return Response.json(await status(), { headers: noStore });
  } catch (e) {
    return Response.json({ error: e.message || "Could not remove the connection." }, { status: 500, headers: noStore });
  }
}
