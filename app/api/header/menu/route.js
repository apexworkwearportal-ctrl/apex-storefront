// The header's menu (admin's settings/megaMenu, enabled items only), cached until the site refresh
// clears it (lib/site-refresh.js), so the header doesn't read Firestore from the browser.
import { adminDb } from "@/lib/firebase-admin";

export const dynamic = "force-static";
export const revalidate = false;

export async function GET() {
  let items = null;
  if (adminDb) {
    // A failed read throws: the last good cached copy stays (never cache a broken menu).
    const snap = await adminDb.collection("settings").doc("megaMenu").get();
    const list = snap.exists ? snap.data().items : null;
    if (Array.isArray(list) && list.length) items = list.filter((i) => i && i.enabled !== false);
  }
  return Response.json({ items }, { headers: { "Cache-Control": "public, max-age=0, must-revalidate" } });
}
