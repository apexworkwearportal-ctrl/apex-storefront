// Admin bell: alerts derived read-only from what is already saved (lib/admin-work-queue.js
// buildNotifications): new paid orders, artwork that needs a look, S&S blank orders accepted,
// eShipper labels made or needing a check, abandoned checkouts (one per day) and sync problems.
//   GET → { items: [{ id, kind: "orders"|"artwork"|"shipping"|"system", title, body, href, at }] }
// Full admins only. Nothing is written: "read" marks stay on the device (NotificationsPanel).
// Texts carry the order code and first name only: no amounts, costs or emails.
import { requireAdmin } from "@/lib/admin-auth";
import { adminDb } from "@/lib/firebase-admin";
import { loadAlerts } from "@/lib/admin-work-queue";
import { applyBlanksOverlay } from "@/lib/blanks-ordered-store";
import { listShipmentRecords } from "@/lib/eshipper-shipments-store";

const noStore = { "Cache-Control": "no-store" };

export async function GET(req) {
  const authError = await requireAdmin(req);
  if (authError) return authError;
  if (!adminDb) return Response.json({ error: "The database is not set up on this server." }, { status: 503, headers: noStore });
  try {
    const { items } = await loadAlerts(adminDb, {
      listShipments: () => listShipmentRecords(),
      overlay: applyBlanksOverlay,
      pricesStale: Boolean(globalThis.__apexOperations?.body?.prices?.stale),
    });
    return Response.json({ items }, { headers: noStore });
  } catch (e) {
    console.error("[notifications] failed:", e.message);
    return Response.json({ error: "Could not load the alerts." }, { status: 500, headers: noStore });
  }
}
