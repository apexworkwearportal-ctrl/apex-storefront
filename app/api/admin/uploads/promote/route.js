// POST /api/admin/uploads/promote [{ orderId }]: full admins only. With an orderId, keeps that
// order's uploaded files for good now (pending/ → orders/); without, runs the same retry as the
// daily cron. See lib/upload-promote-server.js.
import { requireAdmin } from "@/lib/admin-auth";
import { adminDb } from "@/lib/firebase-admin";
import { promotePaidOrderUploads, retryPromotions } from "@/lib/upload-promote-server";

export const maxDuration = 300;
const noStore = { "Cache-Control": "no-store" };

export async function POST(req) {
  const authError = await requireAdmin(req);
  if (authError) return authError;
  let body = {};
  try { body = JSON.parse((await req.text()) || "{}") || {}; } catch { body = {}; }
  const orderId = typeof body.orderId === "string" ? body.orderId.trim() : "";
  try {
    if (!orderId) return Response.json(await retryPromotions(), { headers: noStore });
    if (!/^[\w-]{1,120}$/.test(orderId) || !adminDb) return Response.json({ error: "Order not found." }, { status: 404, headers: noStore });
    const snap = await adminDb.collection("orders").doc(orderId).get();
    if (!snap.exists) return Response.json({ error: "Order not found." }, { status: 404, headers: noStore });
    const order = { id: snap.id, ...snap.data() };
    if (order.paymentStatus !== "paid") return Response.json({ error: "Only paid orders' files are kept for good." }, { status: 400, headers: noStore });
    const r = await promotePaidOrderUploads(order, { source: "admin" });
    return Response.json({ ok: r.ok !== false, promoted: r.promoted?.length || 0, already: r.already?.length || 0, missing: r.missing?.length || 0, failed: r.failed?.length || 0 }, { headers: noStore });
  } catch (e) {
    console.error("[uploads] admin promote failed:", e?.message || e);
    return Response.json({ error: "Couldn't run it. Please try again." }, { status: 500, headers: noStore });
  }
}
