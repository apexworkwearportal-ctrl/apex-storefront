// Daily job (Vercel Cron, see vercel.json): asks Google whether the next batch of product pages
// is in Google Search (Search Console URL Inspection, read only) and saves the answers for
// Admin → Google Search. Google allows 2,000 checks a day; this uses up to 400, oldest first,
// so every product page is re-checked every day or two.
import crypto from "crypto";
import { devTokenOk } from "@/lib/local-preview"; // the job on this computer (dev or local preview)
import { getSearchConsoleSettings } from "@/lib/search-console-store";
import { checkIndexBatch, DAILY_CHECK_LIMIT } from "@/lib/search-index";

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
    const { searchConsoleSite } = await getSearchConsoleSettings();
    if (!searchConsoleSite) return Response.json({ ok: true, skipped: "No Search Console property chosen." });
    const limit = Math.max(1, Math.min(DAILY_CHECK_LIMIT, Number(new URL(req.url).searchParams.get("limit")) || DAILY_CHECK_LIMIT));
    const r = await checkIndexBatch(searchConsoleSite, { limit, budgetMs: 240_000 });
    console.log(`[cron search-index] checked ${r.checked}, failed ${r.failed}, not checked yet ${r.notChecked}/${r.total}${r.stopped ? `, stopped: ${r.stopped}` : ""}`);
    return Response.json({ ok: true, ...r });
  } catch (e) {
    console.error("[cron search-index] failed:", e.message);
    return Response.json({ error: e.message }, { status: e.status || 500 });
  }
}
