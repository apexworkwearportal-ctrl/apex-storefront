// Daily job (Vercel Cron, see vercel.json): asks eShipper where every real label still on its way
// is (READ ONLY, GET /api/v2/track/{orderId}) and moves an order to "Delivered" once eShipper says
// it was delivered, and emails the customer once (not on this computer). See lib/eshipper-tracking.js. Orders are also checked when
// their admin page is opened, and with "Check delivery now".
// Vercel calls it with "Authorization: Bearer <CRON_SECRET>"; on this computer the dev job token works
// (and the results go to the local file, never the live database).
import crypto from "crypto";
import { devTokenOk } from "@/lib/local-preview";
import { eshipperConfigured } from "@/lib/eshipper";
import { runTrackingChecks } from "@/lib/eshipper-tracking";

// runTrackingChecks starts no new look-up after 240 s (each waits at most 10 s), so a run ends in time.
export const maxDuration = 300;

function secretOk(req) {
  const auth = req.headers.get("authorization") || "";
  const provided = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
  const expected = process.env.CRON_SECRET || "";
  if (expected.length < 24 || !provided) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export async function GET(req) {
  if (!secretOk(req) && !(await devTokenOk(req))) return Response.json({ error: "Unauthorized" }, { status: 401 });
  try {
    if (!(await eshipperConfigured())) return Response.json({ skipped: "No eShipper login is set." }, { headers: { "Cache-Control": "no-store" } });
    const r = await runTrackingChecks();
    console.log("[cron eshipper-tracking]", JSON.stringify(r));
    return Response.json(r, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("[cron eshipper-tracking] failed:", e?.message || e);
    return Response.json({ error: "The check failed." }, { status: 500 });
  }
}
