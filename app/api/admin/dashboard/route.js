// Admin dashboard: sales, orders and work waiting, worked out here so the browser downloads one
// small summary instead of every order (lib/admin-dashboard.js has the rules).
//   GET ?days=7|30|90[&fresh=1]  (full admins only)
// Read only. The orders are kept for a minute so opening the dashboard again or switching the
// period is instant; fresh=1 (the Refresh button) reads them again.
import { requireAdmin } from "@/lib/admin-auth";
import { adminDb } from "@/lib/firebase-admin";
import { DAY_MS, DASHBOARD_RANGES, summarizeDashboard, toMs } from "@/lib/admin-dashboard";
import { applyBlanksOverlay } from "@/lib/blanks-ordered-store";

const noStore = { "Cache-Control": "no-store" };
const TTL_MS = 60 * 1000;
const memo = globalThis.__apexDashboard || (globalThis.__apexDashboard = { at: 0, orders: null, abandoned: [], inflight: null });

// Only what the figures need: the large mockup and artwork data stays on the server.
const FIELDS = [
  "id", "paymentStatus", "paymentMethod", "status", "parentOrderId", "orderCode", "orderType", "splitType",
  "isApparel", "isCustom", "isInHouse", "isProducedInHouse", "productionType", "totals", "parentTotals",
  "paidAt", "createdAt", "sinaliteReviewURL", "sinaliteProofStatus", "sinaliteOrderId", "trackingNumber", "shippingTrackingNumber", "sinaliteTrackingNumber", "ssOrder", "ssOrders", "blanksOrdered",
  "shippingAddress.ShipFName", "shippingAddress.ShipLName", "shippingAddress.ShipCompany",
  "items",
];

// Item fields the figures read (product names, prices, quantities, what kind of item it is).
const ITEM_KEYS = ["name", "price", "quantity", "isApparel", "category", "supplier", "productId", "isCustom", "categoryId", "selectedSizes", "sizeBreakdown", "isEmbroidery", "embroiderySetupFee", "sidesPages", "customPrintSizes", "decorationMethod"];
// Large values (mockup views, artwork lists, proof files) are kept only as "present".
const FLAG_KEYS = ["apparelViews", "garmentViews", "artworkFiles", "reviewURL", "reviewFILE"];
const slimItem = (i) => Object.fromEntries([
  ...ITEM_KEYS.filter((k) => i?.[k] !== undefined).map((k) => [k, i[k]]),
  // apparelViews / garmentViews mark apparel even when empty (as isApparelItem reads them).
  ...FLAG_KEYS.filter((k) => (Array.isArray(i?.[k]) ? i[k].length > 0 || k === "apparelViews" || k === "garmentViews" : Boolean(i?.[k]))).map((k) => [k, true]),
]);

async function load(fresh = false) {
  if (!fresh && memo.orders && Date.now() - memo.at < TTL_MS) return memo;
  if (memo.inflight) return memo.inflight;
  memo.inflight = (async () => {
    const [ordersSnap, abandonedSnap] = await Promise.all([
      adminDb.collection("orders").select(...FIELDS).get(),
      // Unfinished checkouts of the last 91 days (the longest range is 90); a checkout being turned
      // into an order right now (finalizingAt) is not abandoned.
      adminDb.collection("pendingOrders").where("createdAt", ">=", new Date(Date.now() - 91 * DAY_MS)).select("createdAt", "finalizingAt").get(),
    ]);
    memo.orders = ordersSnap.docs.map((d) => {
      const o = d.data();
      return { ...o, id: d.id, items: Array.isArray(o.items) ? o.items.map(slimItem) : [] };
    });
    memo.abandoned = abandonedSnap.docs.filter((d) => !d.get("finalizingAt")).map((d) => toMs(d.get("createdAt"))).filter(Number.isFinite);
    memo.at = Date.now();
    return memo;
  })().finally(() => { memo.inflight = null; });
  return memo.inflight;
}

export async function GET(req) {
  const authError = await requireAdmin(req);
  if (authError) return authError;
  if (!adminDb) return Response.json({ error: "The database is not set up on this server." }, { status: 503, headers: noStore });
  const params = new URL(req.url).searchParams;
  const days = parseInt(params.get("days"), 10);
  try {
    const { orders, abandoned, at } = await load(params.get("fresh") === "1");
    // On this computer "Blanks Ordered" marks are local (lib/blanks-ordered-store.js); none in production.
    const summary = summarizeDashboard({ orders: await applyBlanksOverlay(orders), abandoned, days: DASHBOARD_RANGES.includes(days) ? days : 30 });
    return Response.json({ ...summary, updatedAt: new Date(at).toISOString() }, { headers: noStore });
  } catch (e) {
    console.error("[dashboard] failed:", e.message);
    return Response.json({ error: "Could not load the dashboard figures." }, { status: 500, headers: noStore });
  }
}
