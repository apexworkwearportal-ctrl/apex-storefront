// Admin: "Blanks Ordered" — mark an apparel order's blanks as ordered outside the website (the
// owner ordered them from S&S himself), so the website stops offering to order them again.
//   GET                                   { local, overlay }: the marks kept on this computer
//                                         (always {} in production, where the mark is on the order)
//   POST { orderId, action: "mark", note? }   note: e.g. "ordered by phone, S&S #12345" (200 chars)
//   POST { orderId, action: "undo" }          removes a mark made by hand (never a website S&S order)
// Production saves on the live order (blanksOrdered: { manual, at, by, note }). On this computer
// the live order is not changed: see lib/blanks-ordered-store.js.
import { requireAdmin, verifyAdmin } from "@/lib/admin-auth";
import { adminDb } from "@/lib/firebase-admin";
import { orderCodeOf } from "@/lib/apparel-orders";
import { blanksStoreMode, readBlanksOverlay, saveBlanksMark } from "@/lib/blanks-ordered-store";
import { liveSsOrders, manualBlanksMark, newBlanksMark, withBlanksOverlay } from "@/lib/ss-orders";

const noStore = { "Cache-Control": "no-store" };

export async function GET(req) {
  const authError = await requireAdmin(req);
  if (authError) return authError;
  const local = blanksStoreMode() === "local";
  return Response.json({ local, overlay: local ? await readBlanksOverlay() : {} }, { headers: noStore });
}

export async function POST(req) {
  const authError = await requireAdmin(req);
  if (authError) return authError;
  const admin = await verifyAdmin(req).catch(() => null);
  let body;
  try { body = await req.json(); } catch { return Response.json({ error: "Invalid request body." }, { status: 400 }); }
  const orderId = String(body?.orderId || "").trim();
  const action = String(body?.action || "");
  if (!orderId || orderId.includes("/")) return Response.json({ error: "Missing order ID." }, { status: 400 });
  if (action !== "mark" && action !== "undo") return Response.json({ error: "Unknown action." }, { status: 400 });
  if (!adminDb) return Response.json({ error: "Database unavailable." }, { status: 500 });

  try {
    // Reading the live order is fine on this computer; only the write is kept local.
    const snap = await adminDb.collection("orders").doc(orderId).get();
    if (!snap.exists) return Response.json({ error: "Order not found." }, { status: 404 });
    const order = withBlanksOverlay({ id: snap.id, ...snap.data() }, await readBlanksOverlay());
    const code = orderCodeOf(order);

    if (action === "mark") {
      const sent = liveSsOrders(order);
      if (sent.length) {
        const nums = sent.flatMap((o) => o.orderNumbers || []);
        return Response.json({ error: `Blanks for ${code} were already ordered through the website (S&S #${nums.join(", #")}).` }, { status: 409 });
      }
      if (manualBlanksMark(order)) return Response.json({ error: `${code} is already marked as blanks ordered.` }, { status: 409 });
      const mark = newBlanksMark({ note: body?.note, by: admin?.email || admin?.uid || "admin" });
      const store = await saveBlanksMark(order.id, mark);
      return Response.json({ success: true, blanksOrdered: mark, local: store === "local" }, { headers: noStore });
    }

    if (!manualBlanksMark(order)) return Response.json({ error: `${code} has no "Blanks Ordered" mark to undo.` }, { status: 409 });
    const store = await saveBlanksMark(order.id, null);
    return Response.json({ success: true, blanksOrdered: null, local: store === "local" }, { headers: noStore });
  } catch (e) {
    console.error("[blanks-ordered] failed:", e.message);
    return Response.json({ error: "Could not save the Blanks Ordered mark." }, { status: 500 });
  }
}
