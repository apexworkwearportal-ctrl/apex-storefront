// Admin: change an order's AWM- code, e.g. to match a mockup already sent from the Apex Suite.
// POST { code }  ("AWM-1234567" or just "1234567"). The code is shared by every part of the same
// checkout, so all parts change together. Old codes are kept in previousOrderCodes.
// S&S blank orders already placed keep the PO they were sent with.
import { requireAdmin, verifyAdmin } from "@/lib/admin-auth";
import { adminDb } from "@/lib/firebase-admin";
import { FieldValue } from "firebase-admin/firestore";
import { checkoutIdOf, normalizeOrderCode, orderCodeOf } from "@/lib/apparel-orders";
import { isLocalPreview } from "@/lib/local-preview";

export async function POST(req, { params }) {
  const authError = await requireAdmin(req);
  if (authError) return authError;
  const admin = await verifyAdmin(req).catch(() => null);
  const { id } = await params;
  let body;
  try { body = await req.json(); } catch { return Response.json({ error: "Invalid request body." }, { status: 400 }); }
  if (!id || id.includes("/")) return Response.json({ error: "Missing order ID." }, { status: 400 });
  if (!adminDb) return Response.json({ error: "Database unavailable." }, { status: 500 });

  const code = normalizeOrderCode(body?.code);
  if (!code) return Response.json({ error: "Use AWM- followed by 3–24 letters or numbers (dashes allowed), e.g. AWM-9M0O5Ly." }, { status: 400 });

  const ref = adminDb.collection("orders").doc(id);
  const snap = await ref.get();
  if (!snap.exists) return Response.json({ error: "Order not found." }, { status: 404 });
  const order = { id: snap.id, ...snap.data() };
  const oldCode = orderCodeOf(order);
  if (code === oldCode) return Response.json({ success: true, code, unchanged: true });

  // Parts of the same checkout share the code; anything else using it is a clash.
  const checkoutId = checkoutIdOf(order);
  const partIds = new Set([order.id, ...(Array.isArray(order.splitParts) ? order.splitParts.map((p) => String(p.id || "")) : [])].filter(Boolean));
  const taken = await adminDb.collection("orders").where("orderCode", "==", code).limit(10).get();
  const clash = taken.docs.find((d) => !partIds.has(d.id) && checkoutIdOf({ id: d.id, ...d.data() }) !== checkoutId);
  if (clash) return Response.json({ error: `${code} is already used by another order.` }, { status: 409 });

  const update = {
    orderCode: code,
    previousOrderCodes: FieldValue.arrayUnion(oldCode),
    orderCodeChangedAt: new Date(),
    orderCodeChangedBy: admin?.email || admin?.uid || "admin",
  };
  const batch = adminDb.batch();
  for (const pid of partIds) {
    const pref = adminDb.collection("orders").doc(pid);
    if (pid === order.id || (await pref.get()).exists) batch.update(pref, update);
  }
  // Local preview: the live order keeps its code.
  const local = isLocalPreview();
  if (!local) await batch.commit();
  return Response.json({ success: true, code, previous: oldCode, parts: partIds.size, local });
}
