// Admin sidebar and phone tab-bar counts, the bell's alert ids and the status dot.
//   GET → { needs, printPending, apparelOpen, abandoned, printProducts, ssAdded, alertIds, system }
// Full admins only (limited staff get the 403, and the shell then shows no counts). Read only: the
// work counts use the dashboard's rules (lib/admin-dashboard.js summarizeDashboard → todo, so they
// match the dashboard's "Needs you" rows and the Orders tabs); product totals are count() reads.
// No money is returned. Kept for a minute (orders) and five minutes (product totals).
import { requireAdmin } from "@/lib/admin-auth";
import { adminDb } from "@/lib/firebase-admin";
import { summarizeDashboard } from "@/lib/admin-dashboard";
import { loadAlerts, needsCount } from "@/lib/admin-work-queue";
import { applyBlanksOverlay } from "@/lib/blanks-ordered-store";
import { listShipmentRecords } from "@/lib/eshipper-shipments-store";
import { listSsProducts, ssStoreMode } from "@/lib/ss-store";

const noStore = { "Cache-Control": "no-store" };
const COUNT_TTL_MS = 5 * 60 * 1000;
const memo = globalThis.__apexNavCounts || (globalThis.__apexNavCounts = { at: 0, totals: null });

async function productTotals() {
  if (memo.totals && Date.now() - memo.at < COUNT_TTL_MS) return memo.totals;
  const count = (ref) => ref.count().get().then((s) => s.data().count).catch(() => null);
  const [printProducts, ssAdded] = await Promise.all([
    count(adminDb.collection("products")),
    ssStoreMode() === "local" ? listSsProducts().then((l) => l.length).catch(() => null) : count(adminDb.collection("ss_products")),
  ]);
  memo.totals = { printProducts, ssAdded };
  memo.at = Date.now();
  return memo.totals;
}

export async function GET(req) {
  const authError = await requireAdmin(req);
  if (authError) return authError;
  if (!adminDb) return Response.json({ error: "The database is not set up on this server." }, { status: 503, headers: noStore });
  try {
    const [alerts, totals] = await Promise.all([
      loadAlerts(adminDb, {
        listShipments: () => listShipmentRecords(),
        overlay: applyBlanksOverlay,
        pricesStale: Boolean(globalThis.__apexOperations?.body?.prices?.stale),
      }),
      productTotals(),
    ]);
    const { todo } = summarizeDashboard({ orders: alerts.orders, abandoned: alerts.abandoned, days: 30 });
    return Response.json({
      needs: needsCount(alerts.orders),
      printPending: todo.toSinalite,
      apparelOpen: todo.apparelOpen,
      abandoned: todo.abandoned,
      printProducts: totals.printProducts,
      ssAdded: totals.ssAdded,
      alertIds: alerts.items.map((n) => n.id),
      system: alerts.system,
    }, { headers: noStore });
  } catch (e) {
    console.error("[nav-counts] failed:", e.message);
    return Response.json({ error: "Could not load the counts." }, { status: 500, headers: noStore });
  }
}
