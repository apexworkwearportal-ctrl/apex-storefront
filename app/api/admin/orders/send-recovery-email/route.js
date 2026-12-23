// Abandoned-checkout reminder emails (Admin → Orders → Abandoned checkouts). Admin only.
//
// GET  ?orderId=…&isPendingCollection=0|1
//   → { promos: [{ id, code, discountType, discountValue, minOrderSubtotal, freeShippingAppliesTo,
//        expiryDate, customerSpecific }] }: the promo codes that can go in this order's reminder
//     (switched on, started, not expired, not used up, for everyone or for this order's customer).
// POST { orderId, isPendingCollection, templateId: "discount" | "free_shipping" | "support"
//        ("discount_10" is read as "discount"), discountCode, customSubject, customMessage, preview }
//   "discount" / "free_shipping": discountCode is looked up in promoCodes (exact code, upper case) and
//   must suit the template (400 otherwise); the email's offer comes from that promo
//   (lib/recovery-offer.js), never from fixed text.
//   preview: true → { preview: true, email: { to, subject, html, text }, promo }; nothing is sent.
//   Otherwise → { success, orderId, templateId, promoCode, mock }.
import { requireAdmin } from "@/lib/admin-auth";
import { adminDb } from "@/lib/firebase-admin";
import { buildAbandonedCheckoutRecoveryEmail, sendAbandonedCheckoutRecoveryEmail } from "@/lib/emails";
import { isLocalPreview } from "@/lib/local-preview";
import { normalizeRecoveryTemplate, recoveryPromoChoices, recoveryPromoProblem } from "@/lib/recovery-offer";

const TEMPLATES = new Set(["discount", "free_shipping", "support"]);

/** The order (pendingOrders or orders, read only), or null. */
async function readOrder(orderId, isPendingCollection) {
  const collectionName = isPendingCollection ? "pendingOrders" : "orders";
  let docRef = adminDb.collection(collectionName).doc(String(orderId));
  let snap = await docRef.get();
  if (!snap.exists && !isPendingCollection) {
    docRef = adminDb.collection("pendingOrders").doc(String(orderId));
    snap = await docRef.get();
  }
  return snap.exists ? { docRef, order: { id: snap.id, ...snap.data() } } : null;
}

const pendingFlag = (v) => v === true || v === 1 || v === "1" || v === "true";

export async function GET(req) {
  const authError = await requireAdmin(req);
  if (authError) return authError;

  try {
    if (!adminDb) {
      return Response.json({ error: "Admin database unavailable" }, { status: 500 });
    }
    const { searchParams } = new URL(req.url);
    const orderId = searchParams.get("orderId");
    if (!orderId) {
      return Response.json({ error: "Order ID is required" }, { status: 400 });
    }
    const found = await readOrder(orderId, pendingFlag(searchParams.get("isPendingCollection")));
    if (!found) {
      return Response.json({ error: "Order document not found" }, { status: 404 });
    }
    const snap = await adminDb.collection("promoCodes").where("isActive", "==", true).get();
    const promos = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    return Response.json({ promos: recoveryPromoChoices(promos, found.order) });
  } catch (err) {
    console.error("Error listing recovery promo codes:", err);
    return Response.json({ error: err.message || "Failed to list promo codes" }, { status: 500 });
  }
}

export async function POST(req) {
  const authError = await requireAdmin(req);
  if (authError) return authError;

  try {
    if (!adminDb) {
      return Response.json({ error: "Admin database unavailable" }, { status: 500 });
    }

    const { orderId, isPendingCollection, templateId: rawTemplate, discountCode, customSubject, customMessage, preview } = await req.json();

    if (!orderId) {
      return Response.json({ error: "Order ID is required" }, { status: 400 });
    }
    const templateId = normalizeRecoveryTemplate(rawTemplate || "support");
    if (!TEMPLATES.has(templateId)) {
      return Response.json({ error: "Unknown email template." }, { status: 400 });
    }

    const found = await readOrder(orderId, pendingFlag(isPendingCollection));
    if (!found) {
      return Response.json({ error: "Order document not found" }, { status: 404 });
    }
    const { docRef, order: orderData } = found;

    // The promo code in the email: the real record, checked for this template and this customer.
    let promo = null;
    if (templateId !== "support") {
      const code = String(discountCode || "").trim().toUpperCase();
      if (!code) {
        return Response.json({ error: "Choose a promo code for this email." }, { status: 400 });
      }
      const snap = await adminDb.collection("promoCodes").where("code", "==", code).limit(1).get();
      const record = snap.empty ? null : { id: snap.docs[0].id, ...snap.docs[0].data() };
      const problem = record ? recoveryPromoProblem(record, { order: orderData, template: templateId }) : `Promo code ${code} doesn't exist.`;
      if (problem) {
        return Response.json({ error: problem, code: "recovery_promo_invalid" }, { status: 400 });
      }
      promo = record;
    }
    const promoInfo = promo ? { id: promo.id, code: String(promo.code).toUpperCase(), discountType: promo.discountType } : null;

    if (preview) {
      const e = buildAbandonedCheckoutRecoveryEmail({ order: orderData, templateId, promo, customSubject, customMessage });
      return Response.json({ preview: true, email: { to: e.to, subject: e.subject, html: e.html, text: e.text }, promo: promoInfo });
    }

    const emailResult = await sendAbandonedCheckoutRecoveryEmail({
      order: orderData,
      templateId,
      promo,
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
      recoveryPromoCode: promoInfo ? promoInfo.code : null,
      updatedAt: new Date().toISOString()
    }, { merge: true });

    return Response.json({
      success: true,
      orderId,
      templateId,
      promoCode: promoInfo ? promoInfo.code : null,
      mock: Boolean(emailResult.mock)
    });
  } catch (err) {
    console.error("Error sending recovery email:", err);
    return Response.json({ error: err.message || "Failed to send recovery email" }, { status: 500 });
  }
}
