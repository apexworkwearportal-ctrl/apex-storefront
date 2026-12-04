// Admin: (re)send the status email for an apparel order's current status, e.g. after a failed send.
// POST { preview?: true }. Records the notification only after the provider accepts it.
import { requireAdmin, verifyAdmin } from "@/lib/admin-auth";
import { adminDb } from "@/lib/firebase-admin";
import { FieldValue } from "firebase-admin/firestore";
import { sendEmailWithFallback } from "@/lib/emails";
import { buildApparelStatusEmail } from "@/lib/apparel-orders";

export async function POST(req, { params }) {
  const authError = await requireAdmin(req);
  if (authError) return authError;
  const admin = await verifyAdmin(req).catch(() => null);
  const { id } = await params;
  let body = {};
  try { body = await req.json(); } catch { /* empty body is fine */ }
  if (!id || id.includes("/")) return Response.json({ error: "Missing order ID." }, { status: 400 });
  if (!adminDb) return Response.json({ error: "Database unavailable." }, { status: 500 });

  const ref = adminDb.collection("orders").doc(id);
  const snap = await ref.get();
  if (!snap.exists) return Response.json({ error: "Order not found." }, { status: 404 });
  const order = { id: snap.id, ...snap.data() };
  const email = buildApparelStatusEmail(order, order.status);
  if (body?.preview) return Response.json({ preview: true, email });
  if (!email.to) return Response.json({ error: "This order has no customer email." }, { status: 400 });

  let res;
  try { res = await sendEmailWithFallback(email); } catch (e) { res = { success: false, error: e.message }; }
  if (!res?.success) {
    return Response.json({ sent: false, error: String(res?.error?.message || res?.error || "Email failed") }, { status: 502 });
  }
  const at = new Date();
  await ref.update({
    customerNotifiedOf: { status: order.status, at, to: email.to, mock: Boolean(res.mock) },
    statusHistory: FieldValue.arrayUnion({ status: order.status, at, by: admin?.email || admin?.uid || "admin", notify: true, emailed: true, resend: true }),
  });
  return Response.json({ sent: true, mock: Boolean(res.mock) });
}
