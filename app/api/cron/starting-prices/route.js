// Daily job (Vercel Cron, see vercel.json), the once-a-day SinaLite check:
//   1. prices every product's saved cheapest combination again with fresh SinaLite answers and
//      saves changed supplier costs;
//   2. reprices all products and searches SinaLite again for those whose cheapest combination is
//      about a week old, within a time budget (lib/starting-prices.js).
// Pages are built live for every visitor, so there is nothing to clear or rebuild afterwards.
import crypto from "crypto";
import { recheckSavedCosts, runStartingPriceJob } from "@/lib/starting-prices";
import { devTokenOk } from "@/lib/local-preview"; // the job on this computer (dev or local preview)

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
    // ?ids=1,10 limits a run to those products (testing / one-off refresh).
    const ids = (new URL(req.url).searchParams.get("ids") || "").split(",").map((x) => x.trim()).filter(Boolean).slice(0, 50);
    const recheck = ids.length ? null : await recheckSavedCosts();
    const r = await runStartingPriceJob({ budgetMs: 150_000, onlyIds: ids.length ? ids : null });
    console.log(`[starting-prices] rechecked ${recheck?.checked ?? 0} (changed ${recheck?.changed.length ?? 0}), searched ${r.searched.length}, failed ${r.failed.length}, repriced ${r.repriced}, remaining ${r.remaining} (${r.ms} ms, ${r.storeMode})`);
    return Response.json({ ok: true, storeMode: r.storeMode, recheck, searched: ids.length ? r.searched : r.searched.length, failed: r.failed, repriced: r.repriced, remaining: r.remaining, ms: r.ms });
  } catch (e) {
    console.error("[starting-prices] job failed:", e.message);
    return Response.json({ error: e.message }, { status: 500 });
  }
}
