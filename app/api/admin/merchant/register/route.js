// Admin: one-time Google "developer registration" — links the saved service account's Google
// Cloud project to the Merchant Center account. Run only when an admin clicks "Register this
// Cloud project" in Admin → Settings. Changes nothing else in Merchant Center.
//   POST { developerEmail? }
import { requireAdmin } from "@/lib/admin-auth";
import { getGoogleConnection } from "@/lib/merchant-store";
import { MerchantApiError, registerCloudProject } from "@/lib/google-merchant-api";
import { resetMerchantStatusCache } from "@/lib/merchant-status";

const noStore = { "Cache-Control": "no-store" };

export async function POST(req) {
  const authError = await requireAdmin(req);
  if (authError) return authError;
  let body = {};
  try { body = await req.json(); } catch { /* empty body is fine */ }
  const developerEmail = String(body?.developerEmail || "").trim();
  if (developerEmail && (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(developerEmail) || /gserviceaccount\.com$/i.test(developerEmail))) {
    return Response.json({ error: "Enter a person's Google account email (not the service account), or leave it empty." }, { status: 400, headers: noStore });
  }
  const conn = await getGoogleConnection();
  if (conn.status !== "connected" || !conn.merchantId) {
    return Response.json({ error: "Save the Google key and account ID first." }, { status: 400, headers: noStore });
  }
  try {
    await registerCloudProject({ conn, developerEmail });
    resetMerchantStatusCache();
    console.log("[merchant] developer registration succeeded for project", conn.projectId);
    return Response.json({
      ok: true,
      message: "Registered with Google. It can take up to 5 minutes to take effect: click Test in a few minutes."
        + (developerEmail ? ` ${developerEmail} may get an invitation email from Merchant Center to accept.` : ""),
    }, { headers: noStore });
  } catch (e) {
    console.warn("[merchant] developer registration failed:", e?.reason || "", e?.message || e);
    if (e?.reason === "already_registered") return Response.json({ ok: true, message: e.message }, { headers: noStore });
    const code = e instanceof MerchantApiError ? e.status : 500;
    return Response.json({ error: e?.message || "Could not register." }, { status: code >= 400 && code < 600 ? code : 500, headers: noStore });
  }
}
