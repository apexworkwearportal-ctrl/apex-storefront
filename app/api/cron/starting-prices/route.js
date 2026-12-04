// Daily job (Vercel Cron, see vercel.json): keeps every print product's "starting from" price
// current. Reprices all products from their saved supplier cost (no SinaLite calls), then searches
// SinaLite again for the products whose cheapest combination is about a week old, within a time
// budget, so each run stays short. See lib/starting-prices.js.
import crypto from "crypto";
import fs from "fs/promises";
import path from "path";
import { runStartingPriceJob } from "@/lib/starting-prices";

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

/** Development only: the token in .data/dev-job-token (git-ignored) runs the job on localhost. */
async function devTokenOk(req) {
  if (process.env.NODE_ENV === "production") return false;
  const provided = req.headers.get("x-dev-job-token") || "";
  if (!provided) return false;
  const expected = (await fs.readFile(path.join(process.cwd(), ".data", "dev-job-token"), "utf8").catch(() => "")).trim();
  if (expected.length < 32) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export async function GET(req) {
  if (!secretOk(req) && !(await devTokenOk(req))) return Response.json({ error: "Unauthorized" }, { status: 401 });
  try {
    // ?ids=1,10 limits a run to those products (testing / one-off refresh).
    const ids = (new URL(req.url).searchParams.get("ids") || "").split(",").map((x) => x.trim()).filter(Boolean).slice(0, 50);
    const r = await runStartingPriceJob({ budgetMs: 220_000, onlyIds: ids.length ? ids : null });
    console.log(`[starting-prices] searched ${r.searched.length}, failed ${r.failed.length}, repriced ${r.repriced}, remaining ${r.remaining} (${r.ms} ms, ${r.storeMode})`);
    return Response.json({ ok: true, storeMode: r.storeMode, searched: ids.length ? r.searched : r.searched.length, failed: r.failed, repriced: r.repriced, remaining: r.remaining, ms: r.ms });
  } catch (e) {
    console.error("[starting-prices] job failed:", e.message);
    return Response.json({ error: e.message }, { status: 500 });
  }
}
