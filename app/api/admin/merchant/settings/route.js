// Admin: Google Merchant settings (standard logo for S&S Google prices, handling times,
// whether print products join the website feed by default).
import { requireAccess, requireAdmin } from "@/lib/admin-auth";
import { getMerchantSettings, merchantStoreMode, saveMerchantSettings } from "@/lib/merchant-store";

const noStore = { "Cache-Control": "no-store" };

export async function GET(req) {
  const authError = await requireAccess(req, "merchant");
  if (authError) return authError;
  try {
    return Response.json({ settings: await getMerchantSettings(), storeMode: merchantStoreMode() }, { headers: noStore });
  } catch (e) {
    return Response.json({ error: e.message || "Could not load settings." }, { status: 500, headers: noStore });
  }
}

export async function POST(req) {
  const authError = await requireAdmin(req);
  if (authError) return authError;
  let body;
  try { body = await req.json(); } catch { return Response.json({ error: "Invalid request body" }, { status: 400, headers: noStore }); }
  try {
    return Response.json({ settings: await saveMerchantSettings(body?.settings || {}), storeMode: merchantStoreMode() }, { headers: noStore });
  } catch (e) {
    return Response.json({ error: e.message || "Could not save settings." }, { status: 500, headers: noStore });
  }
}
