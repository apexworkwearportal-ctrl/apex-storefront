import { requireAdmin } from "@/lib/admin-auth";
import { adminDb } from "@/lib/firebase-admin";
import { buildAbandonedCheckoutRecoveryEmail, sendAbandonedCheckoutRecoveryEmail } from "@/lib/emails";
import { isLocalPreview } from "@/lib/local-preview";

export async function POST(req) {
  const authError = await requireAdmin(req);
  if (authError) return authError;

  try {
    if (!adminDb) {
      return Response.json({ error: "Admin database unavailable" }, { status: 500 });
    }

    const { orderId, isPendingCollection, templateId, discountCode, customSubject, customMessage, preview } = await req.json();

    if (!orderId) {
      return Response.json({ error: "Order ID is required" }, { status: 400 });
    }

    const collectionName = isPendingCollection ? "pendingOrders" : "orders";
    let docRef = adminDb.collection(collectionName).doc(orderId);
    let snap = await docRef.get();

    if (!snap.exists && !isPendingCollection) {
      docRef = adminDb.collection("pendingOrders").doc(orderId);
      snap = await docRef.get();
    }

    if (!snap.exists) {
      return Response.json({ error: "Order document not found" }, { status: 404 });
    }

    const orderData = { id: snap.id, ...snap.data() };

    if (preview) {
      const e = buildAbandonedCheckoutRecoveryEmail({ order: orderData, templateId, discountCode, customSubject, customMessage });
      return Response.json({ preview: true, email: { to: e.to, subject: e.subject, html: e.html, text: e.text } });
    }

    const emailResult = await sendAbandonedCheckoutRecoveryEmail({
      order: orderData,
      templateId,
      discountCode,
      customSubject,
      customMessage
    });

    if (!emailResult.success) {
      return Response.json({ error: emailResult.error || "Failed to deliver email" }, { status: 500 });
    }

    // Record recovery email sent timestamp on document
    if (!isLocalPreview()) await docRef.set({
      recoveryEmailSentAt: new Date().toISOString(),
      recoveryEmailTemplate: templateId,
      updatedAt: new Date().toISOString()
    }, { merge: true });

    return Response.json({
      success: true,
      orderId,
      templateId,
      mock: Boolean(emailResult.mock)
    });
  } catch (err) {
    console.error("Error sending recovery email:", err);
    return Response.json({ error: err.message || "Failed to send recovery email" }, { status: 500 });
  }
}

