// Admin: change an apparel order's status, optionally emailing the customer.
// POST { status, notify: boolean, preview?: true }
//   preview: returns the email that would be sent (same builder as the send), changes nothing.
// The status is saved first (it is the staff's decision). The "customer notified" record is
// written only after the email is accepted by the mail provider; a failed send says so and can
// be retried from /notify.
import { requireAdmin, verifyAdmin } from "@/lib/admin-auth";
import { adminDb } from "@/lib/firebase-admin";
import { FieldValue } from "firebase-admin/firestore";
import { sendEmailWithFallback } from "@/lib/emails";
import { apparelStatus, buildApparelStatusEmail, isApparelStatus } from "@/lib/apparel-orders";
import { isLocalPreview } from "@/lib/local-preview";

export async function POST(req, { params }) {
  const authError = await requireAdmin(req);
  if (authError) return authError;
  const admin = await verifyAdmin(req).catch(() => null);
  const { id } = await params;
  let body;
  try { body = await req.json(); } catch { return Response.json({ error: "Invalid request body." }, { status: 400 }); }
  const status = String(body?.status || "");
  if (!id || id.includes("/")) return Response.json({ error: "Missing order ID." }, { status: 400 });
  if (!isApparelStatus(status)) return Response.json({ error: "Unknown status." }, { status: 400 });
  if (!adminDb) return Response.json({ error: "Database unavailable." }, { status: 500 });

  const ref = adminDb.collection("orders").doc(id);
  const snap = await ref.get();
  if (!snap.exists) return Response.json({ error: "Order not found." }, { status: 404 });
  const order = { id: snap.id, ...snap.data() };
  const email = buildApparelStatusEmail(order, status);

  if (body?.preview) {
    return Response.json({ preview: true, email: { to: email.to, subject: email.subject, html: email.html, text: email.text } });
  }

  const at = new Date();
  const by = admin?.email || admin?.uid || "admin";
  // Local preview: the live order is not changed (and the email is only logged).
  const local = isLocalPreview();
  if (!local) await ref.update({ status, updatedAt: at });

  let emailResult = null;
  if (body?.notify) {
    if (!email.to) {
      emailResult = { sent: false, error: "This order has no customer email." };
    } else {
      try {
        const res = await sendEmailWithFallback(email);
        emailResult = res?.success ? { sent: true, mock: Boolean(res.mock) } : { sent: false, error: String(res?.error?.message || res?.error || "Email failed") };
      } catch (e) {
        emailResult = { sent: false, error: e.message || "Email failed" };
      }
    }
  }

  // History entry written after the send, so "emailed" is only ever true for a delivered hand-off.
  const entry = { status, at, by, notify: Boolean(body?.notify), emailed: Boolean(emailResult?.sent), ...(emailResult && !emailResult.sent ? { emailError: emailResult.error.slice(0, 300) } : {}) };
  const patch = { statusHistory: FieldValue.arrayUnion(entry) };
  if (emailResult?.sent) patch.customerNotifiedOf = { status, at, to: email.to, mock: emailResult.mock || false };
  if (!local) await ref.update(patch);

  return Response.json({ success: true, status, label: apparelStatus(status).label, statusSaved: true, local, email: emailResult });
}
