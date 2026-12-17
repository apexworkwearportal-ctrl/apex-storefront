// Admin → Sync operations: every scheduled and manual sync with its latest state, plus the catalogue
// figures that used to be on the dashboard. Read only, full admins only.
//   GET[?fresh=1] → { schedules, sinalite, prices, ss, catalog }
// Kept for two minutes (fresh=1, sent by the page's refresh and after a sync, reads again).
import { requireAdmin } from "@/lib/admin-auth";
import { adminDb } from "@/lib/firebase-admin";
import { listStartingPrices, startingPriceStoreMode } from "@/lib/starting-prices";
import { listSsProducts, ssStoreMode } from "@/lib/ss-store";
import { ssConfig } from "@/lib/ss-api";
import { toMs } from "@/lib/admin-dashboard";

const noStore = { "Cache-Control": "no-store" };
const TTL_MS = 2 * 60 * 1000;
const memo = globalThis.__apexOperations || (globalThis.__apexOperations = { at: 0, body: null });
const DAY = 24 * 60 * 60 * 1000;
const iso = (ms) => (Number.isFinite(ms) ? new Date(ms).toISOString() : null);

// The Vercel cron schedules (vercel.json), in UTC.
function nextUtc({ weekday = null, hour }) {
  const now = new Date();
  const next = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), hour, 0, 0));
  if (weekday === null) { if (next <= now) next.setUTCDate(next.getUTCDate() + 1); return next.toISOString(); }
  let add = (weekday - next.getUTCDay() + 7) % 7;
  if (add === 0 && next <= now) add = 7;
  next.setUTCDate(next.getUTCDate() + add);
  return next.toISOString();
}

function minMax(values) {
  const v = values.filter(Number.isFinite);
  return v.length ? { oldest: iso(Math.min(...v)), newest: iso(Math.max(...v)) } : { oldest: null, newest: null };
}

async function catalogPart() {
  const [prodSnap, catSnap] = await Promise.all([
    adminDb.collection("products").select("name", "sku", "isCustom", "isVisible", "needsAttention", "sinalite.name", "sinalite.sku", "sinalite.category", "pricing.auto").get(),
    adminDb.collection("categories").select("parentId").get(),
  ]);
  const products = prodSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
  const cats = new Map(catSnap.docs.map((d) => [d.id, d.data()]));
  let parents = 0, subs = 0, leafs = 0;
  for (const c of cats.values()) {
    if (!c.parentId) parents++;
    else if (!cats.get(c.parentId)?.parentId) subs++;
    else leafs++;
  }
  const attention = products.filter((p) => p.needsAttention);
  return {
    products,
    catalog: {
      products: products.length,
      synced: products.filter((p) => !p.isCustom).length,
      custom: products.filter((p) => p.isCustom).length,
      visible: products.filter((p) => p.isVisible).length,
      hidden: products.filter((p) => !p.isVisible).length,
      needsAttention: attention.length,
      attention: attention.slice(0, 8).map((p) => ({ id: p.id, name: p.name || p.sinalite?.name || p.id, sku: p.sku || p.sinalite?.sku || "", category: p.sinalite?.category || "" })),
      categories: cats.size, parents, subs, leafs,
    },
  };
}

async function sinalitePart() {
  const snap = await adminDb.collection("syncLogs").orderBy("startedAt", "desc").limit(1).get();
  const log = snap.docs[0]?.data();
  if (!log) return { lastRun: null };
  const start = toMs(log.startedAt), end = toMs(log.finishedAt);
  return { lastRun: { status: log.status || "unknown", startedAt: iso(start), seconds: Number.isFinite(end - start) ? Math.round((end - start) / 1000) : null, processed: log.productsProcessed ?? 0, failed: log.productsFailed ?? 0 } };
}

async function pricesPart(products) {
  const saved = await listStartingPrices(startingPriceStoreMode() === "local" ? null : products);
  const live = products.filter((p) => !p.isCustom && p.isVisible !== false);
  const searched = [...saved.values()].map((a) => Date.parse(a?.searchedAt));
  const priced = [...saved.values()].map((a) => Date.parse(a?.pricedAt || a?.searchedAt));
  return {
    storeMode: startingPriceStoreMode(),
    saved: saved.size,
    missing: live.filter((p) => !saved.has(String(p.id))).length,
    olderThanWeek: searched.filter((t) => Number.isFinite(t) && Date.now() - t > 7 * DAY).length,
    searched: minMax(searched),
    priced: minMax(priced),
    // The daily job should have priced something in the last two days.
    stale: !priced.some((t) => Number.isFinite(t) && Date.now() - t < 2 * DAY),
  };
}

// Only the fields the figures need (the full S&S product documents are large).
async function ssList() {
  if (ssStoreMode() === "local") return listSsProducts();
  const snap = await adminDb.collection("ss_products").select("isVisible", "lastSyncedAt", "updatedAt").get();
  return snap.docs.map((d) => d.data());
}

async function ssPart() {
  const [list, cfg] = await Promise.all([ssList(), ssConfig().catch(() => ({ configured: false }))]);
  const synced = list.map((p) => Date.parse(p.lastSyncedAt || p.updatedAt));
  return {
    storeMode: ssStoreMode(),
    connected: Boolean(cfg.configured),
    products: list.length,
    visible: list.filter((p) => p.isVisible !== false).length,
    refreshed: minMax(synced),
    olderThanWeek: synced.filter((t) => !Number.isFinite(t) || Date.now() - t > 7 * DAY).length,
  };
}

export async function GET(req) {
  const authError = await requireAdmin(req);
  if (authError) return authError;
  if (!adminDb) return Response.json({ error: "The database is not set up on this server." }, { status: 503, headers: noStore });
  if (new URL(req.url).searchParams.get("fresh") !== "1" && memo.body && Date.now() - memo.at < TTL_MS) {
    return Response.json(memo.body, { headers: noStore });
  }
  const settle = (p) => p.then((value) => ({ value }), (e) => { console.error("[operations]", e.message); return { error: true }; });
  try {
    const cat = await settle(catalogPart());
    const [sinalite, prices, ss] = await Promise.all([
      settle(sinalitePart()),
      // Live prices are read from the product documents: without them there is nothing to show.
      cat.error && startingPriceStoreMode() !== "local" ? Promise.resolve({ error: true }) : settle(pricesPart(cat.value?.products || [])),
      settle(ssPart()),
    ]);
    const part = (r) => (r.error ? { error: "Could not read this right now." } : r.value);
    const body = {
      schedules: {
        catalogue: { every: "Every week", next: nextUtc({ weekday: 0, hour: 0 }) },
        prices: { every: "Every day", next: nextUtc({ hour: 8 }) },
      },
      sinalite: part(sinalite),
      prices: part(prices),
      ss: part(ss),
      catalog: cat.error ? { error: "Could not read this right now." } : cat.value.catalog,
    };
    if (!cat.error && !sinalite.error && !prices.error && !ss.error) { memo.body = body; memo.at = Date.now(); }
    return Response.json(body, { headers: noStore });
  } catch (e) {
    console.error("[operations] failed:", e.message);
    return Response.json({ error: "Could not load the sync figures." }, { status: 500, headers: noStore });
  }
}
