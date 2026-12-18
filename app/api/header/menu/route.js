// The header's menu (admin's settings/megaMenu, enabled items only), read live, so the header
// doesn't read Firestore from the browser. Kept by the visitor's browser for a minute only (never by the CDN).
import { adminDb } from "@/lib/firebase-admin";

export const dynamic = "force-dynamic";

export async function GET() {
  let items = null;
  if (adminDb) {
    // A failed read throws (the header then keeps its built-in menu).
    const snap = await adminDb.collection("settings").doc("megaMenu").get();
    const list = snap.exists ? snap.data().items : null;
    if (Array.isArray(list) && list.length) items = list.filter((i) => i && i.enabled !== false);
  }
  return Response.json({ items }, { headers: { "Cache-Control": "private, max-age=60" } });
}
