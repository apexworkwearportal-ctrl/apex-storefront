// Admin: the apparel work sheet (print page). Built field by field in lib/apparel-orders.js and
// re-checked here: it never carries prices, totals, discounts, tax or payment details.
import { requireAdmin } from "@/lib/admin-auth";
import { adminDb } from "@/lib/firebase-admin";
import { apparelWorkSheet, containsPricingFields } from "@/lib/apparel-orders";

export const dynamic = "force-dynamic";

export async function GET(req, { params }) {
  const authError = await requireAdmin(req);
  if (authError) return authError;
  const { id } = await params;
  if (!id || id.includes("/")) return Response.json({ error: "Missing order ID." }, { status: 400 });
  if (!adminDb) return Response.json({ error: "Database unavailable." }, { status: 500 });

  const snap = await adminDb.collection("orders").doc(id).get();
  if (!snap.exists) return Response.json({ error: "Order not found." }, { status: 404 });
  const order = { id: snap.id, ...snap.data() };

  const sheet = apparelWorkSheet(order);
  if (containsPricingFields(sheet)) {
    // Should be impossible (tests cover it); refuse rather than print money on a floor sheet.
    console.error(`[worksheet] pricing field found in sheet for ${id}`);
    return Response.json({ error: "Work sheet could not be built safely." }, { status: 500 });
  }
  return Response.json({ sheet }, { headers: { "Cache-Control": "no-store" } });
}
