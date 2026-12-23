import { requireAdmin, verifyAdmin } from "@/lib/admin-auth";
import { adminDb } from "@/lib/firebase-admin";
import { sendOrderStatusUpdateEmail } from "@/lib/emails";
import { readLabelOrder, readOrderWithShipments, saveManualTracking, shipmentsStoreMode } from "@/lib/eshipper-shipments-store";

export async function POST(req) {
  const authError = await requireAdmin(req);
  if (authError) return authError;

  try {
    const { orderId, carrier, trackingNumber, trackingUrl, notifyCustomer } = await req.json();

    if (!orderId) {
      return Response.json({ error: "Missing order ID" }, { status: 400 });
    }

    if (!adminDb) {
      return Response.json({ error: "Database unavailable" }, { status: 500 });
    }

    const orderRef = adminDb.collection("orders").doc(orderId);
    const orderDoc = await orderRef.get();

    if (!orderDoc.exists) {
      return Response.json({ error: "Order not found" }, { status: 404 });
    }

    // A tracking number or link moves the order to Shipped (never backwards: a Delivered or
    // Completed order stays), with a status history entry. On this computer (next dev or the local
    // preview) everything stays in the local file: the live order is not changed.
    const admin = await verifyAdmin(req).catch(() => null);
    // A split mixed cart's parts the shop ships together get the same tracking (as an eShipper
    // label does); a part the print supplier ships keeps its own.
    const { sharing } = await readLabelOrder(orderId).catch(() => ({ sharing: [] }));
    const shared = (sharing || []).map((x) => x?.id).filter(Boolean);
    const ids = shared.includes(orderId) ? shared : [orderId];
    const saved = await saveManualTracking(ids, { carrier, trackingNumber, trackingUrl }, { by: admin?.email || admin?.uid || "admin" });
    const local = saved.mode === "local" || shipmentsStoreMode() === "local";
    const updates = saved.fields;
    const fresh = await readOrderWithShipments(orderId).catch(() => null);
    const { eshipperShipments, shippingTypeOverride, ...freshOrder } = fresh || {};
    void eshipperShipments; void shippingTypeOverride;
    const updatedOrder = fresh ? freshOrder : { id: orderDoc.id, ...orderDoc.data(), ...updates };

    // Send customer notification email if requested
    let emailResult = null;
    if (notifyCustomer) {
      try {
        emailResult = await sendOrderStatusUpdateEmail(
          updatedOrder,
          "shipped",
          updates.trackingNumber || "",
          updates.trackingUrl || "",
          updates.carrier || ""
        );
      } catch (eErr) {
        console.warn("Could not send tracking update email:", eErr.message);
      }
    }

    return Response.json({
      success: true,
      order: updatedOrder,
      emailSent: !!emailResult?.success,
      statusChanged: saved.changed,
      local
    });
  } catch (error) {
    console.error("Error updating tracking info:", error);
    return Response.json({ error: error.message || "Failed to update tracking info" }, { status: 500 });
  }
}

