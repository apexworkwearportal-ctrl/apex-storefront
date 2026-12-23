// Admin: email the customer about an apparel order's status (after a status change, or again).
// POST { preview?: true, status?, carrier?, trackingNumber?, trackingUrl? }
//   status / tracking default to what's saved on the order; passing them lets the preview show the
//   email for a change just made. Records the notification only after the provider accepts it.
import { requireAdmin, verifyAdmin } from "@/lib/admin-auth";
import { adminDb } from "@/lib/firebase-admin";
import { FieldValue } from "firebase-admin/firestore";
import { sendEmailWithFallback } from "@/lib/emails";
import { buildApparelStatusEmail, isApparelStatus } from "@/lib/apparel-orders";
import { isLocalMachine } from "@/lib/local-preview";

const str = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : undefined);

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
  const status = isApparelStatus(body?.status) ? body.status : order.status;
  const email = buildApparelStatusEmail(order, status, {
    carrier: str(body?.carrier, 60) ?? "",
    trackingNumber: str(body?.trackingNumber, 80) ?? "",
    trackingUrl: str(body?.trackingUrl, 500) ?? "",
  });
  if (body?.preview) return Response.json({ preview: true, email: { to: email.to, subject: email.subject, html: email.html, text: email.text } });
  if (!email.to) return Response.json({ error: "This order has no customer email." }, { status: 400 });

  let res;
  try { res = await sendEmailWithFallback(email); } catch (e) { res = { success: false, error: e.message }; }
  if (!res?.success) {
    return Response.json({ sent: false, error: String(res?.error?.message || res?.error || "Email failed") }, { status: 502 });
  }
  // On this computer (next dev or the local preview) the live order is never written.
  if (!isLocalMachine()) {
    const at = new Date();
    await ref.update({
      customerNotifiedOf: { status, at, to: email.to, mock: Boolean(res.mock) },
      statusHistory: FieldValue.arrayUnion({ status, at, by: admin?.email || admin?.uid || "admin", notify: true, emailed: true }),
    });
  }
  return Response.json({ sent: true, to: email.to, mock: Boolean(res.mock), local: Boolean(res.local) });
}
