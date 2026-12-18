// Daily job (Vercel Cron, see vercel.json): retries moving paid orders' uploaded files from
// pending/ (deleted after 30 days) to orders/ (kept forever). See lib/upload-promote-server.js.
// Vercel calls it with "Authorization: Bearer <CRON_SECRET>"; on this computer the dev job token works.
import crypto from "crypto";
import { devTokenOk } from "@/lib/local-preview";
import { retryPromotions } from "@/lib/upload-promote-server";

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
    const r = await retryPromotions();
    console.log("[cron promote-uploads]", JSON.stringify(r));
    return Response.json(r, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("[cron promote-uploads] failed:", e?.message || e);
    return Response.json({ error: "The retry failed." }, { status: 500 });
  }
}
