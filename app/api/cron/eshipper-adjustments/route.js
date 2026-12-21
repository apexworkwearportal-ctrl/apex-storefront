// Daily job (Vercel Cron, see vercel.json): looks every real eShipper label up again on its check
// days (3, 7, 14, 30 and 60 days after it was made) and keeps what eShipper billed, so billing
// adjustments (reweigh, residential, address correction ...) show on the admin order page and the
// dashboard. READ ONLY at eShipper (GET /api/v2/ship/{orderId}); see lib/eshipper-billing.js.
// Vercel calls it with "Authorization: Bearer <CRON_SECRET>"; on this computer the dev job token works
// (and the results go to the local file, never the live database).
import crypto from "crypto";
import { devTokenOk } from "@/lib/local-preview";
import { eshipperConfigured } from "@/lib/eshipper";
import { runBillingChecks } from "@/lib/eshipper-billing";

// runBillingChecks starts no new look-up after 240 s (each waits at most 10 s), so a run ends in time.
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
    const r = await runBillingChecks();
    console.log("[cron eshipper-adjustments]", JSON.stringify(r));
    return Response.json(r, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("[cron eshipper-adjustments] failed:", e?.message || e);
    return Response.json({ error: "The check failed." }, { status: 500 });
  }
}
