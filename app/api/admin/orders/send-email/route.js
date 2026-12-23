// Admin: email a customer about an order. Every send can be previewed first: { preview: true }
// returns { email: { to, subject, html, text } } built by the same code that sends it.
// POST { orderId, type: "status_update" | "custom", preview?, statusText?, carrier?, trackingNumber?,
//        trackingUrl?, subject?, message? }
// Apparel orders get the apparel status email (AWM- number, garments); print orders the print one.
import { requireAdmin, verifyAdmin } from "@/lib/admin-auth";
import { adminDb } from "@/lib/firebase-admin";
import { FieldValue } from "firebase-admin/firestore";
import { buildCustomOrderEmail, buildOrderStatusUpdateEmail, sendEmailWithFallback } from "@/lib/emails";
import { apparelStatus, buildApparelStatusEmail, isApparelStatus } from "@/lib/apparel-orders";
import { orderKind } from "@/lib/order-splitter";
import { isLocalMachine } from "@/lib/local-preview";

export async function POST(req) {
  const authError = await requireAdmin(req);
  if (authError) return authError;
  const admin = await verifyAdmin(req).catch(() => null);

  try {
    const { orderId, type, preview, statusText, carrier, trackingNumber, trackingUrl, subject, message } = await req.json();
    if (!orderId || String(orderId).includes("/")) return Response.json({ error: "Missing order ID" }, { status: 400 });
    if (!adminDb) return Response.json({ error: "Database connection unavailable" }, { status: 500 });

    const orderDoc = await adminDb.collection("orders").doc(orderId).get();
    if (!orderDoc.exists) return Response.json({ error: "Order not found" }, { status: 404 });
    const order = { id: orderDoc.id, ...orderDoc.data() };
    const apparel = orderKind(order) === "apparel";

    let email;
    if (type === "status_update") {
      const status = statusText || order.status || "Updated";
      const tracking = trackingNumber ?? (order.sinaliteTrackingNumber || order.trackingNumber || "");
      const url = trackingUrl ?? (order.trackingUrl || "");
      email = apparel && isApparelStatus(apparelStatus(status).id)
        ? buildApparelStatusEmail(order, apparelStatus(status).id, { trackingNumber: tracking, trackingUrl: url, carrier: carrier || "" })
        : buildOrderStatusUpdateEmail(order, status, tracking, url, carrier || "");
    } else if (type === "custom") {
      if (!message || !String(message).trim()) return Response.json({ error: "Message content is required" }, { status: 400 });
      email = buildCustomOrderEmail(order, String(subject || "").slice(0, 200), String(message).slice(0, 5000));
    } else {
      return Response.json({ error: "Invalid email type specified" }, { status: 400 });
    }

    if (preview) return Response.json({ preview: true, email: { to: email.to, subject: email.subject, html: email.html, text: email.text } });
    if (!email.to) return Response.json({ error: "This order has no customer email." }, { status: 400 });

    const result = await sendEmailWithFallback(email);
    if (!result?.success) return Response.json({ error: String(result?.error?.message || result?.error || "Failed to deliver email") }, { status: 500 });

    // Apparel: note the email in the order's history (not on the local preview).
    // (Never from this computer: next dev or the local preview.)
    if (apparel && !isLocalMachine()) {
      const at = new Date();
      const by = admin?.email || admin?.uid || "admin";
      const patch = type === "status_update"
        ? { customerNotifiedOf: { status: apparelStatus(statusText || order.status).id, at, to: email.to, mock: Boolean(result.mock) } }
        : { emailLog: FieldValue.arrayUnion({ subject: email.subject.slice(0, 200), at, by, to: email.to }) };
      await adminDb.collection("orders").doc(orderId).update(patch);
    }
    return Response.json({ success: true, to: email.to, mock: Boolean(result.mock), local: Boolean(result.local) });
  } catch (error) {
    console.error("Error in admin order send-email:", error);
    return Response.json({ error: error.message || "Internal server error" }, { status: 500 });
  }
}
