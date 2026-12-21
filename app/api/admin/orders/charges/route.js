// Admin → order page: "What the customer was charged" (always shown, whatever Admin → Settings →
// "Show cost & profit breakdown on orders" says). Sell prices only, never our costs:
//   GET ?orderId=<id> → { source: "checkout" | "estimate", breakdown }
// breakdown (lib/charge-breakdown.js orderChargeBreakdown): per line the quantity, price per unit,
// line total and its parts (apparel, printing, small-order charge, printing surcharge, setup,
// rounding ...), plus the order's subtotal, discount, shipping, tax and total, with any difference
// shown. "checkout": the split saved when the order was placed; "estimate": worked out again for an
// older order. Full admins only (the garment price per piece is a fixed multiple of the supplier's
// cost). Read only: nothing is saved.
import { requireAdmin } from "@/lib/admin-auth";
import { adminDb } from "@/lib/firebase-admin";
import { readOrderWithShipments } from "@/lib/eshipper-shipments-store";
import { chargesForOrder } from "@/lib/order-profit-server";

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
      const snap = await adminDb.collection("pendingOrders").doc(orderId).get();
      if (snap.exists) order = { id: snap.id, ...snap.data() };
    }
    if (!order) return Response.json({ error: "Order not found." }, { status: 404, headers: noStore });
    return Response.json(await chargesForOrder(order), { headers: noStore });
  } catch (e) {
    console.error("[order-charges] failed:", e.message);
    return Response.json({ error: "Couldn't work out what this order was charged." }, { status: 500, headers: noStore });
  }
}
