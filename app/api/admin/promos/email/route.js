import { requireAdmin } from "@/lib/admin-auth";
import { adminDb } from "@/lib/firebase-admin";
import { resolvePromoCustomer, emailPromoToCustomer } from "@/lib/promo-customers";
import { buildCustomerPromoEmail } from "@/lib/emails";

// POST { id, message? } → (re)send a customer-specific promo code to its customer.
export async function POST(req) {
  const authError = await requireAdmin(req);
  if (authError) return authError;

  try {
    if (!adminDb) return Response.json({ error: "Database not initialized" }, { status: 500 });
    const { id, message = "", preview = false } = await req.json();
    if (!id) return Response.json({ error: "Promo code ID is required" }, { status: 400 });

    const ref = adminDb.collection("promoCodes").doc(String(id));
    const snap = await ref.get();
    if (!snap.exists) return Response.json({ error: "Promo code not found" }, { status: 404 });
    const promo = { id: snap.id, ...snap.data() };
    if (!promo.customerUid) {
      return Response.json({ error: "Only customer-specific codes can be emailed from here." }, { status: 400 });
    }

    const customer = await resolvePromoCustomer(promo.customerUid);
    if (!customer) return Response.json({ error: "The customer account no longer exists." }, { status: 400 });

    if (preview) {
      const e = buildCustomerPromoEmail({ promo, customerName: customer.name, message: String(message || "").slice(0, 2000), locale: customer.locale || "en" });
      return Response.json({ preview: true, email: { to: customer.email || "", subject: e.subject, html: e.html, text: e.text } });
    }

    const email = await emailPromoToCustomer(ref, promo, customer, message);
    if (!email.sent) return Response.json({ error: email.error, email }, { status: 502 });
    return Response.json({ success: true, email });
  } catch (error) {
    console.error("POST Admin Promo email error:", error);
    return Response.json({ error: error.message }, { status: 500 });
  }
}
