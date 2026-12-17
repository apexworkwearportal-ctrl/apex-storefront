// Admin: the 4 × 6 package label (print page). Built field by field in lib/apparel-orders.js
// (apparelOrderLabel) and re-checked here: no prices, payment, contact details, street address,
// artwork files, notes, PO numbers or supplier names. Labels go on parcels anyone can read.
import { requireAdmin } from "@/lib/admin-auth";
import { adminDb } from "@/lib/firebase-admin";
import { apparelOrderLabel, containsPricingFields } from "@/lib/apparel-orders";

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

  const label = apparelOrderLabel(order);
  // Print-only / SinaLite orders have nothing to put on an apparel label: say so, don't print 0 pcs.
  if (!label.lines.length) return Response.json({ error: "This order has no apparel to label." }, { status: 404 });
  if (containsPricingFields(label)) {
    // Should be impossible (tests cover it); refuse rather than print money on a parcel.
    console.error(`[label] pricing field found in label for ${id}`);
    return Response.json({ error: "Label could not be built safely." }, { status: 500 });
  }
  return Response.json({ label }, { headers: { "Cache-Control": "no-store" } });
}
