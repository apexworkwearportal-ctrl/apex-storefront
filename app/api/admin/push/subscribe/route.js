// This device's push subscription (Settings › App and full screen › Turn on alerts on this device).
//   POST   { subscription: PushSubscription.toJSON(), types?: ["paid", …] } → { ok, id, types }
//   DELETE { endpoint } → { ok, removed }
// Saved against the signed-in admin's uid and the areas that account may see (lib/admin-push.js;
// on this computer .data/push-subscriptions-local.json, in production Firestore
// adminPushSubscriptions via the Admin SDK). Only real browser push services are accepted as
// endpoints; at most MAX_DEVICES_PER_ADMIN devices per admin, and a device saved by another admin
// is never taken over (409). Nothing is sent from here. Full admins only.
import { verifyAdmin } from "@/lib/admin-auth";
import { adminDb } from "@/lib/firebase-admin";
import { cleanAreas } from "@/lib/admin-areas";
import { PushSaveError, areasFor, cleanSubscription, pushStoreMode, readCappedJson, removeSubscription, saveSubscription } from "@/lib/admin-push";

const noStore = { "Cache-Control": "no-store" };
const fail = (status, error) => Response.json({ error }, { status, headers: noStore });

async function caller(req) {
  try {
    // verifyAdmin without an area: full admins only (the same gate as requireAdmin).
    return { decoded: await verifyAdmin(req) };
  } catch (e) {
    if (e && typeof e.status === "number") return { error: fail(e.status, e.message) };
    console.error("[push subscribe] auth check failed:", e?.message || e);
    return { error: fail(500, "Could not verify admin access.") };
  }
}

export async function POST(req) {
  const { decoded, error } = await caller(req);
  if (error) return error;
  if (pushStoreMode() !== "local" && !adminDb) return fail(503, "The database is not set up on this server.");
  const body = await readCappedJson(req);
  if (!body) return fail(400, "Bad request.");
  const subscription = cleanSubscription(body.subscription);
  if (!subscription) return fail(400, "This browser's push address wasn't accepted.");
  try {
    // verifyAdmin passed with no area, so this account is a full admin.
    const areas = areasFor({ isAdmin: true, staff: cleanAreas(decoded.staff) });
    const saved = await saveSubscription(adminDb, { uid: decoded.uid, areas, types: body.types, subscription, ua: req.headers.get("user-agent") || "" });
    return Response.json({ ok: true, ...saved }, { headers: noStore });
  } catch (e) {
    // 409: the device belongs to another admin (the browser then makes a fresh address), or this
    // account already has the most devices allowed.
    if (e instanceof PushSaveError) return Response.json({ error: e.message, code: e.code }, { status: e.status, headers: noStore });
    console.error("[push subscribe] save failed:", e?.message || e);
    return fail(500, "Couldn't save alerts for this device.");
  }
}

export async function DELETE(req) {
  const { decoded, error } = await caller(req);
  if (error) return error;
  if (pushStoreMode() !== "local" && !adminDb) return fail(503, "The database is not set up on this server.");
  const body = await readCappedJson(req);
  const endpoint = typeof body?.endpoint === "string" ? body.endpoint.slice(0, 1024) : "";
  if (!endpoint) return fail(400, "Bad request.");
  try {
    const removed = await removeSubscription(adminDb, { uid: decoded.uid, endpoint });
    return Response.json({ ok: true, removed }, { headers: noStore });
  } catch (e) {
    console.error("[push subscribe] remove failed:", e?.message || e);
    return fail(500, "Couldn't turn alerts off for this device.");
  }
}
