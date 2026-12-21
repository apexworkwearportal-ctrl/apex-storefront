// Admin → Tracking: Google Ads conversion setup checks, the last 50 reported conversions, and a
// dry run of the server's decision for a made-up order. Full admins only. Read only: nothing is
// written and nothing is sent to Google.
//   GET                       status + recent adConversions
//   GET ?simulate=1           + the server decision for lib/tracking-sample.js's order
import { requireAdmin } from "@/lib/admin-auth";
import { adminDb } from "@/lib/firebase-admin";
import { AD_CONVERSIONS } from "@/lib/ad-conversion-server";
import { MERCHANT_TAG_ID, adsConfig, decideAdConversion } from "@/lib/ad-conversion";
import { sampleCheckout } from "@/lib/tracking-sample";

const noStore = { "Cache-Control": "no-store" };

export async function GET(req) {
  const authError = await requireAdmin(req);
  if (authError) return authError;
  const config = adsConfig(process.env);
  const status = {
    adsId: config.adsId,
    adsIdFromEnv: config.adsIdFromEnv,
    adsIdInvalid: config.adsIdInvalid,
    labelSet: Boolean(config.label),
    labelInvalid: config.labelInvalid,
    sendTo: config.sendTo, // public anyway: it is in every conversion the browser sends
    merchantTagId: MERCHANT_TAG_ID,
    tagsLoaded: [config.adsId, MERCHANT_TAG_ID],
    oldThankYouPage: "/checkout/success redirects to /order/confirmed",
  };

  let conversions = [];
  let conversionsError = "";
  if (adminDb) {
    try {
      const snap = await adminDb.collection(AD_CONVERSIONS).orderBy("createdAt", "desc").limit(50).get();
      conversions = snap.docs.map((d) => {
        const x = d.data();
        return {
          id: d.id,
          orderCode: String(x.orderCode || ""),
          value: Number(x.value) || 0,
          currency: String(x.currency || "CAD"),
          createdAt: typeof x.createdAt === "string" ? x.createdAt : "",
          hadGclid: Boolean(x.hadGclid),
          hadAdClick: Boolean(x.hadAdClick ?? x.hadGclid),
          source: String(x.source || ""),
        };
      });
    } catch (e) {
      console.error("[admin/tracking] could not read conversions:", e.message);
      conversionsError = "Could not read the reported conversions.";
    }
  } else {
    conversionsError = "The database is not set up on this server.";
  }

  const body = { status, conversions, conversionsError };
  if (new URL(req.url).searchParams.get("simulate") === "1") {
    const orders = sampleCheckout();
    const d = decideAdConversion({ orders, config, localRequest: false, staff: false, alreadyReported: false });
    body.simulation = {
      orders,
      wouldReport: d.wouldReport,
      wouldSendPurchase: d.purchase,
      reasons: d.reasons.map((r) => r.message),
      payload: d.payload,
    };
  }
  return Response.json(body, { headers: noStore });
}
