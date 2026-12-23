// "See how alerts look": one sample alert to the signed-in admin's own devices.
//   POST { endpoint? } → { ok, sent, failed, removed } | { ok:false, skipped: "local" | "setup" }
// With an endpoint, only that device (it must belong to this admin). The sample carries no order,
// no name and no amount. On this computer nothing reaches a real device unless
// APEX_PUSH_LOCAL_SEND=1. Full admins only.
import { verifyAdmin } from "@/lib/admin-auth";
import { adminDb } from "@/lib/firebase-admin";
import { deliver, listSubscriptions, pushSendAllowed, pushStoreMode, readCappedJson, subscriptionId, vapidConfig } from "@/lib/admin-push";
import { createRateLimiter } from "@/lib/rate-limit";

const noStore = { "Cache-Control": "no-store" };
// Three tests a minute per admin (this server instance).
const limiter = globalThis.__apexPushTestLimiter || (globalThis.__apexPushTestLimiter = createRateLimiter({ limit: 3, windowMs: 60_000 }));
const fail = (status, error) => Response.json({ error }, { status, headers: noStore });

export async function POST(req) {
  let decoded;
  try {
    decoded = await verifyAdmin(req);
  } catch (e) {
    if (e && typeof e.status === "number") return fail(e.status, e.message);
    return fail(500, "Could not verify admin access.");
  }
  const vapid = vapidConfig();
  if (!vapid) return Response.json({ ok: false, skipped: "setup" }, { headers: noStore });
  if (!pushSendAllowed()) return Response.json({ ok: false, skipped: "local" }, { headers: noStore });
  if (pushStoreMode() !== "local" && !adminDb) return fail(503, "The database is not set up on this server.");
  if (!limiter.hit(decoded.uid).ok) return fail(429, "Please wait a minute before sending another test.");
  const body = await readCappedJson(req);
  if (!body) return fail(400, "Bad request.");
  try {
    let subs = await listSubscriptions(adminDb, { uid: decoded.uid });
    if (typeof body?.endpoint === "string" && body.endpoint) {
      const id = subscriptionId(body.endpoint);
      subs = subs.filter((s) => s.id === id);
    }
    if (!subs.length) return fail(404, "Alerts aren't turned on for this device yet.");
    const payload = { title: "Apex Admin test alert", body: "Alerts are working on this device.", url: "/admin/settings?tab=app", tag: "apex-admin-test" };
    const r = await deliver(adminDb, subs.map((sub) => ({ sub, payloads: [payload] })), { vapid });
    return Response.json({ ok: r.sent > 0, ...r }, { headers: noStore });
  } catch (e) {
    console.error("[push test] failed:", e?.message || e);
    return fail(500, "The test alert couldn't be sent.");
  }
}

