// Admin → order page: the order's profit (what was charged, what it cost us, profit, net profit %).
// Full admins only: it holds supplier costs and margins, so it is never sent to customers or staff
// with limited access.
//   GET ?orderId=<id>  → { source: "checkout" | "estimate", computedAt, profit }
// "checkout": costs recorded when the order was placed (lib/order-costs-store.js). Otherwise an
// estimate from the order's items with today's costs and settings. Read only: nothing is saved.
import { requireAdmin } from "@/lib/admin-auth";
import { adminDb } from "@/lib/firebase-admin";
import { readOrderWithShipments } from "@/lib/eshipper-shipments-store";
import { profitForOrder } from "@/lib/order-profit-server";

const noStore = { "Cache-Control": "no-store" };

export async function GET(req) {
  const authError = await requireAdmin(req);
  if (authError) return authError;
  const orderId = String(new URL(req.url).searchParams.get("orderId") || "").trim();
  if (!orderId || orderId.length > 200 || orderId.includes("/")) {
    return Response.json({ error: "Missing order ID." }, { status: 400, headers: noStore });
  }
  if (!adminDb) return Response.json({ error: "Database unavailable." }, { status: 500, headers: noStore });
  try {
    let order = await readOrderWithShipments(orderId);
    if (!order) {
      // Awaiting payment: still in pendingOrders.
      const snap = await adminDb.collection("pendingOrders").doc(orderId).get();
      if (snap.exists) order = { id: snap.id, ...snap.data() };
    }
    if (!order) return Response.json({ error: "Order not found." }, { status: 404, headers: noStore });
    return Response.json(await profitForOrder(order), { headers: noStore });
  } catch (e) {
    console.error("[order-profit] failed:", e.message);
    return Response.json({ error: "Couldn't work out this order's profit." }, { status: 500, headers: noStore });
  }
}
