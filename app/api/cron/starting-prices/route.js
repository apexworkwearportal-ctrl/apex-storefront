// Daily job (Vercel Cron, see vercel.json), the once-a-day SinaLite check:
//   1. clears the cached SinaLite prices and option lists (lib/site-refresh.js);
//   2. prices every product's saved cheapest combination again and saves changed supplier costs;
//   3. reprices all products and searches SinaLite again for those whose cheapest combination is
//      about a week old, within a time budget (lib/starting-prices.js);
//   4. clears the cached pages and rebuilds every one of them, so customers only ever get pages
//      with today's prices, already built.
import crypto from "crypto";
import { after } from "next/server";
import { recheckSavedCosts, runStartingPriceJob } from "@/lib/starting-prices";
import { expireSite, pagesToWarm, siteOrigin, warmPages } from "@/lib/site-refresh";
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
    if (!ids.length) expireSite({ sinalite: true });
    const recheck = ids.length ? null : await recheckSavedCosts();
    const r = await runStartingPriceJob({ budgetMs: 150_000, onlyIds: ids.length ? ids : null });
    // Saved selections / prices may have changed: rebuild every page now.
    expireSite({ everything: true });
    const origin = siteOrigin(req);
    after(async () => {
      const t = Date.now();
      const w = await warmPages(origin, await pagesToWarm({ allProducts: true }));
      const bad = w.filter((x) => x.status !== 200);
      console.log(`[site refresh] daily: rebuilt ${w.length - bad.length}/${w.length} pages in ${Date.now() - t} ms${bad.length ? `; failed: ${bad.map((x) => x.path).join(", ")}` : ""}`);
    });
    console.log(`[starting-prices] rechecked ${recheck?.checked ?? 0} (changed ${recheck?.changed.length ?? 0}), searched ${r.searched.length}, failed ${r.failed.length}, repriced ${r.repriced}, remaining ${r.remaining} (${r.ms} ms, ${r.storeMode})`);
    return Response.json({ ok: true, storeMode: r.storeMode, recheck, searched: ids.length ? r.searched : r.searched.length, failed: r.failed, repriced: r.repriced, remaining: r.remaining, ms: r.ms });
  } catch (e) {
    console.error("[starting-prices] job failed:", e.message);
    return Response.json({ error: e.message }, { status: 500 });
  }
}
